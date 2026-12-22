import {dimensions,gridCount,transform} from './crystal.mjs'
import {geometry} from './geometry.mjs'
import {surface} from './surface.mjs'

const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const norm=a=>Math.hypot(...a)
const wrap=t=>t-Math.floor(t)

// The view and Structure use the same translated origin. CSV retains the FFT origin.
export function densityField(r,primitive,magnetic){
 const shape=geometry(r.p,primitive)
 const {origin,map}=shape
 const dims=dimensions(r.n),m=gridCount(r.n),rho=r.density
 const axes=shape.axes.map(a=>a.map(x=>x*r.p.a))
 const toGrid=f=>transform(map,f).map((x,i)=>wrap(x+origin[i]))
 const value=i=>rho[i]+(magnetic?-1:1)*(rho[i+m]??0)
 function at(f){
  const [x,y,z]=toGrid(f).map((t,i)=>t*dims[i])
  const u=Math.floor(x),v=Math.floor(y),w=Math.floor(z)
  let sum=0
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
   const index=(((u+i)%dims[0])*dims[1]+(v+j)%dims[1])*dims[2]+(w+k)%dims[2]
   sum+=value(index)*(i?x-u:1-(x-u))*(j?y-v:1-(y-v))*(k?z-w:1-(z-w))
  }
  return sum
 }
 return {shape,axes,at,toGrid,magnetic}
}

export function section(field,axis,position){
 const [i,j]=[0,1,2].filter(d=>d!==axis)
 const [a,b,c]=[i,j,axis].map(k=>field.axes[k])
 const width=norm(a),skew=dot(a,b)/width,height=Math.sqrt(Math.max(0,dot(b,b)-skew**2))
 const x=dot(a,c)/width,y=(dot(b,c)-x*skew)/height
 const spacing=Math.sqrt(Math.max(0,dot(c,c)-x*x-y*y))
 const point=(u,v)=>{
  const f=[u,v];f.splice(axis,0,position)
  return f
 }
 const layers=[]
 for(const site of field.shape.sites){
  const t=site.frac[axis]%1
  if(!layers.some(l=>l.symbol===site.symbol&&Math.abs(l.t-t)<1e-7))layers.push({t,symbol:site.symbol})
 }
 return {width,height,skew,point,i,j,spacing,layers:layers.sort((a,b)=>a.t-b.t)}
}

// A bounded periodic sampling mesh for display only, in the physical cell metric.
export function densityGrid(field,n=33){
 const energies=[],points=[]
 let min=Infinity,max=-Infinity
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){
  const f=[i,j,k].map(t=>t/(n-1))
  const v=field.at(f)
  min=Math.min(min,v);max=Math.max(max,v)
  points.push(transform(field.shape.axes,f));energies.push([v])
 }
 return {n,energies,points,bands:[{b:0,min,max}],peak:Math.max(Math.abs(min),Math.abs(max))}
}
export function isoFaces(grid,level,magnetic){
 const faces=surface(grid,level)
 if(magnetic)for(const face of surface(grid,-level))faces.push({...face,negative:true})
 return faces
}
