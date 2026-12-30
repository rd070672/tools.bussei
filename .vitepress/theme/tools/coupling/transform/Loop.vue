<script setup>
import {ref,computed} from 'vue'
import {fmt} from '../front/labels.mjs'
const props=defineProps({rows:Array,index:Number,bc:String})
const emit=defineEmits(['pick'])
const hover=ref(-1),i=computed(()=>hover.value<0?props.index:Math.min(props.rows.length-1,hover.value))
const s=computed(()=>props.rows[i.value].stats)
const axis=computed(()=>props.bc==='shear'?['xy','tau','γxy','τxy']:props.bc==='y'?['yy','sy','εyy','σyy']:['xx','sx','εxx','σxx'])
const path=computed(()=>props.rows.map(r=>[r.stats[axis.value[0]],r.stats[axis.value[1]]]))
const bounds=computed(()=>[0,1].map(k=>{
 const a=path.value.map(r=>r[k]),lo=Math.min(...a),hi=Math.max(...a),pad=Math.max(.05*(hi-lo),.0001)
 return [lo-pad,hi-lo+2*pad]
}))
const coords=computed(()=>path.value.map(([x,y])=>[72+445*(x-bounds.value[0][0])/bounds.value[0][1],174-145*(y-bounds.value[1][0])/bounds.value[1][1]]))
function read(e){
 const {left,top,width,height}=e.currentTarget.getBoundingClientRect()
 const a=(e.clientX-left)/width*544,b=(e.clientY-top)/height*215
 let dist=Infinity
 coords.value.forEach(([x,y],j)=>{const t=(x-a)**2+(y-b)**2;if(t<dist){dist=t;hover.value=j}})
}
</script>
<template>
<div class="curve">
 <div class="bar"><b>平均応力とひずみ</b><span>{{axis[2]}} {{fmt(path[i][0])}} % · {{axis[3]}} {{fmt(path[i][1])}} MPa</span></div>
 <svg viewBox="0 0 544 215" role="img" aria-label="σ(ε)" @pointermove="read" @pointerleave="hover=-1" @click="read($event);emit('pick',i)">
  <g v-for="t in [0,.5,1]" :key="t">
    <path :d="'M72 '+(174-145*t)+'h445'" stroke="var(--line)"/>
    <text x="65" :y="179-145*t" text-anchor="end">{{fmt(bounds[1][0]+bounds[1][1]*t)}}</text>
    <text :x="72+445*t" y="197" text-anchor="middle">{{fmt(bounds[0][0]+t*bounds[0][1])}}</text>
  </g>
  <path :d="coords.map(([x,y],k)=>(k?'L':'M')+x+','+y).join(' ')" stroke="var(--accent)" fill="none" stroke-width="2.5"/>
  <circle :cx="coords[i][0]" :cy="coords[i][1]" r="6.5" fill="#049d98" stroke="white" stroke-width="1.5"/>
 </svg>
 <p>t = {{fmt(s.time)}} ns · {{axis[2]}} (%) → · {{axis[3]}} (MPa) ↑</p>
</div>
</template>
<style scoped>
.curve{min-width:0}.bar{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:14px}.bar span,b{color:var(--accent)}
svg{width:100%;display:block;cursor:crosshair}text{font-size:13px;fill:var(--vp-c-text-2)}p{color:var(--vp-c-text-2);font-size:13px}
</style>