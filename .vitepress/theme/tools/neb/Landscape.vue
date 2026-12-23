<script setup>
import {computed,ref,watchPostEffect} from 'vue'
import {field,saddle} from './path.mjs'
import {surface} from './discover.mjs'
const props=defineProps({p:Object,snap:Object,event:Object})
const canvas=ref()
const isOff=computed(()=>!!props.event)
const bg=computed(()=>{
 const c=document.createElement('canvas')
 c.width=600;c.height=380
 const g=c.getContext('2d'),off=isOff.value
 const min=off?-.13:Math.min(props.p.offset,0)
 const scale=off?.85:saddle(props.p)-min
 for(let y=0;y<380;y+=2)for(let x=0;x<600;x+=2){
  const pos=[(x-300)/190,(190-y)/(off?136:160)]
  const f=off?surface(pos):field(pos,props.p)
  const z=Math.max(0,(f.energy-min)/scale)
  const v=Math.min(1,Math.log1p(z)/1.35)
  const contour=Math.max(0,1-Math.abs(v*12-Math.round(v*12))*11)
  g.fillStyle='hsl('+(193+62*v)+' 46% '+(22+45*v+(v<1?9*contour:0))+'%)'
  g.fillRect(x,y,2,2)
 }
 return c
})
watchPostEffect(()=>{
 if(!canvas.value)return
 const g=canvas.value.getContext('2d'),e=props.event
 const point=([x,y])=>[300+x*190,190-y*(e?136:160)]
 function line(pts,color){
  g.strokeStyle=color;g.lineWidth=3;g.beginPath()
  pts.forEach(p=>g.lineTo(...point(p)));g.stroke()
 }
 function dot(p,color,size=7){
  g.fillStyle=color;g.beginPath();g.arc(...point(p),size,0,Math.PI*2);g.fill()
  g.lineWidth=1.5;g.strokeStyle='#13263f';g.stroke()
 }
 g.drawImage(bg.value,0,0)
 if(e){
  for(const a of e.exits){
   line([e.from,a.peak,a.to],'#b6c7de')
   dot(a.peak,'white');dot(a.to,'white')
  }
  line([e.from,e.peak,e.to],'#fcd45a')
  dot(e.from,'#54ffc9',10);dot(e.peak,'#fcd45a');dot(e.to,'#ff9765',10)
 }else{
  const {points,peak}=props.snap
  line(points,'white')
  points.forEach((p,i)=>dot(p,i===peak?'#ffda63':i===0?'#54ffc9':i===points.length-1?'#ff9765':'white',i===peak?10:6))
 }
 g.font='16px system-ui';g.fillStyle='white';g.fillText('y (Å)',10,24);g.fillText('x (Å)',548,370)
 for(const x of [-1,0,1]){
  g.fillText(x,295+190*x,370)
  g.fillText(x,12,195-x*(e?136:160))
 }
})
</script>
<template><canvas ref="canvas" width="600" height="380" aria-label="U(x,y)"></canvas></template>
