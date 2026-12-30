import {integrator,interval} from '../multirate.mjs'
import {loadNEP} from '../../nep/nep.mjs'
import {forces} from '../../md/forces.mjs'
import {loadEam,eamTable} from '../../md/eam.mjs'
import {visitPairs} from '../../md/neighbors.mjs'
import {kb,conversion} from '../../md/presets.mjs'
import {randomSequence} from '../../coupled-local.mjs'
import {plan,issue} from './settings.mjs'
import {clamp} from './phase.mjs'

export function crystal(p) {
  const {box,N,a,base}=plan(p)
  const r=new Float64Array(3*N),v=r.slice(),hot=new Uint8Array(N)
  const rng=randomSequence(p.seed)
  let i=0
  for(let k=0;k<p.nz;k++)for(let j=0;j<p.ny;j++)for(let h=0;h<p.nx;h++){
    for(const [x,y,z] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]){
      r[3*i]=(h+x+.25)*a
      r[3*i+1]=(j+y+.25)*a
      r[3*i+2]=(k+z+.25)*a
      hot[i]=+(Math.abs(r[3*i+2]/box[2]-.5)<p.hotFraction/200)
      const std=Math.sqrt(kb*(hot[i]&&p.heatSteps?p.heatRatio*p.tm:base)*conversion/p.mass)
      for(let q=0;q<3;q++) v[3*i+q]=std*Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng())
      i++
    }
  }
  return {r,v,hot}
}
function thermostat(v,target,mass,mask) {
  const avg=[0,0,0]
  let n=0,K=0
  for(let j=0;j<v.length;j+=3)if(!mask||mask[j/3]){
    n++
    for(let k=0;k<3;k++)avg[k]+=v[j+k]
  }
  if(n<2||!(target>0))throw Error('temperature')
  for(let j=0;j<v.length;j+=3)if(!mask||mask[j/3]){
    for(let k=0;k<3;k++){
      v[j+k]-=avg[k]/n
      K+=v[j+k]**2
    }
  }
  const f=Math.sqrt(3*(n-1)*kb*target*conversion/(mass*K))
  for(let j=0;j<v.length;j++)if(!mask||mask[Math.floor(j/3)]) v[j]*=f
}

export async function dynamics(p,read,reference=false) {
  const {box,N}=plan(p), input={material:p.metal,dim:3,potential:p.eam?'customEam':'eam',eamInput:p.eam}
  let compute
  if(p.nep){
    const nep=read?await read('nep89'):await loadNEP()
    compute=(r,L)=>nep(r,L,p.metal)
  }else{
    await loadEam(input,read)
    const cutoff=eamTable(input,[p.metal]).cut
    const invalid=reference?(Math.min(...box)>2*cutoff?'':'box'):issue(p,cutoff)
    if(invalid)throw Error(invalid)
    compute=forces(input,new Uint8Array(N),true).compute
  }
  const start=crystal(p)
  const dt=p.dt,half=.5*dt*conversion/p.mass
  const solver=await integrator(p.metal,N,box,compute,p.nep?p.outer:1,read,half,dt)
  function block(previous,target,steps,mask,report) {
    const r=previous.r.slice(),v=previous.v.slice()
    let state=previous.force?previous:solver.exact(r)
    // Start a trial from the same checkpoint; the requested temperature
    // must affect positions even when the interval equals one thermostat cycle.
    thermostat(v,target,p.mass,mask)
    for(let s=0;s<steps;){
      const n=interval(p,s,steps)
      state=solver.step(r,v,state,n,mask)
      s+=n
      if(s%p.thermostat===0)thermostat(v,target,p.mass,mask)
      if(report&&(s===steps||s%10<n))report(s)
    }
    return {r,v,force:state.force,short:state.short,potential:state.potential,atomEnergy:state.atomEnergy,virial:state.virial}
  }
  return {start,block,counts:solver.counts}
}

