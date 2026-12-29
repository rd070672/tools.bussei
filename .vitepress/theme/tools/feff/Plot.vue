<script setup>
import {ref,onMounted,onBeforeUnmount,watch} from 'vue'
import {save} from './archive.mjs'
const props=defineProps({plot:Object})
const canvas=ref(),range=ref(null),tip=ref('')
let observer,start=null,axes
const fmt=x=>Number(x.toPrecision(4)).toString()
function draw(){
 const c=canvas.value
 if(!c)return
 const w=Math.max(280,c.clientWidth),h=252
 c.width=w*3;c.height=h*3
 const g=c.getContext('2d')
 g.scale(3,3)
 const {lines,x,y}=props.plot
 let min=Infinity,max=-Infinity,lo=Infinity,hi=-Infinity
 for(const l of lines)for(const [u,v] of l.rows){
  min=Math.min(min,u);max=Math.max(max,u)
  if(range.value&&(u<range.value[0]||u>range.value[1]))continue
  lo=Math.min(lo,v);hi=Math.max(hi,v)
 }
 if(!isFinite(lo)){range.value=null;return}
 if(range.value)[min,max]=range.value
 const pad=(hi-lo||1)*.08
 lo-=pad;hi+=pad
 const left=58,right=w-20,bottom=h-44,top=28
 const X=v=>left+(v-min)/(max-min||1)*(right-left),Y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top)
 axes={left,right,min,max}
 g.fillStyle='#fff';g.fillRect(0,0,w,h)
 g.font='12px system-ui';g.fillStyle='#43516a';g.textAlign='left';g.fillText(y,10,16)
 g.textAlign='center';g.fillText(x,(left+right)/2,h-5)
 for(const [a,b,vertical] of [[lo,hi,true],[min,max,false]]){
  const rough=(b-a)/(vertical?5:Math.max(3,Math.floor(w/68))),unit=10**Math.floor(Math.log10(rough||1))
  const step=unit*[1,2,2.5,5,10].find(m=>m*unit>=rough)
  for(let j=0;j<16;j++){
   const val=(Math.ceil(a/step)+j)*step
   if(val>b)break
   g.beginPath();g.strokeStyle=val===0?'#bdc5d8':'#e7ecf5'
   if(vertical){
    g.moveTo(left,Y(val));g.lineTo(right,Y(val));g.textAlign='right';g.fillText(fmt(val),left-7,Y(val)+4)
   }else{
    g.moveTo(X(val),bottom);g.lineTo(X(val),top);g.textAlign='center';g.fillText(fmt(val),X(val),bottom+17)
   }
   g.stroke()
  }
 }
 g.save();g.beginPath();g.rect(left,top,right-left,bottom-top);g.clip()
 if(props.plot.band){
  const [a,b]=props.plot.band;g.fillStyle='#7c3aed10';g.fillRect(X(a),top,X(b)-X(a),bottom-top)
 }
 for(const l of lines){
  g.beginPath();g.strokeStyle=l.color;g.lineWidth=l.dash?1.6:2
  g.setLineDash(l.dash?[5,3]:[])
  for(const [u,v] of l.rows)g.lineTo(X(u),Y(v))
  g.stroke()
 }
 g.restore()
}
function coord(e){
 const {left,right,min,max}=axes
 return min+(max-min)*Math.min(1,Math.max(0,(e.clientX-canvas.value.getBoundingClientRect().left-left)/(right-left)))
}
function hover(e){
 const x=coord(e)
 tip.value=fmt(x)+'   ·   '+props.plot.lines.flatMap(l=>{
  if(!l.rows.length||l.rows[0][0]>x||l.rows.at(-1)[0]<x)return []
  const row=l.rows.reduce((a,b)=>Math.abs(a[0]-x)<=Math.abs(b[0]-x)?a:b)
  return [l.label+' '+fmt(row[1])]
 }).join('   /   ')
}
function zoom(e){
 if(start==null)return
 const x=coord(e)
 if(Math.abs(start-x)>(axes.max-axes.min)*.03)range.value=[start,x].sort((a,b)=>a-b)
 start=null
}
function png(){canvas.value.toBlob(blob=>save(props.plot.id+'.png',blob))}
onMounted(()=>{observer=new ResizeObserver(draw);observer.observe(canvas.value);draw()})
onBeforeUnmount(()=>observer?.disconnect())
watch(()=>props.plot,()=>{range.value=null;tip.value='';draw()})
watch(range,draw)
</script>
<template>
<section>
 <header><h3>{{plot.title}}</h3><button v-if="range" @click="range=null">全域</button><button @click="png">PNG ↓</button></header>
 <div class="legend"><span v-for="(l,i) in plot.lines" :key="i"><b :style="{color:l.color}">{{l.dash?'┄':'━'}}</b> {{l.label}}</span></div>
 <canvas ref="canvas" :aria-label="plot.title" @pointermove="hover" @pointerdown="start=coord($event);canvas.setPointerCapture($event.pointerId)" @pointerup="zoom" @pointercancel="start=null" @pointerleave="tip=''"/>
 <div class="tip">{{tip||plot.note||'横方向にドラッグして拡大'}}</div>
</section>
</template>
<style scoped>
section{min-width:0;background:#fff;color:#202c47;border:1px solid #dde2ee;padding:16px;border-radius:12px}
header,.legend{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
h3{font-size:16px;font-weight:700;margin-right:auto}button{color:#6436ba;font-size:13px}
canvas{height:252px;width:100%;cursor:crosshair;touch-action:pan-y}
.legend,.tip{font-size:12px;color:#54627b;line-height:1.6;margin-top:6px}.tip{min-height:20px}
</style>
