<script setup>
import {downloadResult} from '../../../measure.mjs'
import {computed,ref,onMounted,watch} from 'vue'
import {colors,draw} from './view.mjs'
import {fmt} from '../front/labels.mjs'
import Plot from '../front/Plot.vue'
const props=defineProps({values:{required:true},channel:String,caption:String,scale:Number,unit:String,title:String,
  method:String,heading:String,range:Number,overlay:Function,probe:Number,electronic:Boolean,step:Number,autoScale:Boolean,prefix:String})
const emit=defineEmits(['pick','expand'])
const canvas=ref(),vertical=ref(false),fixed=ref(!props.autoScale)
const n=computed(()=>Math.sqrt(props.values.length))
const color=computed(()=>colors(props.values,props.channel,props.range||(props.electronic&&fixed.value ? .09 : 0)))
const signed=computed(()=>['contrast','change'].includes(props.channel))
const lengthUnit=props.electronic?'a':'nm'
const coordinates=computed(()=>Array.from({length:n.value},(_,i)=>((i+.5)/n.value-(props.electronic ? .5 : 0))*props.scale))
const line=computed(()=>{
 const m=n.value,x=props.probe%m,y=Math.floor(props.probe/m)
 return {x:coordinates.value,y:coordinates.value.map((_,i)=>props.values[vertical.value?x+i*m:y*m+i]),
  selected:vertical.value?y:x,axis:(vertical.value?'Y':'X')+' ('+lengthUnit+')'}
})
function pick(k,along){
 const m=n.value,x=props.probe%m,y=Math.floor(props.probe/m)
 emit('pick',along!==vertical.value?y*m+k:k*m+x)
}
function point(e){
 const b=canvas.value.getBoundingClientRect()
 const k=t=>Math.min(n.value-1,Math.max(0,Math.floor((t*820-30)/760*n.value)))
 emit('pick',k((e.clientX-b.left)/b.width)+k((e.clientY-b.top)/b.height)*n.value)
}
function paint(){
 if(!canvas.value)return
 draw(canvas.value,props.values,color.value,props.probe,vertical.value,props.caption,
   props.title+'   '+fmt(color.value.limits[0])+' … '+fmt(color.value.limits[1])+' '+props.unit+'     ·     Step '+props.step)
 props.overlay?.(canvas.value.getContext('2d'))
}
watch([color,vertical,()=>props.overlay,()=>props.probe,()=>props.caption,()=>props.step],paint,{flush:'post'})
onMounted(paint)
function png(){
 const a=document.createElement('a')
 a.href=canvas.value.toDataURL();a.download=(props.prefix||'SiGe')+'-'+props.channel+'-'+props.step+'.png';downloadResult(a)
}
</script>
<template>
 <section class="panel">
   <header><strong>{{method||(electronic?'DFT':'PF')}}</strong><h2>{{heading||(electronic?'価電子密度':'相分離組織')}}</h2>
     <button @click="png">PNG ↓</button><button @click="emit('expand')">⤢ <span>拡大・復帰</span></button></header>
   <slot/>
   <canvas ref="canvas" width="820" height="820" :aria-label="title" @pointerdown="point" @pointermove="e=>{if(e.buttons===1)point(e)}"></canvas>
   <div class="legend">{{fmt(color.limits[0])}} <i :style="{background:color.gradient}"></i> {{fmt(color.limits[1])}} {{unit}}</div>
   <div class="tools">
    <button :aria-pressed="!vertical" @click="vertical=false">X <span>断面</span></button>
    <button :aria-pressed="vertical" @click="vertical=true">Y <span>断面</span></button>
    <label v-if="signed"><input type="checkbox" v-model="fixed"> ±0.09 e/Å³</label>
    <input type="range" :aria-label="title" min="0" :max="n-1" :value="vertical?probe%n:Math.floor(probe/n)" @input="pick(+$event.target.value,false)">
   </div>
   <p>({{fmt(coordinates[probe%n])}}, {{fmt(coordinates[Math.floor(probe/n)])}}) {{lengthUnit}} · {{fmt(values[probe])}} {{unit}}</p>
   <slot name="probe"/>
   <Plot v-bind="line" :title="title" :unit="unit" :color="electronic?'':'#0f9996'" @pick="pick($event,true)"/>
 </section>
</template>
<style scoped>
.panel{padding:16px;min-width:0;border:1px solid var(--line);border-radius:14px;background:var(--vp-c-bg)}
header,.tools,.legend,label{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
header{margin-bottom:12px}
strong{color:var(--accent);font:650 16px var(--vp-font-family-mono)}
h2{font-weight:650;margin-right:auto;font-size:18px}
canvas{display:block;width:100%;border-radius:10px;touch-action:none;cursor:crosshair}
button{border:1px solid var(--line);border-radius:7px;padding:4px 9px;color:var(--vp-c-text-2)}
button[aria-pressed=true],button:hover{background:var(--vp-c-brand-soft);color:var(--accent)}
button,label,p,.legend{font-size:13px}
.tools{margin:10px 0}
input[type=range]{flex:1;width:80px;min-width:50px}
.legend{margin-top:6px;font-variant-numeric:tabular-nums}
i{flex:1;height:8px;border-radius:5px}
p{color:var(--muted)}
.plot{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
@media(max-width:700px){.panel{padding:12px}header,.tools{gap:6px}button{padding:4px 7px}h2{font-size:16px}}
</style>