export function order(p,r) {
  const {N,a,box}=plan(p),cn=new Uint16Array(N),q=new Float32Array(N)
  const f=4*Math.PI/a
  visitPairs(r,box,3,true,p.neighbor*a,(i,j,d,sx,sy,sz)=>{
    const score=(Math.cos(f*(r[3*i]-r[3*j]-sx))+Math.cos(f*(r[3*i+1]-r[3*j+1]-sy))
      +Math.cos(f*(r[3*i+2]-r[3*j+2]-sz)))/3
    cn[i]++
    cn[j]++
    q[i]+=score
    q[j]+=score
  })
  let Q=0
  for(let i=0;i<N;i++){
    q[i]=clamp((q[i]/Math.max(1,cn[i])-p.qLow)/(p.qHigh-p.qLow))
    Q+=q[i]
  }
  return {Q:Q/N,q,cn}
}

// Uniform sampling. Lz is in Å, time in ps. Two fronts in the periodic slab.
export function velocity(history,Lz,interval) {
  const m=history.length,center=(m-1)/2
  if(m<2)return {speed:0,raw:0,scatter:0}
  const factor=50*Lz/interval
  let xx=0,xy=0,y=0
  for(let i=0;i<m;i++){
    xx+=(i-center)**2
    xy+=(i-center)*history[i]
    y+=history[i]/m
  }
  const residual=history.reduce((s,q,i)=>s+(q-y-(i-center)*xy/xx)**2,0)
  return {speed:factor*xy/xx,raw:factor*(history[m-1]-history[m-2]),
    scatter:m<3?0:factor*Math.sqrt(residual/(xx*(m-2)))}
}
export function radial(p,r) {
  const {N,box}=plan(p),dr=p.rdfMax/p.rdfBins,b=new Float32Array(p.rdfBins)
  visitPairs(r,box,3,true,p.rdfMax,(i,j,d)=>{b[Math.floor(Math.sqrt(d)/dr)]+=2})
  const density=(N-1)/(box[0]*box[1]*box[2])
  for(let i=0;i<b.length;i++) b[i]/=N*density*4*Math.PI/3*dr**3*((i+1)**3-i**3)
  return b
}

export function observe(p,cell,reference,{Q,q,cn},include) {
  const {N,box}=plan(p), {r,v,force,atomEnergy}=cell
  const speed=new Float32Array(N),disp=speed.slice(),F=speed.slice()
  const profile=Array.from({length:5},()=>new Float32Array(p.bins))
  const [counts,layerQ,layerT,layerU,layerCN]=profile
  let kinetic=0,msd=0,neighbors=0
  for(let i=0;i<N;i++){
    const j=3*i,z=r[j+2]/box[2],k=Math.floor((z-Math.floor(z))*p.bins)
    const vv=v[j]**2+v[j+1]**2+v[j+2]**2,ke=.5*p.mass*vv/conversion
    const dd=(r[j]-reference[j])**2+(r[j+1]-reference[j+1])**2+(r[j+2]-reference[j+2])**2
    speed[i]=100*Math.sqrt(vv)
    disp[i]=Math.sqrt(dd)
    F[i]=Math.hypot(force[j],force[j+1],force[j+2])
    counts[k]++
    layerQ[k]+=q[i]
    layerT[k]+=2*ke/(3*kb)
    layerU[k]+=atomEnergy[i]
    layerCN[k]+=cn[i]
    msd+=dd
    neighbors+=cn[i]
    kinetic+=ke
  }
  for(const values of profile.slice(1)) for(let i=0;i<p.bins;i++) values[i]/=Math.max(1,counts[i])
  const stats={Q,cn:neighbors/N,msd:msd/N,mdT:2*kinetic/(3*(N-1)*kb),potential:cell.potential/N,
    kinetic:kinetic/N,total:(cell.potential+kinetic)/N,
    pressure:(2*kinetic+cell.virial)*160.2176634/(3*box[0]*box[1]*box[2])}
  if(!include)return {stats}
  const atoms={r:Float32Array.from(r),v:Float32Array.from(v),q,cn,U:Float32Array.from(atomEnergy),F,speed,disp}
  return {stats,atoms,profile,rdf:radial(p,r)}
}
