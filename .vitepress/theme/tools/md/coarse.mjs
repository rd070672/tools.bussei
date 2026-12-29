import {visitPairs} from './neighbors.mjs'

// Kremer–Grest beads, reduced units m = σ = ε = kB = 1.
// All bonds join consecutive unwrapped positions within the same chain.
export const kg={K:30,R0:1.5,cut:2**(1/6)}
export const chainBeads=p=>p.length*(p.chains-(p.architecture==='composite'?p.filler:0))
export const architectures={homo:'ホモポリマー',blend:'A/B ブレンド',block:'AB ジブロック共重合体'}
export const lengths=[4,6,8,12,16,24,32,48,64],chainCounts=[12,16,24,32,36,48,64]
export const beadLimits={
 filler:['フィラー置換列数',1,8,1],affinity:['界面の引力 / ε',0,3,.1],
 density:['ビーズ数密度 ρ*',.2,1,.01],bend:['曲げ剛性 κ / ε',0,12,.1],ab:['非結合 A–B 反発力の倍率',1,8,.1],
 initial:['初期温度 T*',0,3,.01],target:['目標温度 T*',.1,3,.01],tau:['熱浴の緩和時間 / τ',.1,20,.1],
 steps:['ステップ数',1,50000,1],dt:['時間刻み Δt / τ',.0001,.005,.0001],seed:['乱数シード',0,4294967295,1]
}
export const beadNames={
 shape:'相対形状異方性 κ²',characteristic:'特性比 Cₙ',
 adsorption:'フィラー近傍の鎖ビーズ (%)',
 rg:'慣性半径 Rg / σ',end:'末端間距離 Re / σ',bond:'平均結合長 / σ',maxBond:'最大結合長 / σ',
 unlike:'異種鎖間接触数 / ビーズ',msd:'MSD / σ²',temperature:'温度 T*',target:'目標温度 T*',
 pressure:'圧力 P*',volume:'V / σ³',total:'E / (Nε)',kinetic:'K / (Nε)',potential:'U / (Nε)'
}
// In a melt the stiff chains stay locked in the folded start. The single-
// component example is semidilute, so stiffness shows up in chain size.
export const beadDensity=architecture=>architecture==='homo'?.3:.85
export function beadDefaults(architecture='homo'){
 return {mode:'cg',material:'KG',potential:'kg',dim:3,architecture,length:16,chains:24,
  density:beadDensity(architecture),bend:0,ab:3,ensemble:'NVT',initial:1,target:1,tau:1,dt:.004,steps:architecture==='homo'?20000:10000,seed:42}
}
export function beadFields(p){
 return ['density','bend',...(p.architecture==='composite'?['filler','affinity']:p.architecture==='homo'?[]:['ab']),'initial',
  ...(p.ensemble==='NVT'?['target','tau']:[]),'steps','dt','seed']
}
export function validateBeads(p){
 if(p.mode!=='cg'||p.dim!==3||p.potential!=='kg'||p.material!=='KG'||p.viewerCell||
    !['NVE','NVT'].includes(p.ensemble)||!(Object.hasOwn(architectures,p.architecture)||p.architecture==='composite')||
    !lengths.includes(p.length)||!chainCounts.includes(p.chains))throw Error('高分子鎖の設定を確認してください。')
 for(const key of beadFields(p)){
  const [label,lo,hi,step]=beadLimits[key],v=p[key]
  if(!Number.isFinite(v)||v<lo||v>hi||step===1&&!Number.isInteger(v))throw Error(label+' ('+lo+' – '+hi+')')
 }
}
export function beadSystem(p,random){
 validateBeads(p)
 const {length,chains,density,architecture}=p,n=length*chains,d=.96
 // Fold each chain into a serpentine strip. Leave the extra volume between
 // strips so changing density never stretches a FENE bond at startup.
 let best
 for(let x=4;x<=length;x++)if(length%x===0){
  const rows=length/x,width=d*(rows-1)
  const gap=(Math.sqrt(width**2+4*rows/(density*d))-width)/2
  for(let ny=1;ny<=chains;ny++)if(chains%ny===0){
   const L=[x*d,(width+gap)*ny,gap*chains/ny]
   if(Math.min(...L)<=2*kg.R0)continue
   const score=Math.max(...L)/Math.min(...L)
   if(!best||score<best.score)best={score,L,x,ny,width,gap}
  }
 }
 if(!best)throw Error('鎖の本数を増やしてください。')
 const {L,x,ny,width,gap}=best
 const r=new Float64Array(3*n),types=new Uint8Array(n)
 const order=Array.from({length:chains},(_,i)=>i)
 for(let i=chains-1;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[order[i],order[j]]=[order[j],order[i]]
 }
 for(let chain=0;chain<chains;chain++)for(let b=0;b<length;b++){
  const i=chain*length+b,row=Math.floor(b/x)
  r[3*i]=d*((row%2?x-1-b%x:b%x)+.5)
  const slot=architecture==='composite'?order[chain]:chain
  r[3*i+1]=(slot%ny)*(width+gap)+gap/2+d*row
  r[3*i+2]=gap*(Math.floor(slot/ny)+.5)
  types[i]=Number(architecture==='composite'?i>=chainBeads(p):architecture==='block'?b>=length/2:architecture==='blend'&&order[chain]>=chains/2)
 }
 return {n,L,r,types,masses:new Float64Array(n).fill(1),groups:new Uint8Array(n),spacing:1,periodic:true}
}

