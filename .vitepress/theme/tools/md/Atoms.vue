<script setup>
import {downloadResult} from '../../measure.mjs'
import {axisViews,angles} from '../axis-views.mjs'
function setAxis(indices){
 const [a,e]=angles(indices.map((v,i)=>v*props.frame.L[i]),true)
 az.value=a;el.value=e
}
import {ref,computed,watch,onMounted} from 'vue'
import {rotate} from '../polytope.mjs'
import {materials} from './presets.mjs'

const props=defineProps({meta:Object,p:Object,frame:Object,history:Array,relaxed:Boolean})
const canvas=ref(null),az=ref(26),el=ref(20),zoom=ref(1),color=ref('type'),selected=ref(0),trail=ref(false)
const cg=computed(()=>props.p.mode==='cg')
const grains=computed(()=>!!props.meta.species)
const spec=computed(()=>grains.value?props.meta.species:props.p.architecture==='composite'?['高分子','フィラー']:cg.value?(props.p.architecture==='homo'?['A']:['A','B']):materials[props.p.material].species)
const values=computed(()=>color.value==='type'?null:props.frame[color.value])
const limits=computed(()=>values.value?[Math.min(...values.value),Math.max(...values.value)]:[])
const tint=['#57d7e9','#ffa656']
let drag,hits=[]
const fmt=v=>Number(v.toPrecision(4))
function reset(){
 az.value=26;el.value=20;zoom.value=1;selected.value=0
 if(color.value==='chain'&&!cg.value)color.value='type'
}
watch(()=>props.meta,reset)
function draw(){
 const c=canvas.value
 if(!c)return
 const ctx=c.getContext('2d'),{meta,p,frame,history}=props,{L}=frame,flat=p.dim===2
 const origin=L.map((v,k)=>k<p.dim?v/2:0)
 const angle=flat?0:az.value,tilt=flat?-90:el.value
 const project=r=>rotate(r.map((v,k)=>v-origin[k]),angle,tilt)
 const corners=Array.from({length:flat?4:8},(_,i)=>project(L.map((v,k)=>i&(1<<k)?v:0)))
 // Rotated bicrystals, incoming atoms and moving grips can extend beyond
 // the original box. Reserve space for the projected radii at unit zoom.
 let halfX=Math.max(...corners.map(r=>Math.abs(r[0]))),halfY=Math.max(...corners.map(r=>Math.abs(r[1])))
 if(!meta.periodic)for(let i=0;i<frame.r.length;i+=3){
  const [x,y]=project(Array.from(frame.r.slice(i,i+3)))
  halfX=Math.max(halfX,Math.abs(x)+.5*meta.spacing)
  halfY=Math.max(halfY,Math.abs(y)+.5*meta.spacing)
 }
 const scale=zoom.value*Math.min(470/halfX,345/halfY)
 const xy=([x,y,z])=>[500+scale*x,380+scale*y,scale*z]
 const radius=Math.max(1.2,Math.min(52,scale*meta.spacing*(flat?.4:.32)))
 const point=(f,i)=>{
  const r=Array.from(f.r.slice(3*i,3*i+3))
  if(meta.periodic)for(let k=0;k<p.dim;k++)r[k]-=f.L[k]*Math.floor(r[k]/f.L[k])
  return xy(project(r))
 }
 ctx.fillStyle='#101a30';ctx.fillRect(0,0,1000,760)
 if(meta.periodic){
  ctx.strokeStyle='#6989b9';ctx.lineWidth=1.7
  corners.forEach((q,i)=>{
   for(let k=1;k<corners.length;k*=2)if(!(i&k)){
    ctx.beginPath();ctx.moveTo(...xy(q).slice(0,2));ctx.lineTo(...xy(corners[i+k]).slice(0,2));ctx.stroke()
   }
  })
 }
 const [lo,hi]=limits.value
 const chainColor=i=>'hsl('+Math.floor(i/p.length)*137.508%360+' 76% 63%)'
 if(cg.value||frame.links){
  // Draw both visible ends of a bond that crosses a periodic face.
  ctx.lineWidth=Math.max(2,radius*.38);ctx.lineCap='round'
  const links=frame.links??[]
  if(cg.value)for(let i=1;i<meta.types.length;i++){
   if(i%p.length!==0&&!(p.architecture==='composite'&&meta.types[i]))links.push([i,i-1])
  }
  for(const [i,j] of links){
   const a=Array.from(frame.r.slice(3*j,3*j+3), (v,k)=>v-L[k]*Math.floor(v/L[k]))
   const b=a.map((v,k)=>{
    const diff=frame.r[3*i+k]-frame.r[3*j+k]
    return v+diff-L[k]*Math.round(diff/L[k])
   })
   ctx.strokeStyle=!cg.value?'#ffcd67':Math.floor(i/p.length)===Math.floor(selected.value/p.length)?'#ffe278':chainColor(i)
   if(p.mode==='sinter')ctx.lineWidth=Math.max(2,frame.stats.neck*scale)
   let s=a,t=b
   for(let face=0;face<=3;face++){
    let f=1,axis=-1
    for(let k=0;k<3;k++)if(t[k]<0||t[k]>=L[k]){
     const v=((t[k]<0?0:L[k])-s[k])/(t[k]-s[k])
     if(v<=f){f=v;axis=k}
    }
    const u=s.map((v,k)=>v+f*(t[k]-v))
    ctx.beginPath();ctx.moveTo(...xy(project(s)));ctx.lineTo(...xy(project(u)));ctx.stroke()
    if(axis<0)break
    const shift=t[axis]<0?L[axis]:-L[axis]
    s=u;s[axis]+=shift;t[axis]+=shift
   }
  }
 }
 hits=Array.from(meta.types,(t,i)=>{
  const [x,y,z]=point(frame,i)
  const h=values.value?218-210*(values.value[i]-lo)/(hi-lo||1):0
  const fill=values.value?'hsl('+h+' 82% 63%)':meta.groups[i]===1?'#7d8fae':meta.groups[i]===2?'#ff9a5d':meta.groups[i]===3?'#ffe579':p.mode==='friction'&&i>=Math.ceil(meta.types.length/2)?'#f8c37d':tint[t]
  return {x,y,z,i,fill:color.value==='chain'&&!(p.architecture==='composite'&&t)?chainColor(i):fill,radius}
 }).sort((a,b)=>a.z-b.z)
 for(const {i,x,y,fill,radius:r} of hits){
  const gradient=ctx.createRadialGradient(x-.32*r,y-.38*r,.05*r,x,y,r)
  gradient.addColorStop(0,'#f5fdff');gradient.addColorStop(.36,fill);gradient.addColorStop(1,'#233653')
  ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  if(frame.moments){
   const [a,b]=rotate(frame.moments.slice(3*i,3*i+3),angle,tilt)
   ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.beginPath()
   ctx.moveTo(x,y);ctx.lineTo(x+r*a,y+r*b);ctx.stroke()
   ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x+r*a,y+r*b,2.4,0,2*Math.PI);ctx.fill()
  }
 }
 if(trail.value){
  ctx.strokeStyle='#ffe278';ctx.lineWidth=3;ctx.beginPath()
  let prev
  for(const f of history){
   if(f.step>frame.step)break
   const [x,y]=point(f,selected.value)
   if(!prev||meta.periodic&&Math.hypot(x-prev[0],y-prev[1])>scale*Math.min(...L.slice(0,p.dim))*.48)ctx.moveTo(x,y)
   else ctx.lineTo(x,y)
   prev=[x,y]
  }
  ctx.stroke()
 }
 const atom=hits.find(a=>a.i===selected.value)
 if(atom){
  ctx.strokeStyle='#ffe278';ctx.lineWidth=3;ctx.beginPath();ctx.arc(atom.x,atom.y,radius+3,0,2*Math.PI);ctx.stroke()
 }
}
onMounted(draw)
watch([()=>props.frame,az,el,color,selected,trail,zoom],draw,{flush:'post'})
function start(e){
 drag={x:e.clientX,y:e.clientY,a:az.value,b:el.value}
 e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e){
 if(!drag||props.p.dim!==3)return
 az.value=drag.a+(e.clientX-drag.x)*.5;el.value=drag.b-(e.clientY-drag.y)*.5
}
function end(e){
 if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
  const rect=canvas.value.getBoundingClientRect()
  const x=1000*(e.clientX-rect.left)/rect.width,y=760*(e.clientY-rect.top)/rect.height
  const atom=hits.findLast(a=>Math.hypot(x-a.x,y-a.y)<a.radius+3)
  if(atom)selected.value=atom.i
 }
 drag=null
}
function save(){
 const a=document.createElement('a')
 a.download='md-'+props.p.mode+'-'+props.frame.step+'.png';a.href=canvas.value.toDataURL();downloadResult(a)
}
defineExpose({save,canvas})
</script>
<template>
 <canvas ref="canvas" width="1000" height="760" :aria-label="grains?'粒子配置':cg?'ビーズの配置':'原子の配置'" @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="drag=null"/>
 <div class="row">
  <select aria-label="色分け" v-model="color">
   <option value="type">{{grains?'粒子種':cg?'ビーズ種':'原子種・役割'}}</option>
   <option v-if="cg" value="chain">鎖番号</option>
   <option v-if="!relaxed&&!grains" value="speed">{{cg?'速さ (σ/τ)':'速さ (m/s)'}}</option>
   <option value="disp">{{grains?'変位 (d)':cg?'変位 (σ)':'変位 (Å)'}}</option>
   <option v-if="!grains" value="atomEnergy">{{cg?'位置エネルギー (ε)':'位置エネルギー (eV)'}}</option>
  </select>
  <label v-if="!relaxed"><input type="checkbox" v-model="trail">軌跡</label>
  <button @click="zoom=Math.max(.5,zoom-.15)" aria-label="縮小">−</button>
  <button @click="zoom=Math.min(3,zoom+.15)" aria-label="拡大">＋</button>
  <button @click="reset">視点を戻す</button>
  <template v-if="p.dim===3"><button v-for="{indices,label} in axisViews" :key="label" type="button" @click="setAxis(indices)">{{label}}</button></template>
 </div>
 <div v-if="values" class="row">{{fmt(limits[0])}}<span class="scale"/>{{fmt(limits[1])}}</div>
 <div v-else-if="color!=='chain'" class="row">
  <template v-if="p.mode==='friction'">
   <span><i style="background:#f8c37d"/>{{spec[0]}} <span>上側（初期所属）</span></span>
   <span><i style="background:#57d7e9"/>{{spec[0]}} <span>下側（初期所属）</span></span>
  </template>
  <span v-else v-for="(s,i) in spec" :key="s"><i :style="{background:tint[i]}"/>{{s}}</span>
  <span v-if="meta.groups.includes(1)"><i style="background:#7d8fae"/>固定</span>
  <span v-if="meta.groups.includes(2)"><i style="background:#ff9a5d"/>駆動</span>
  <span v-if="meta.groups.includes(3)"><i style="background:#ffe579"/>入射</span>
 </div>
 <p v-if="grains">#{{selected+1}} {{spec[meta.types[selected]]}} · {{fmt(frame.disp[selected])}} d</p>
 <p v-else-if="cg"><span v-if="p.architecture==='composite'&&meta.types[selected]">#{{selected+1}}</span><span v-else>Chain {{1+Math.floor(selected/p.length)}} · #{{selected%p.length+1}}</span> {{spec[meta.types[selected]]}} · {{fmt(frame.speed[selected])}} σ/τ · {{fmt(frame.disp[selected])}} σ · {{fmt(frame.atomEnergy[selected])}} ε</p>
 <p v-else>#{{selected+1}} {{spec[meta.types[selected]]}} · <span v-if="!relaxed">{{fmt(frame.speed[selected])}} m/s · </span>{{fmt(frame.disp[selected])}} Å · {{fmt(frame.atomEnergy[selected])}} eV</p>
</template>
<style scoped>
canvas{display:block;width:100%;aspect-ratio:1000/760;border-radius:12px;touch-action:none;cursor:grab}
.row{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;margin:9px 0}
.row,p{font-size:13px;line-height:1.65}
select,button{cursor:pointer;border-radius:7px;background:var(--vp-c-bg);color:var(--vp-c-text-1);padding:6px 9px}
select{appearance:auto;max-width:100%}button{color:var(--accent);font-weight:600;min-width:34px}
label{display:flex;align-items:center;gap:6px}input{accent-color:var(--accent)}
i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}
.scale{height:8px;flex:1;background:linear-gradient(90deg,#5388ed,#44cde3,#56ec61,#fbe356,#ea5533);border-radius:6px}
</style>
