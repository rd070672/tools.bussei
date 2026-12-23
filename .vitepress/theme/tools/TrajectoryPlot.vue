<script setup>
import {computed,ref} from 'vue'
const p=defineProps({rows:Array,axis:String,reference:Array,dual:Boolean,through:Number,full:Boolean})
const hover=ref(null)
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(3)):'—'
const view=computed(()=>{
 const all=p.rows.concat(p.reference||[])
 const xs=all.map(r=>r[0])
 const ys=all.flatMap(r=>r.slice(1,p.dual?3:2)).filter(Number.isFinite)
 const left=Math.min(...xs),right=Math.max(...xs)
 const trend=p.through!=null&&ys.length
 const low=trend?Math.max(0,Math.floor(Math.min(...ys)*20-0.5)/20):Math.min(0,...ys)
 const high=trend?Math.min(1.05,Math.ceil(Math.max(...ys)*20+0.5)/20):Math.max(0,...ys)||1
 const X=x=>right===left?181:41+281*(x-left)/(right-left)
 const Y=y=>120-108*(y-low)/(high-low)
 const line=(rows,k)=>{
  let path='',start=true
  for(const r of rows){
   if(!Number.isFinite(r[k])){start=true;continue}
   path+=(start?'M':'L')+X(r[0]).toFixed(2)+' '+Y(r[k]).toFixed(2)
   start=false
  }
  return path
 }
 return {X,Y,left,right,low,high,line,ref:line(p.reference||[],1)}
})
const visible=computed(()=>p.full||p.through==null?p.rows:p.rows.slice(0,p.through+1))
const pin=computed(()=>p.rows[p.through])
const point=computed(()=>{
 if(hover.value==null)return null
 const {left,right}=view.value
 const x=left+(right-left)*hover.value
 return visible.value.reduce((a,b)=>Math.abs(a[0]-x)<=Math.abs(b[0]-x)?a:b)
})
function inspect(e){
 const rect=e.currentTarget.getBoundingClientRect()
 hover.value=((e.clientX-rect.left)/rect.width*334-41)/281
}
</script>
<template>
 <svg viewBox="0 0 334 158" role="img" :aria-label="axis" @pointermove="inspect" @pointerleave="hover=null">
  <path d="M41 12V120H322M41 66H322M41 12H322" stroke="currentColor" opacity=".22" fill="none"/>
  <g fill="currentColor" font-size="11.5">
   <g text-anchor="end"><text x="36" y="16">{{fmt(view.high)}}</text><text x="36" y="123">{{fmt(view.low)}}</text></g>
   <text x="41" y="135">{{fmt(view.left)}}</text><text x="322" y="135" text-anchor="end">{{fmt(view.right)}}</text>
   <text x="181" y="152" text-anchor="middle">{{axis}}</text>
  </g>
  <g fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
   <path v-if="reference" :d="view.ref" stroke="currentColor" opacity=".45" stroke-dasharray="3 4"/>
   <path :d="view.line(visible,1)" stroke="var(--accent)"/>
   <path v-if="dual" :d="view.line(visible,2)" stroke="#db8121" stroke-dasharray="4 2"/>
   <template v-if="through!=null&&rows.length<=500">
    <g v-for="row in visible" :key="row[0]">
     <circle v-if="Number.isFinite(row[1])" :cx="view.X(row[0])" :cy="view.Y(row[1])" r="1.2" fill="var(--accent)"/>
     <circle v-if="Number.isFinite(row[2])" :cx="view.X(row[0])" :cy="view.Y(row[2])" r="1.2" fill="#db8121"/>
    </g>
   </template>
  </g>
  <g v-if="pin||point">
   <path :d="'M'+view.X((point||pin)[0])+' 12v108'" stroke="currentColor" opacity=".5"/>
   <template v-for="k in (dual?2:1)" :key="k">
    <circle v-if="Number.isFinite((point||pin)[k])" :cx="view.X((point||pin)[0])" :cy="view.Y((point||pin)[k])" r="3" :fill="k===1?'var(--accent)':'#db8121'"/>
   </template>
  </g>
  <g v-if="point" font-size="12" text-anchor="middle">
   <rect x="75" y="1" width="212" height="19" rx="5" fill="var(--vp-c-bg)" opacity=".96"/>
   <text x="181" y="15" fill="currentColor">{{point.slice(0,dual?3:2).map(fmt).join('  ·  ')}}</text>
  </g>
 </svg>
</template>
<style scoped>
svg{display:block;width:100%;font-variant-numeric:tabular-nums;cursor:crosshair}
</style>
