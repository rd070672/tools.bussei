<script setup>
import {ref,computed} from 'vue'
const props=defineProps({atoms:Array,path:Object,params:Object})
const az=ref(.4),el=ref(.24),shells=ref(false)
let start
function down(e){start=[e.clientX,e.clientY,az.value,el.value];e.currentTarget.setPointerCapture(e.pointerId)}
function move(e){
 if(!start||!e.currentTarget.hasPointerCapture(e.pointerId))return
 az.value=start[2]+(e.clientX-start[0])/100;el.value=start[3]-(e.clientY-start[1])/100
}
function project([x,y,z]){
 const a=az.value,b=el.value,s=118/props.params.cluster
 const u=x*Math.cos(a)-y*Math.sin(a),v=x*Math.sin(a)+y*Math.cos(a)
 return {x:s*u,y:-s*(z*Math.cos(b)-v*Math.sin(b)),depth:s*(z*Math.sin(b)+v*Math.cos(b))}
}
const colors=['#8462eb','#158c99','#dd7136','#4484ca','#c34d80','#619448']
const species=computed(()=>[...new Set(props.atoms.map(t=>t.s))])
const points=computed(()=>props.atoms.map(t=>({...t,...project(t.v),hot:props.path?.vertices.some(a=>Math.hypot(...a.v.map((x,i)=>x-t.v[i]))<.002)})).sort((a,b)=>a.depth-b.depth))
const line=computed(()=>props.path?.vertices.map(a=>{const {x,y}=project(a.v);return x+','+y}).join(' ')+' 0,0')
</script>
<template>
<div class="scene">
 <svg viewBox="-175 -135 350 270" role="img" aria-label="吸収原子を中心とするクラスター。ドラッグで回転" @pointerdown="down" @pointermove="move">
  <circle r="118" stroke="currentColor" stroke-opacity=".12" fill="none"/>
  <g v-if="shells" fill="none" stroke-dasharray="4 4">
   <circle :r="118*params.scf/params.cluster" stroke="#cf7b12"/><circle :r="118*params.fms/params.cluster" stroke="#008495"/>
  </g>
  <g v-for="(t,j) in points" :key="j" :transform="'translate('+t.x+','+t.y+')'" :opacity="t.r===0||t.hot?1:path?.vertices?.length ? .25 : .7+t.depth/470">
   <title>{{t.s}} #{{t.i+1}} · {{t.r.toFixed(4)}} Å</title>
   <circle :r="!t.r?10:t.hot?8:5.7+t.depth/95" :fill="colors[species.indexOf(t.s)%colors.length]" :stroke="t.hot||!t.r?'#f59e0b':'white'" :stroke-width="t.hot||!t.r?2:.7"/>
   <circle cx="-1.6" cy="-2" r="1.6" fill="white" opacity=".52"/>
  </g>
  <polyline v-if="path" :points="line" stroke="#ee8a13" stroke-width="2.6" stroke-linejoin="round" fill="none"/>
  <g v-for="(v,i) in [[1,0,0],[0,1,0],[0,0,1]]" :key="i" transform="translate(-141,98)">
   <line :x2="project(v).x*params.cluster*.16" :y2="project(v).y*params.cluster*.16" stroke="currentColor"/>
   <text :x="project(v).x*params.cluster*.23" :y="project(v).y*params.cluster*.23+4" font-size="11" fill="currentColor" text-anchor="middle">{{'xyz'[i]}}</text>
  </g>
 </svg>
 <div class="legend"><span v-for="(s,i) in species" :key="s"><b :style="{color:colors[i%colors.length]}">●</b> {{s}} {{atoms.filter(a=>a.s===s).length}}</span>
 <label><input type="checkbox" v-model="shells"> SCF / FMS 半径</label></div>
 <small>ドラッグで回転 · 橙枠は吸収原子と選択経路</small>
</div>
</template>
<style scoped>
.scene{text-align:center}.scene svg{width:100%;height:292px;touch-action:none;cursor:grab}.legend{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;font-size:13px}.legend input{vertical-align:middle}small{color:var(--muted)}
</style>
