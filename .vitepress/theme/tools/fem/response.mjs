import {validate} from './model.mjs'
import {shapeInputs} from './specimens.mjs'
import {mesh} from './mesh.mjs'
import {mechanics} from './mechanics.mjs'

// Under proportional tensile loading the dimensionless J2 solution depends on
// E*strain/Y, H/E, nu and geometry. Interpolate along a single loading path.
export function responseKey(p){
 const shape=p.shape==='custom'?p.contours:shapeInputs[p.shape??'neck'].map(k=>p[k])
 return JSON.stringify([p.mode,p.n,p.length,p.height,p.shape,shape,p.nu,
  p.mode==='plastic'?p.hardening/p.young:null])
}
function strainScale(p,q){
 return p.mode==='plastic'?(p.yieldStress/q.yieldStress)*(q.young/p.young):p.strain/q.strain
}
export function covers(model,p){
 return !!model&&model.key===responseKey(p)&&p.strain<=model.base.strain*strainScale(p,model.base)*(1+1e-12)
}

export function buildResponse(p,progress=()=>{}){
 validate(p)
 const plastic=p.mode==='plastic'
 if(!plastic&&p.mode!=='elastic')throw Error('引張解析を選択してください。')
 const g=mesh(p)
 const elastic=mechanics({...p,mode:'elastic',steps:1},g,()=>{})
 const onset=plastic?p.strain*p.yieldStress/elastic[1].metrics.peak:Infinity
 let frames=elastic
 if(plastic&&onset<p.strain*(1-1e-12)){
  // The elastic part is affine. Place an exact breakpoint at first yield.
  const schedule=[0,onset]
  for(let i=1;i<=40;i++)schedule.push(onset+(p.strain-onset)*i/40)
  frames=mechanics({...p,steps:schedule.length-1},g,progress,schedule)
 }else if(plastic){
  for(const f of frames){
   f.values.plastic=new Float64Array(g.cells.length)
   f.metrics.maxPlastic=0
  }
 }
 return {key:responseKey(p),base:{...p},frames,onset}
}

export function predictResponse(p,model){
 validate(p)
 if(!covers(model,p))throw Error('形状・材料・負荷範囲に合わせて再構築してください。')
 const {base,frames}=model
 const scale=strainScale(p,base),stress=scale*p.young/base.young
 let hi=1
 return Array.from({length:p.steps+1},(_,step)=>{
  const strain=p.strain*step/p.steps,t=strain/scale
  while(hi<frames.length-1&&frames[hi].metrics.strain<t)hi++
  const a=frames[hi-1],b=frames[hi]
  const f=Math.min(1,Math.max(0,(t-a.metrics.strain)/(b.metrics.strain-a.metrics.strain)))
  const values={}
  for(const key of Object.keys(a.values)){
   if(key==='mises')continue
   const u=a.values[key],v=b.values[key],out=values[key]=new Float64Array(u.length)
   const factor=key==='ux'||key==='uy'||key==='plastic'?scale:stress
   for(let i=0;i<out.length;i++)out[i]=((1-f)*u[i]+f*v[i])*factor
  }
  const {sx,sy,tau}=values
  const mises=values.mises=new Float64Array(sx.length)
  let peak=0,maxPlastic=0
  for(let i=0;i<sx.length;i++){
   const x=sx[i],y=sy[i],s=tau[i]
   mises[i]=Math.sqrt(x*x-x*y+y*y+3*s*s)
   peak=Math.max(peak,mises[i])
   if(values.plastic)maxPlastic=Math.max(maxPlastic,values.plastic[i])
  }
  const nominal=((1-f)*a.metrics.nominal+f*b.metrics.nominal)*stress
  const metrics={strain,nominal,load:nominal*p.height*p.thickness,peak}
  if(values.plastic)metrics.maxPlastic=maxPlastic
  return {values,metrics}
 })
}

export function historyErrors(frames,reference){
 let curve=0,plastic=0
 frames.forEach(({metrics:m,values:v},step)=>{
  const f=reference[step]
  curve=Math.max(curve,Math.abs(f.metrics.nominal-m.nominal))
  for(let i=0;i<v.plastic.length;i++)plastic=Math.max(plastic,Math.abs(v.plastic[i]-f.values.plastic[i]))
 })
 return {curve,plastic}
}
