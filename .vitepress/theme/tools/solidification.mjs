import {switches,checkTerms} from './phase-energy.mjs'

import {checkExtras,extraDefaults,extensions,extraKeys} from './phase-extensions.mjs'

// Linearized alloy phase diagram. Concentration uses the % scale of Table I,
// Mukherjee et al., arXiv:2303.09671. Transport and kinetics are scaled for teaching.
export const alloys={
 NiCu:{name:'Ni–Cu',solute:'Cu',tm:1728,slope:-2,k:.5,c0:5,D:3,under:8.6,heat:20},
 SiAs:{name:'Si–As',solute:'As',tm:1685,slope:-4,k:.3,c0:9,D:15,under:29,heat:65}
}
export function parameters(key='NiCu'){
 const {tm,slope,k,c0,D,under,heat}=alloys[key]
 return {mode:'solid',...extraDefaults('solid'),...switches({mode:'solid'}),barrier:1,phaseK:.43,soluteK:.025,driving:.56,sensitivity:20,key,tm,slope,k,c0,D,under,heat,n:128,steps:1800,angle:20,anis:.16,diff:2.2,noise:.2,seed:42}
}
export const solidControls={
 barrier:['障壁係数 W',.1,2,.05],phaseK:['相の勾配係数 κφ',.1,1,.01],
 driving:['駆動力の係数',.05,.7,.01],sensitivity:['過冷度の感度',1,40,1],
 k:['平衡分配係数 k',.25,.95,.01],soluteK:['濃度の勾配係数 κc',.001,.05,.001]
}
export function solidInputs(p){
 const extras=extraKeys(p)
 return Object.keys(p).filter(k=>!(k in extensions.solid.fields)||extras.includes(k)).filter(k=>({
  barrier:p.useBarrier,phaseK:p.useGradient,driving:p.useDrive,sensitivity:p.useDrive,
  noise:p.useDrive,seed:p.useDrive,k:p.useMix,soluteK:p.useSoluteGradient,
  D:p.useMix||p.useSoluteGradient,angle:p.anis!==0
 })[k]!==false)
}
export function settings(p){
 checkTerms(p)
 checkExtras(p)
 const active=solidInputs(p)
 if(!Object.hasOwn(alloys,p.key))throw Error('合金を選んでください。')
 for(const [name,field,min,max] of [
  ['格子数','n',48,192],['ステップ数','steps',1,6000],['初期濃度','c0',1,12],
  ['融点','tm',1000,2200],['液相線の傾き','slope',-8,-.5],
  ...Object.entries(solidControls).map(([key,[label,min,max]])=>[label,key,min,max]),
  ['液相拡散係数','D',1,15],['過冷度','under',.1,80],['潜熱による温度上昇','heat',0,80],
  ['熱拡散係数','diff',.2,3],['異方性','anis',0,.85],['方位角','angle',-90,90],
  ['揺らぎ','noise',0,.25],['シード値','seed',0,4294967295]
 ]){
  if(!active.includes(field))continue
  if(!Number.isFinite(p[field])||p[field]<min||p[field]>max)throw Error(name+' は '+min+' ～ '+max+' の範囲で入力してください。')
 }
 if(![p.n,p.steps,p.useDrive?p.seed:0].every(Number.isInteger))throw Error('格子数・ステップ数・シード値には整数を指定してください。')
 const liquidus=p.tm+p.slope*p.c0
 return {liquidus,T0:liquidus-p.under,dt:.065,D:p.useMix||p.useSoluteGradient?p.D/10:0}
}
const h=x=>x*x*(3-2*x)
export function simulation(p){
 const {n,anis,c0,slope,heat,diff,noise}=p
 const angle=anis?p.angle:0,k=p.useMix?p.k:1,W=p.useBarrier?p.barrier:0
 const kp=p.useGradient?p.phaseK:0,kc=p.useSoluteGradient?p.soluteK:0
 const {liquidus,T0,dt,D}=settings(p)
 const nn=n*n,arr=()=>new Float64Array(nn)
 const phi=arr(),c=arr(),T=arr(),mu=arr(),mob=arr(),dp=arr(),dc=arr(),dT=arr()
 const left=new Int32Array(nn),right=left.slice(),up=left.slice(),down=left.slice()
 const ca=Math.cos(angle*Math.PI/45),sa=Math.sin(angle*Math.PI/45)
 let step=0,seed=p.seed,removed=0
 for(let i=0;i<nn;i++){
  const x=i%n,y=(i/n)|0
  left[i]=x?i-1:i;right[i]=x<n-1?i+1:i
  up[i]=y?i-n:i;down[i]=y<n-1?i+n:i
  const r=Math.hypot(x-(n-1)/2,y-(n-1)/2)
  phi[i]=.5*(1-Math.tanh((r-5)/1.05))
  c[i]=c0;T[i]=T0
 }
 function tick(){
  // Reflect at outer faces, using a nine-point isotropic stencil for phi.
  for(let i=0;i<nn;i++){
   const a=left[i],b=right[i],u=up[i],v=down[i],f=phi[i]
   const liquid=1-h(f),capacity=k+(1-k)*liquid
   const sol=p.useMix?c[i]/capacity:0
   mu[i]=sol-kc*(c[a]+c[b]+c[u]+c[v]-4*c[i])
   mob[i]=D*capacity*(.01+.99*liquid)
   const lap=(4*(phi[a]+phi[b]+phi[u]+phi[v])+phi[up[a]]+phi[down[a]]+phi[up[b]]+phi[down[b]]-20*f)/6
   const x=phi[b]-phi[a],y=phi[u]-phi[v],xx=x*x,yy=y*y
   const cos4=((xx*xx+yy*yy-6*xx*yy)*ca+4*x*y*(xx-yy)*sa)/((xx+yy)**2+1e-18)
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const force=(liquidus-T[i]+slope*(c[i]-c0))/(-slope*c0)
   const drive=p.useDrive?p.driving*Math.atan(p.sensitivity*force)+noise*(seed/2147483648-1):0
   const rate=(1+anis*cos4)*(kp*lap+2*f*(1-f)*(W*(2*f-1)+drive))
   dp[i]=dt*rate
   dT[i]=dt*diff*(T[a]+T[b]+T[u]+T[v]-4*T[i])
   if(p.advanced&&i>=nn-n){
    const cooling=dt*p.contact*(T[i]-T0+p.bathDrop)
    dT[i]-=cooling
    removed+=cooling
   }
  }
  // Cahn–Hilliard flux shared by each adjacent pair; never clip concentration.
  dc.fill(0)
  for(let i=0;i<nn;i++){
   const j=right[i],l=down[i]
   const fx=.5*dt*(mob[i]+mob[j])*(mu[j]-mu[i])
   const fy=.5*dt*(mob[i]+mob[l])*(mu[l]-mu[i])
   dc[i]+=fx+fy;dc[j]-=fx;dc[l]-=fy
  }
  for(let i=0;i<nn;i++){
   const next=phi[i]+dp[i]
   c[i]+=dc[i]
   T[i]+=dT[i]+heat*(h(next)-h(phi[i]))
   if(!(next>=-1e-7&&next<=1.0000001&&c[i]>=0&&c[i]<=100&&Number.isFinite(T[i])))throw Error('計算範囲を超えました。過冷度や濃度を小さくしてください。')
   phi[i]=next
  }
  step++
 }
 function frame(){
  let mean=0,solid=0,temp=0
  for(let i=0;i<nn;i++){mean+=c[i];solid+=h(phi[i]);temp+=T[i]}
  return {step,time:step*dt,...(p.advanced?{removed:removed/nn}:{}),mean:mean/nn,solid:solid/nn,temp:temp/nn,fields:[phi,c,T].map(a=>Float32Array.from(a))}
 }
 return {tick,frame}
}
