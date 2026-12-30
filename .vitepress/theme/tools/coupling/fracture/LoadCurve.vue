<script setup>
import {ref,computed} from 'vue'
import {fmt} from '../front/labels.mjs'
const props=defineProps({rows:Array,index:Number})
const emit=defineEmits(['pick'])
const hover=ref(-1),i=computed(()=>hover.value<0?props.index:Math.min(props.rows.length-1,hover.value))
const s=computed(()=>props.rows[i.value].stats)
const xmax=computed(()=>Math.max(...props.rows.map(r=>r.stats.load))||1)
const ymax=computed(()=>Math.max(...props.rows.map(r=>r.stats.reaction))||1)
const ymin=computed(()=>Math.min(0,...props.rows.map(r=>r.stats.reaction)))
const coords=computed(()=>props.rows.map(({stats:r},j)=>[72+445*r.load/xmax.value,174-145*(r.reaction-ymin.value)/(ymax.value-ymin.value),j&&r.crack>props.rows[j-1].stats.crack]))
function read(e){
 const {left,top,width,height}=e.currentTarget.getBoundingClientRect()
 const a=(e.clientX-left)/width*544,b=(e.clientY-top)/height*215
 let dist=Infinity
 coords.value.forEach(([x,y],j)=>{const t=(x-a)**2+(y-b)**2;if(t<dist){dist=t;hover.value=j}})
}
</script>
<template>
<div class="curve">
 <div class="bar"><b>反力と端部開口</b><span>{{fmt(s.load)}} nm · {{fmt(s.reaction)}} N/m</span></div>
 <svg viewBox="0 0 544 215" role="img" aria-label="F(δ)" @pointermove="read" @pointerleave="hover=-1" @click="read($event);emit('pick',i)">
  <g v-for="t in [0,.5,1]" :key="t">
    <path :d="'M72 '+(174-145*t)+'h445'" stroke="var(--line)"/>
    <text x="65" :y="179-145*t" text-anchor="end">{{fmt(ymin+(ymax-ymin)*t)}}</text>
    <text :x="72+445*t" y="197" text-anchor="middle">{{fmt(t*xmax)}}</text>
  </g>
  <path :d="coords.map(([x,y],k)=>(k?'L':'M')+x+','+y).join(' ')" stroke="var(--accent)" fill="none" stroke-width="2.5"/>
  <g v-for="([x,y,jump],k) in coords" :key="k"><circle v-if="jump" :cx="x" :cy="y" r="4.2" fill="#e1892e"/></g>
  <circle :cx="coords[i][0]" :cy="coords[i][1]" r="6.5" fill="#049d98" stroke="white" stroke-width="1.5"/>
 </svg>
 <p><span>橙点はき裂進展、緑点は選択時点です。</span> · a = {{fmt(s.crack)}} nm</p>
</div>
</template>
<style scoped>
.curve{min-width:0}.bar{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:14px}.bar span,b{color:var(--accent)}
svg{width:100%;display:block;cursor:crosshair}text{font-size:13px;fill:var(--vp-c-text-2)}p{color:var(--vp-c-text-2);font-size:13px}
</style>