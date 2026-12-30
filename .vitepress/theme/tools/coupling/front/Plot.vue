<script setup>
import {computed,ref} from 'vue'
import {fmt} from './labels.mjs'

const props=defineProps({x:Array,y:{required:true},unit:String,axis:String,selected:Number,title:String,color:String})
const emit=defineEmits(['pick'])
const hover=ref(null)
const limits=computed(()=>{
  const valid=Array.from(props.y).filter(Number.isFinite)
  if(!valid.length)return [0,1]
  const a=Math.min(...valid),b=Math.max(...valid),margin=a===b?(Math.abs(a)*.05||.001):.08*(b-a)
  return [a-margin,b+margin]
})
const coordinates=computed(()=>{
  const [a,b]=limits.value,start=props.x[0],width=props.x.at(-1)-start||1
  return props.x.map((x,i)=>[88+452*(x-start)/width,!Number.isFinite(props.y[i])?NaN:145-(props.y[i]-a)*122/(b-a)])
})
const path=computed(()=>coordinates.value.map(([x,y],i)=>!Number.isFinite(y)?'':
  (i&&Number.isFinite(coordinates.value[i-1][1])?'L':'M')+x+','+y).join(' '))
const index=computed(()=>Math.min(props.x.length-1,Math.max(0,hover.value??props.selected??0)))
const point=computed(()=>coordinates.value[index.value])
function read(event){
  const box=event.currentTarget.getBoundingClientRect()
  const t=((event.clientX-box.left)/box.width*562-88)/452
  hover.value=Math.max(0,Math.min(props.x.length-1,Math.round(t*(props.x.length-1))))
}
</script>
<template>
  <div class="plot" :style="{color:color||'var(--vp-c-brand-1)'}">
    <div class="readout"><strong>{{title}}</strong><span>{{fmt(y[index])}} {{unit}}</span></div>
    <svg viewBox="0 0 562 187" role="img" :aria-label="title" @pointermove="read" @pointerleave="hover=null" @click="read($event);emit('pick',index)">
      <g v-for="k in [0,.5,1]" :key="k">
        <path :d="'M88 '+(145-122*k)+'H540'" stroke="var(--vp-c-divider)" />
        <text x="80" :y="150-122*k" text-anchor="end">{{fmt(limits[0]+k*(limits[1]-limits[0]))}}</text>
      </g>
      <path :d="path" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.5"/>
      <line v-if="point" :x1="point[0]" :x2="point[0]" y1="15" y2="145" stroke="currentColor" stroke-dasharray="4 4"/>
      <circle v-if="point&&Number.isFinite(point[1])" :cx="point[0]" :cy="point[1]" r="5" fill="currentColor"/>
      <text x="88" y="173">{{fmt(x[0])}}</text>
      <text x="314" text-anchor="middle" y="173">{{axis}} · {{fmt(x[index])}}</text>
      <text x="540" text-anchor="end" y="173">{{fmt(x.at(-1))}}</text>
    </svg>
  </div>
</template>
<style scoped>
.plot{min-width:0;font-variant-numeric:tabular-nums}
svg{width:100%;cursor:crosshair;display:block}
text{font:14px var(--vp-font-family-base);fill:var(--vp-c-text-2)}
.readout{display:flex;align-items:baseline;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:14px}
strong{font-weight:550;color:var(--vp-c-text-1)}
span{font-weight:650}
@media(max-width:620px){text{font-size:16px}}
</style>
