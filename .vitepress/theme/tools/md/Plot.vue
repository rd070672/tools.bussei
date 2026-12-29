<script setup>
import {computed,ref} from 'vue'
const svg=ref(null)
defineExpose({svg})
const p=defineProps({points:Array,reference:Array,index:Number,axis:String,readOnly:Boolean,precise:Boolean,errors:Array,segmented:Boolean})
const view=computed(()=>{
 const bands=p.errors?.length===p.points.length?[1,-1].flatMap(sign=>{
  const a=p.points.map(([x,y],i)=>[x,y+sign*p.errors[i]])
  return sign===1?a:a.reverse()
 }):[]
 const all=p.points.concat(p.reference||[],bands)
 const x=all.map(a=>a[0]),y=all.map(a=>a[1])
 const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y)
 const locate=([u,v])=>[r===l?266:85+362*(u-l)/(r-l),t===b?87:153-132*(v-b)/(t-b)]
 const line=rows=>rows.map(v=>locate(v).join(',')).join(' ')
 const segments=rows=>{
  if(!p.segmented)return [line(rows)]
  const groups=[]
  for(const row of rows){
   if(!groups.length||row[3])groups.push([])
   groups.at(-1).push(row)
  }
  return groups.map(line)
 }
 const fmt=v=>!p.precise&&Math.abs(v)<1e-10?0:Number(v.toPrecision(4))
 return {left:l,right:r,band:line(bands),lines:segments(p.points),refs:p.reference?segments(p.reference):[],pin:p.points.length===1?locate(p.points[0]):p.points[p.index]&&locate(p.points[p.index]),l:fmt(l),r:fmt(r),t:fmt(t),b:fmt(b)}
})
const emit=defineEmits(['pick'])
function pick(e){
 if(p.readOnly||p.index==null||!p.points.length)return
 const m=svg.value.getScreenCTM()
 if(!m)return
 const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()).x
 const {left,right}=view.value
 const target=left+(right-left)*(x-85)/362
 const dist=i=>Math.abs(p.points[i][0]-target)
 emit('pick',p.points.reduce((best,_,i)=>dist(i)<dist(best)?i:best,0))
}
</script>
<template>
 <svg ref="svg" @click="pick" :style="{cursor:!readOnly&&index!=null?'crosshair':null}" viewBox="0 0 470 200" role="img" :aria-label="axis">
  <path d="M85 21V153H447M85 21H447M85 87H447" fill="none" stroke="currentColor" opacity=".2"/>
  <polygon v-if="view.band" :points="view.band" fill="var(--accent)" fill-opacity=".18"/>
  <polyline v-for="(line,i) in view.refs" :key="'ref'+i" :points="line" stroke="#e98c36" stroke-dasharray="6 3"/>
  <polyline v-for="(line,i) in view.lines" :key="i" :points="line" stroke="var(--accent)"/>
  <circle v-if="view.pin" :cx="view.pin[0]" :cy="view.pin[1]" r="4.5" fill="var(--accent)"/>
  <g fill="currentColor" text-anchor="end" font-size="15">
   <text x="78" y="24">{{view.t}}</text><text x="78" y="157">{{view.b}}</text>
   <text x="85" y="176" text-anchor="start">{{view.l}}</text><text x="452" y="176">{{view.r}}</text>
   <text x="260" y="191" text-anchor="middle">{{axis}}</text>
  </g>
 </svg>
</template>
<style scoped>svg{width:100%;display:block}polyline{fill:none;stroke-width:2.4;stroke-linejoin:round}</style>
