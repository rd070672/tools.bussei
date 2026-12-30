import {blend,at} from './electronic.mjs'
import {bounds,palette} from '../front/draw.mjs'
export function nearest(keys,c,parts){
 return keys.reduce((a,b)=>Math.abs(a/parts-c)<=Math.abs(b/parts-c)?a:b)
}
export function slice(p,bank,row,initial,channel,plane,offset,key,raw,resolution=164){
 const high=blend(bank,row.stats.rich,p),low=blend(bank,row.stats.poor,p)
 const positive=channel==='local'?blend(bank,key/p.parts,p):channel==='raw'?[{cell:raw,w:1}]:channel==='poor'?low:high
 const negative=channel==='contrast'?low:channel==='change'?blend(bank,initial.stats.rich,p):[]
 const a=new Float64Array(resolution**2),shift=offset/100
 // Equal physical scales on the two axes. The (1 -1 0) section contains
 // the [111] bond; the origin is its midpoint.
 for(let i=0;i<a.length;i++){
   const u=((i%resolution+.5)/resolution-.5)*1.6,v=((Math.floor(i/resolution)+.5)/resolution-.5)*1.6
   const x=plane?u:u/Math.SQRT2+shift,y=plane?v:u/Math.SQRT2-shift,z=plane?shift:v
   a[i]=at(positive,x,y,z)-at(negative,x,y,z)
 }
 return a
}
export function colors(data,key,lock){
 const signed=['contrast','change','delta','rate','mu','localMu','curve','boundary','vibration','mixing'].includes(key)
 let limits=bounds(data,key)
 if(key==='c')limits=[0,1]
 if(signed){
   const peak=lock||Math.max(...limits.map(Math.abs),1e-9)
   limits=[-peak,peak]
 }
 const ramp=signed?Array.from({length:256},(_,i)=>{
   const f=Math.abs(2*i/255-1)**.66
   return (i<128?[64,187,255]:[255,162,61]).map((a,k)=>Math.round([12,24,51][k]*(1-f)+a*f))
 }):palette(['c','flux','gradient'].includes(key)?'phi':'T')
 const gradient='linear-gradient(90deg,'+[0,32,64,96,128,160,192,224,255].map(i=>'rgb('+ramp[i].join(',')+')').join(',')+')'
 return {limits,ramp,gradient}
}
export function draw(canvas,values,color,probe,vertical,caption,unit){
 const c=canvas.getContext('2d'),n=Math.sqrt(values.length),{limits:[lo,hi],ramp}=color
 const img=document.createElement('canvas')
 img.width=img.height=n
 const ctx=img.getContext('2d'),d=ctx.createImageData(n,n)
 for(let i=0;i<values.length;i++){
   const rgb=ramp[Math.min(255,Math.max(0,Math.round(255*(values[i]-lo)/(hi-lo))))]
   for(let k=0;k<3;k++)d.data[4*i+k]=rgb[k]
   d.data[4*i+3]=255
 }
 ctx.putImageData(d,0,0)
 c.fillStyle='#0b1830';c.fillRect(0,0,820,820)
 c.drawImage(img,30,30,760,760)
 const x=30+760*(probe%n+.5)/n,y=30+760*(Math.floor(probe/n)+.5)/n
 c.save();c.strokeStyle='white';c.lineWidth=2;c.shadowColor='#09111f';c.shadowBlur=5
 c.setLineDash([8,7]);c.beginPath()
 if(vertical){c.moveTo(x,30);c.lineTo(x,790)}else{c.moveTo(30,y);c.lineTo(790,y)}
 c.stroke();c.setLineDash([]);c.beginPath();c.arc(x,y,7,0,2*Math.PI);c.stroke()
 c.restore()
 c.fillStyle='#d6e7ff';c.font='19px system-ui'
 c.fillText(caption,30,22);c.fillText(unit,30,813)
}
