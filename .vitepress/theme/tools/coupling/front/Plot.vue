<script setup>
import {computed,ref} from 'vue'
import {fmt} from './labels.mjs'

const props=defineProps({x:Array,y:{required:true},unit:String,axis:String,selected:Number,title:String,color:String,other:Array,points:Array,bounds:Array})
const emit=defineEmits(['pick'])
const hover=ref(null)
const limits=computed(()=>{
  if(props.bounds)return props.bounds
  const valid=Array.from(props.y).concat(props.other??[],props.points?.map(pt=>pt[1])??[]).filter(Number.isFinite)
  if(!valid.length)return [0,1]
  const a=Math.min(...valid),b=Math.max(...valid),margin=a===b?(Math.abs(a)*.05||.001):.08*(b-a)
  return [a-margin,b+margin]
})
function project(x,y){
  const [a,b]=limits.value,start=props.x[0],width=props.x.at(-1)-start||1
  return [88+452*(x-start)/width,!Number.isFinite(y)?NaN:145-(y-a)*122/(b-a)]
}
const coordinates=computed(()=>props.x.map((x,i)=>project(x,props.y[i])))
const path=computed(()=>coordinates.value.map(([x,y],i)=>!Number.isFinite(y)?'':
  (i&&Number.isFinite(coordinates.value[i-1][1])?'L':'M')+x+','+y).join(' '))
const index=computed(()=>Math.min(props.x.length-1,Math.max(0,hover.value??props.selected??0)))
const point=computed(()=>coordinates.value[index.value])
function read(event){
  const box=event.currentTarget.getBoundingClientRect()
  const t=((event.clientX-box.left)/box.width*562-88)/452
  // A reversal or final checkpoint may break the regular sampling grid.
  const target=props.x[0]+t*(props.x.at(-1)-props.x[0])
  let best=0
  for(let i=1;i<props.x.length;i++)if(Math.abs(props.x[i]-target)<Math.abs(props.x[best]-target))best=i
  hover.value=best
}
</script>
<template>
  <div class="plot" :style="{color:color||'var(--vp-c-brand-1)'}">
    <div class="readout"><strong>{{title}}</strong><span><b v-if="other" style="color:#cf7923">{{fmt(other[index])}} / </b>{{fmt(y[index])}} {{unit}}</span></div>
    <svg viewBox="0 0 562 187" role="img" :aria-label="title" @pointermove="read" @pointerleave="hover=null" @click="read($event);emit('pick',index)">
      <g v-for="k in [0,.5,1]" :key="k">
        <path :d="'M88 '+(145-122*k)+'H540'" stroke="var(--vp-c-divider)" />
        <text x="80" :y="150-122*k" text-anchor="end">{{fmt(limits[0]+k*(limits[1]-limits[0]))}}</text>
      </g>
      <path v-if="other" :d="x.map((v,i)=>Number.isFinite(other[i])?((i&&Number.isFinite(other[i-1])?'L':'M')+project(v,other[i]).join(',')):'').join(' ')" fill="none" stroke="#dc842f" stroke-width="2.3" stroke-dasharray="5 3"/>
      <circle v-for="([u,v],k) in points" :key="'dot'+k" :cx="project(u,v)[0]" :cy="project(u,v)[1]" r="3.5" fill="#dc842f"/>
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
