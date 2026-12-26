<script setup>
import {computed,ref} from 'vue'
import {cycleIntervals,driveFactor,flipStep,isCycle,waveform} from './magnetics.mjs'

import {frameIndex} from './plot-position.mjs'
const emit=defineEmits(['seek'])
const selected=ref([0,1,2]),showField=ref(true)
const props=defineProps({axis:String,p:Object,grid:Object,frames:Array,index:Number,component:Number,names:Array,colors:Array})
const fmt=v=>Number(v.toPrecision(5))
const current=computed(()=>props.frames[props.index])
const flip=computed(()=>flipStep(props.p))
const x=u=>78+384*u
const y=m=>93-72*m
const point=(u,m)=>x(u)+','+y(m)
const field=computed(()=>{
 const p=props.p
 if(!p.zeeman||!showField.value)return null
 // For a transverse DC example show the driven component instead of a zero x field.
 const axis=waveform(p)==='constant'&&!p.hx?(p.hy?'y':p.hz?'z':'x'):'x'
 const magnitude=p['h'+axis],scale=Math.abs(magnitude)||1
 const label={x:'μ₀Hₓ',y:'μ₀Hᵧ',z:'μ₀H𝓏'}[axis]
 const step=flip.value===null?null:flip.value/props.grid.steps
 const normal=magnitude/scale
 const plan=step!==null?[point(0,-normal),point(step,-normal),point(step,normal),point(1,normal)]:
  isCycle(p)?Array.from({length:cycleIntervals+1},(_,i)=>{
   const u=i/cycleIntervals
   return point(u,normal*driveFactor(waveform(p),u))
  }):[point(0,normal),point(1,normal)]
 return {label,scale,plan:plan.join(' '),read:r=>axis==='x'?r.hx:magnitude}
})
const applied=computed(()=>{
 const f=field.value
 if(!f||!current.value)return null
 const points=[]
 for(let i=0;i<=props.index;i++){
  const r=props.frames[i],u=r.step/props.grid.steps
  if(r.step===flip.value&&i>0)points.push(point(u,f.read(props.frames[i-1])/f.scale))
  points.push(point(u,f.read(r)/f.scale))
 }
 const value=f.read(current.value)
 return {points:points.join(' '),value,y:y(value/f.scale)}
})
const cursor=computed(()=>x((current.value?.step??0)/props.grid.steps))
const svg=ref()
const legend=computed(()=>[
 ...selected.value.map(i=>({label:props.names[i],color:props.colors[i]})),
 ...(field.value?[{label:'入力予定',color:'#92959e',dash:[2,4]},{label:field.value.label+' (mT) 印加済み',color:'#586477'}]:[]),
 ...(flip.value===null?[]:[{label:'磁場切替',color:'#e78c25',dash:[4,3]}])
])
defineExpose({svg,legend,title:'平均磁化の時間変化'})
</script>
<template>
 <section class="timeline">
  <div class="keys" role="group" aria-label="重ね書き">
   <label v-for="(color,i) in colors" :key="i">
    <input type="checkbox" v-model="selected" :value="i" :style="{accentColor:color}" :disabled="selected.length===1&&selected[0]===i"/>
    <i :style="{background:color}"/>{{names[i]}}
   </label>
   <label v-if="p.zeeman"><input v-model="showField" type="checkbox"/>外部磁場（右軸）</label>
  </div>
  <svg ref="svg" @click="frames.length&&emit('seek',frameIndex($event,frames,grid.steps,78,384))"  viewBox="0 0 540 214" role="img" aria-label="規格化平均磁化の時間変化">
   <text x="78" y="13">M / Mₛ</text>
   <path d="M78 21V165H462 M78 93H462" stroke="currentColor" opacity=".45" fill="none"/>
   <text v-for="m in [1,0,-1]" :key="m" x="69" :y="y(m)+4" text-anchor="end">{{m}}</text>
   <g v-if="field" class="field">
    <path d="M462 21V165" stroke="currentColor" opacity=".6"/>
    <text x="462" y="13" text-anchor="end">{{field.label}} (mT)</text>
    <text v-for="m in [1,0,-1]" :key="m" x="471" :y="y(m)+4">{{fmt(m*field.scale)}}</text>
    <polyline class="plan" :points="field.plan" stroke="#92959e" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>
    <polyline v-if="applied" class="applied" :points="applied.points" stroke="currentColor" stroke-width="2.2"/>
   </g>
   <path v-if="flip!==null" :d="'M'+x(flip/grid.steps)+' 21V165'" stroke="#e78c25" stroke-width="2" stroke-dasharray="4 3"/>
   <polyline v-for="i in selected" :key="i" :stroke="colors[i]" :stroke-width="component===i?2.8:1.5"
    :points="frames.map(r=>point(r.step/grid.steps,r.avg[i])).join(' ')"/>
   <path v-if="current" :d="'M'+cursor+' 21V165'" stroke="currentColor" stroke-dasharray="3 2"/>
   <circle v-if="applied" class="field" :cx="cursor" :cy="applied.y" r="4.5" stroke="var(--vp-c-bg)" stroke-width="1.2"/>
   <text v-for="u in [0,.25,.5,.75,1]" :key="u" :x="x(u)" y="185" text-anchor="middle">{{fmt(u*grid.steps*(axis==='step'?1:grid.dt))}}</text>
   <text x="270" y="208" text-anchor="middle">{{axis==='step'?'ステップ':'時間 (ps)'}}</text>
  </svg>
  <div class="keys">

   <span v-if="field" class="planned">入力予定</span>
   <span v-if="applied" class="actual field">印加済み {{field.label}} = {{fmt(applied.value)}} mT</span>
   <span v-if="flip!==null" class="marker">磁場切替</span>
  </div>
 </section>
</template>
<style scoped>
label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;min-height:36px}
label i{width:14px;height:3px}
input{appearance:auto;width:16px;height:16px;cursor:pointer}
svg{cursor:crosshair;display:block;width:100%;fill:currentColor;font-size:14px;font-variant-numeric:tabular-nums}
polyline{fill:none;stroke-linejoin:round}
.field{color:var(--vp-c-text-2);fill:currentColor}
.keys{display:flex;justify-content:center;align-items:center;gap:5px 12px;flex-wrap:wrap;font-size:13px}
.keys span{display:inline-flex;align-items:center;gap:5px}
.planned::before,.actual::before{content:"";width:23px;border-top:3px dotted #92959e}
.actual::before{border-top:2px solid currentColor}
.marker{border-left:2px dashed #e78c25;padding-left:6px}
</style>