// WCA for all pairs is evaluated by the common Verlet list, including 1–2
// pairs once. Here we add only the spring and the optional bending energy.
export function bonded(p,r,energies,add){
 const {K,R0}=kg,{length,bend}=p
 let x=0,y=0,z=0,sq=0
 const n=Math.min(energies.length,chainBeads(p))
 for(let i=1;i<n;i++){
  if(i%length===0)continue
  const a=r[3*i]-r[3*i-3],b=r[3*i+1]-r[3*i-2],c=r[3*i+2]-r[3*i-1]
  const d2=a*a+b*b+c*c,q=d2/(R0*R0)
  if(!(q>0&&q<1))throw Error('FENE 結合が許容範囲を外れました。時間刻みを小さくしてください。')
  const u=-.25*K*R0*R0*Math.log1p(-q),g=-K/(1-q)
  energies[i]+=u;energies[i-1]+=u
  add(i,i-1,a,b,c,g*a,g*b,g*c)
  if(bend&&i%length>1){
   const inv=1/Math.sqrt(d2*sq),cos=(a*x+b*y+c*z)*inv
   energies[i-1]+=bend*(1-cos)
   const h=bend*inv,v=-bend*cos/d2,w=-bend*cos/sq
   add(i,i-1,a,b,c,h*x+v*a,h*y+v*b,h*z+v*c)
   add(i-1,i-2,x,y,z,h*a+w*x,h*b+w*y,h*c+w*z)
  }
  x=a;y=b;z=c;sq=d2
 }
}
export function beadStats(p,r,L,types){
 const {length}=p,n=chainBeads(p),chains=n/length
 let rg=0,end=0,sum=0,maxBond=0,shape=0,bondSq=0
 for(let start=0;start<n;start+=length){
  const center=[0,0,0]
  for(let k=0;k<3;k++){
   const first=3*start+k
   let mean=0
   for(let j=0;j<length;j++)mean+=r[first+3*j]/length
   center[k]=mean
   end+=(r[first+3*(length-1)]-r[first])**2
  }
  let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0
  for(let j=3*start;j<3*(start+length);j+=3){
   const x=r[j]-center[0],y=r[j+1]-center[1],z=r[j+2]-center[2]
   xx+=x*x;yy+=y*y;zz+=z*z;xy+=x*y;xz+=x*z;yz+=y*z
  }
  const trace=xx+yy+zz
  rg+=trace
  if(trace>0)shape+=1-3*(xx*yy+yy*zz+xx*zz-xy*xy-yz*yz-xz*xz)/trace**2
  for(let j=3*(start+1);j<3*(start+length);j+=3){
   const b=Math.hypot(r[j]-r[j-3],r[j+1]-r[j-2],r[j+2]-r[j-1])
   sum+=b;bondSq+=b*b;maxBond=Math.max(maxBond,b)
  }
 }
 const stats={rg:Math.sqrt(rg/n),end:Math.sqrt(end/chains),bond:sum/(n-chains),maxBond,shape:shape/chains,characteristic:bondSq?end/bondSq:0}
 if(p.architecture==='composite'){
  const contact=new Set()
  visitPairs(r,L,3,true,1.35,(i,j)=>{if(types[i]!==types[j])contact.add(types[i]?j:i)})
  stats.adsorption=100*contact.size/n
 }else if(p.architecture!=='homo'){
  let unlike=0
  visitPairs(r,L,3,true,1.5,(i,j)=>{
   if(Math.floor(i/length)===Math.floor(j/length))return
   if(types[i]!==types[j])unlike++
  })
  stats.unlike=2*unlike/types.length
 }
 return stats
}
