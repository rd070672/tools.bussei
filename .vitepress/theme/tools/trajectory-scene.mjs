import {diff} from './trajectory.mjs'
import {teColors,structures} from './trajectory-gst.mjs'
import {rotate,norm,sub} from './polytope.mjs'
const axes=[0,1,2]
export const palette=['#55c4ff','#ffa858','#bc98ff','#47dcb3','#fe809f','#dde175']
export const colors={Ge:'#5bcaff',Sb:'#ffab55',Te:'#b792ff',FCC:'#3ed8ac',BCC:'#70a6ff',HCP:'#ff8969',ICO:'#f1c24b',SC:'#6ee6eb',Other:'#94a5bf',Excluded:'#495a74'}
export const ramp=x=>'hsl('+Math.round(224-218*x)+' 82% 65%)'
export function geometry(atoms,L,dim){
 const xyz=atoms.map(({r})=>L?r.map((x,k)=>x-Math.floor(x/L[k])*L[k]):r)
 const lo=axes.map(k=>L?0:Math.min(...xyz.map(r=>r[k])))
 const hi=axes.map(k=>k>=dim?0:L?L[k]:Math.max(...xyz.map(r=>r[k])))
 const mid=hi.map((x,k)=>(x+lo[k])/2)
 return {xyz,lo,hi,mid,span:norm(sub(hi,lo))||1}
}
export function draw(canvas,{f,cloud,adj,atoms,visible,paint,trail,caption,box,dim,te,faces=[],ring,empty=[],neighbors}){
 const teSize=te?.size
 const ctx=canvas.getContext('2d'),{xyz,lo,hi,mid,span}=cloud
 const W=720,H=476,s=f.zoom*432/span
 ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
 const bg=ctx.createRadialGradient(350,210,5,350,210,440)
 bg.addColorStop(0,'#213553');bg.addColorStop(1,'#0b1528')
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H)
 const project=p=>rotate(sub(p,mid),f.az,f.el).map((v,i)=>v*s+[W/2,H/2,0][i])
 function line(a,b,color,width=1){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
 }
 const corners=Array.from({length:2**dim},(_,j)=>project(lo.map((v,i)=>j&(1<<i)?hi[i]:v)))
 if(box&&f.cell)corners.forEach((p,i)=>{for(let k=1;k<corners.length;k*=2)if(!(i&k))line(p,corners[i+k],'#90a8d890',1.25)})
 const points=xyz.map(project)
 const radius=f.radius*Math.min(22,dim===2?140/Math.sqrt(atoms.length):75/Math.cbrt(atoms.length))
 const list=visible.map(i=>({i,p:points[i],r:radius*(teSize && !teSize[i] ? .76 : 1)})).sort((a,b)=>a.p[2]-b.p[2])
 if(f.bonds){
  const shown=new Set(visible)
  for(const i of visible)for(const j of adj[i])if(i>j&&shown.has(j)&&norm(sub(xyz[i],xyz[j]))<=f.cut)
   line(points[i],points[j],'#c2daff77',1.6)
 }
 for(const {i,p:[x,y,z],r} of list){
  const dimmed=(f.near&&i!==f.index&&!(neighbors||adj[f.index]).has(i))||(ring&&!ring.counts[i])
  ctx.globalAlpha=dimmed?.09:Math.max(.5,Math.min(1,.89+z/870))
  if(teSize&&!teSize[i])ctx.globalAlpha*=f.gray
  if(f.color==='CNA'&&(paint[i]===colors.Other||paint[i]===colors.Excluded))ctx.globalAlpha*=f.cnaOpacity??1
  const g=ctx.createRadialGradient(x-r*.32,y-r*.36,0,x,y,r)
  g.addColorStop(0,'#ffffff');g.addColorStop(.32,paint[i]);g.addColorStop(.7,paint[i]);g.addColorStop(1,'#182338')
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
 }
 ctx.globalAlpha=1
 const shown=new Set(visible)
 if(shown.has(f.index)&&faces.length){
  const polygons=faces.map(face=>face.map(v=>project(v.map((x,k)=>x+xyz[f.index][k]))))
  const depth=face=>face.reduce((s,p)=>s+p[2],0)/face.length
  for(const face of polygons.sort((a,b)=>depth(a)-depth(b))){
   ctx.beginPath()
   for(const [x,y] of face)ctx.lineTo(x,y)
   ctx.closePath();ctx.fillStyle='#45dbc635';ctx.fill()
   ctx.strokeStyle='#9fffeecc';ctx.lineWidth=1.4;ctx.stroke()
  }
 }
 if(ring){
  const drawn=new Set()
  for(const path of ring.paths)for(let k=0;k<path.length;k++){
   const a=path[k],b=path[(k+1)%path.length],id=Math.min(a,b)*atoms.length+Math.max(a,b)
   if(!shown.has(a)||!shown.has(b)||drawn.has(id))continue
   drawn.add(id)
   const d=diff(xyz[b],xyz[a],box)
   line(points[a],project(xyz[a].map((x,k)=>x+d[k])),'#ffe284',2)
   if(norm(sub(xyz[b],xyz[a]))>f.cut)line(points[b],project(sub(xyz[b],d)),'#ffe284',2)
  }
 }
 for(const site of empty){
  const [x,y]=project(site)
  for(const sign of [-1,1])line([x-7,y-sign*7],[x+7,y+sign*7],'#ff576a',3)
 }
 for(let k=1;k<trail.length;k++)if(trail[k-1]&&trail[k])line(project(trail[k-1]),project(trail[k]),'#ffdf72',2.6)
 if(visible.includes(f.index)){
  const [x,y]=points[f.index]
  ctx.beginPath();ctx.arc(x,y,radius+3,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke()
 }
 ctx.font='500 15px system-ui';ctx.fillStyle='#e2ebff';ctx.fillText(caption,18,28)
 if(te){
  ctx.fillStyle='#e2ebff';ctx.fillText('Te',W-385,28)
  let x=W-350
  for(const k of structures){
   ctx.fillStyle=teColors[k];ctx.beginPath();ctx.arc(x,22,5,0,2*Math.PI);ctx.fill()
   ctx.fillStyle='#e2ebff';ctx.fillText(k+' '+te.counts[k],x+10,28)
   x+=82
  }
 }
 const len=10**Math.floor(Math.log10(110/s)),bar=[5,2,1].find(a=>a*len*s<=110)*len
 line([W-20-bar*s,H-22],[W-20,H-22],'#dde8ff',2)
 ctx.textAlign='right';ctx.fillText(+bar.toPrecision(3)+' Å',W-20,H-32);ctx.textAlign='left'
 for(const i of axes.slice(0,dim)){
  const v=rotate(axes.map(k=>k===i?1:0),f.az,f.el),color=['#ff9999','#6adeae','#87bcff'][i]
  line([58,412],[58+v[0]*33,412+v[1]*33],color,2)
  ctx.fillStyle=color;ctx.fillText('XYZ'[i],53+v[0]*45,417+v[1]*45)
 }
 return list.reverse()
}
