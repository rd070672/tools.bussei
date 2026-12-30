import {clamp} from './phase.mjs'
import {plan} from './settings.mjs'
const ramps=[
  [[240,129,67],[249,208,111],[112,217,200],[36,179,214],[71,123,233]],
  [[14,33,69],[32,78,128],[17,156,178],[113,216,181],[255,230,135]],
  [[30,36,94],[88,77,177],[215,79,105],[249,144,67],[255,239,145]]
]
export function palette(key) {
  const stops=ramps[key==='q'?0:['T','source','U','speed','F','delta'].includes(key)?2:1]
  return Array.from({length:256},(_,i)=>{
    const a=i*4/255,j=Math.min(3,Math.floor(a))
    return stops[j].map((v,k)=>Math.round(v+(a-j)*(stops[j+1][k]-v)))
  })
}
export function bounds(values,key) {
  if(['phi','front','q'].includes(key))return [0,1]
  let lo=Infinity,hi=-Infinity
  for(const x of values){lo=Math.min(x,lo);hi=Math.max(x,hi)}
  if(['delta','source','velocity','difference'].includes(key)){
    const range=Math.max(-lo,hi,1e-8)
    return [-range,range]
  }
  return lo===hi?[lo-.5,hi+.5]:[lo,hi]
}
const bin=(x,[a,b])=>Math.round(255*clamp((x-a)/(b-a)))
export function ruler(ctx,scale,units,y=735) {
  const size=Math.pow(10,Math.floor(Math.log10(138/scale)))
  const amount=[5,2,1].find(x=>x*size*scale<=138)*size
  const x=30,end=x+scale*amount
  ctx.lineWidth=4
  ctx.strokeStyle='#fff'
  ctx.fillStyle='#fff'
  ctx.font='500 21px system-ui'
  ctx.shadowColor='#081428';ctx.shadowBlur=6
  ctx.beginPath();ctx.moveTo(x,y-8);ctx.lineTo(x,y);ctx.lineTo(end,y);ctx.lineTo(end,y-8);ctx.stroke()
  ctx.fillText(Number(amount.toPrecision(4))+' '+units,x,y-16)
  ctx.shadowBlur=0
}
function dotSprites(colors) {
  const cache=new Map()
  return i=>{
    const key=Math.min(255,i-i%4)
    if(cache.has(key))return cache.get(key)
    const a=document.createElement('canvas')
    a.width=a.height=48
    const ctx=a.getContext('2d'), grad=ctx.createRadialGradient(17,14,1,23,23,24)
    const rgb=colors[key]
    grad.addColorStop(0,'rgb('+rgb.map(v=>.35*v+166).join(',')+')')
    grad.addColorStop(.39,'rgb('+rgb.join(',')+')')
    grad.addColorStop(1,'rgb('+rgb.map(v=>.4*v).join(',')+')')
    ctx.fillStyle=grad;ctx.beginPath();ctx.arc(24,24,23,0,Math.PI*2);ctx.fill()
    cache.set(key,a)
    return a
  }
}
export function drawAtoms(canvas,p,atoms,values,limits,colors,view,focus,geometry) {
  const {N,box,a}=geometry??plan(p),ctx=canvas.getContext('2d')
  const {yaw,pitch,zoom,slice,cut,radius}=view
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  // Project the long axis along the screen, retaining depth for occlusion.
  const project=(x,y,z)=>[z*cy-y*sy,x*cp-(z*sy+y*cy)*sp,x*sp+(z*sy+y*cy)*cp]
  const rotate=geometry?.upright?((x,y,z)=>project(-z,y,x)):project
  const corners=Array.from({length:8},(_,i)=>rotate(...box.map((b,k)=>i&(1<<k)?b/2:-b/2)))
  const scale=zoom*Math.min(465/Math.max(...corners.map(v=>Math.abs(v[0]))),332/Math.max(...corners.map(v=>Math.abs(v[1]))))
  const toScreen=([x,y,z])=>[500+x*scale,374+y*scale,z]
  const projected=corners.map(toScreen),points=[]
  const size=Math.max(1.5,scale*a*radius/100)
  ctx.fillStyle='#0b1830';ctx.fillRect(0,0,1000,760)
  ctx.strokeStyle='#7890b8';ctx.lineWidth=1.8
  for(let i=0;i<8;i++)for(const k of [1,2,4])if(!(i&k)){
    ctx.beginPath();ctx.moveTo(...projected[i].slice(0,2));ctx.lineTo(...projected[i+k].slice(0,2));ctx.stroke()
  }
  for(let i=0;i<N;i++){
    const xyz=box.map((l,k)=>{
      const x=atoms.r[3*i+k]
      return x-l*(Math.floor(x/l)+.5)
    })
    if(Math.abs(xyz[1]/box[1]+.5-cut/100)>.005*slice)continue
    const [x,y,z]=toScreen(rotate(...xyz))
    points.push({x,y,z,i,size})
  }
  if(geometry?.pairs){
    const byId=new Map(points.map(o=>[o.i,o]))
    ctx.strokeStyle='#a8bedb';ctx.lineWidth=Math.max(1,size*.21);ctx.beginPath()
    for(const pt of points)if(!(pt.i%2)){
      const q=byId.get(pt.i+1)
      if(q&&Math.hypot(q.x-pt.x,q.y-pt.y,q.z-pt.z)<scale*a*.76){
        ctx.moveTo(pt.x,pt.y);ctx.lineTo(q.x,q.y)
      }
    }
    ctx.stroke()
  }
  const sprite=dotSprites(colors)
  points.sort((u,v)=>u.z-v.z)
  for(const {x,y,i} of points)ctx.drawImage(sprite(bin(values[i],limits)),x-size,y-size,size*2,size*2)
  const selected=points.find(o=>o.i===focus)
  if(selected){
    ctx.beginPath();ctx.strokeStyle='white';ctx.lineWidth=3
    ctx.arc(selected.x,selected.y,size+4,0,Math.PI*2);ctx.stroke()
  }
  for(const [name,dx,dy,dz,color] of [['X',1,0,0,'#ffa59e'],['Y',0,1,0,'#7bdec7'],['Z',0,0,1,'#a1befd']]){
    const [u,v]=rotate(dx,dy,dz)
    ctx.strokeStyle=ctx.fillStyle=color;ctx.font='bold 19px system-ui';ctx.lineWidth=3
    ctx.beginPath();ctx.moveTo(905,666);ctx.lineTo(905+u*52,666+v*52);ctx.stroke()
    ctx.fillText(name,898+u*72,674+v*72)
  }
  ruler(ctx,scale,'Å')
  return points
}
export function drawField(canvas,p,phi,values,limits,colors,contour,probe,axis) {
  const ctx=canvas.getContext('2d'),{n}=p
  const tmp=document.createElement('canvas')
  tmp.width=tmp.height=n
  const c=tmp.getContext('2d'),image=c.createImageData(n,n)
  for(let i=0;i<values.length;i++) {
    const color=colors[bin(values[i],limits)]
    for(let k=0;k<3;k++)image.data[4*i+k]=color[k]
    image.data[4*i+3]=255
  }
  c.putImageData(image,0,0)
  ctx.fillStyle='#0b1830';ctx.fillRect(0,0,1000,760)
  ctx.save()
  ctx.translate(145,25)
  const h=710/n
  ctx.drawImage(tmp,0,0,710,710)
  const segment=(x,y,u,v)=>{ctx.moveTo(x,y);ctx.lineTo(u,v)}
  if(contour){
    ctx.beginPath()
    for(let i=0;i<phi.length;i++){
      const x=i%n*h,y=Math.floor(i/n)*h
      if(i%n!==n-1&&(phi[i]-.5)*(phi[i+1]-.5)<=0)segment(x+h,y,x+h,y+h)
      if(i<phi.length-n&&(phi[i]-.5)*(phi[i+n]-.5)<=0)segment(x,y+h,x+h,y+h)
    }
    ctx.lineWidth=1.6;ctx.strokeStyle='#ffffffde';ctx.stroke()
  }
  const x=(probe%n+.5)*h,y=(Math.floor(probe/n)+.5)*h
  ctx.shadowColor='#000';ctx.shadowBlur=4;ctx.setLineDash([9,8]);ctx.strokeStyle='#fff';ctx.lineWidth=2
  ctx.beginPath();axis?segment(x,0,x,710):segment(0,y,710,y);ctx.stroke()
  ctx.setLineDash([]);ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.stroke()
  ctx.restore()
  ctx.fillStyle='#c8daf7';ctx.font='20px system-ui'
  ctx.fillText('Y ↓',84,44);ctx.fillText('X →',875,44)
  ctx.fillText('0',112,44);ctx.fillText(p.length+'',870,734)
  ruler(ctx,710/p.length,'nm')
}
