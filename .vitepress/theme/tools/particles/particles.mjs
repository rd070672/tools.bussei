import {contact} from './contacts.mjs'
import {coalescence,conductivity} from './transport.mjs'
import {rotors,rotate,dipole} from './dipoles.mjs'
import {stream,simulation} from '../md/engine.mjs'
import {beadDefaults,beadNames} from '../md/coarse.mjs'
import {visitPairs} from '../md/neighbors.mjs'

export const models={
 cg:['高分子鎖','CGMD','鎖の曲げ剛性や配列を変え、広がりと混合を調べます。'],
 colloid:['無機コロイド','BD · DLVO','電気二重層の反発と粒子間の引力が凝集に与える影響を調べます。'],
 magnet:['磁性粒子','BD · Rotating dipoles','z 方向の磁場を加え、粒子が鎖状に集まる過程を観察します。'],
 powder:['粉末充填・圧粉','Hertz–Mindlin','周期セルを等方的に圧縮し、接触数と接触圧力の変化を追います。'],
 sinter:['粉末焼結','Pokluda–Frenkel','接触した粉末のネックが成長し、粒子中心間の距離が縮む過程を調べます。'],
 composite:['高分子・無機複合材','CGMD','一部の鎖を独立した等径のフィラー粒子に置換し、界面の引力を変えます。'],
 electrode:['電極の導電経路','DEM · Kirchhoff','圧粉下の周期抵抗網で電位を解き、x 方向の実効導電率を求めます。']
}
export const polymer=m=>m==='cg'||m==='composite'
export const brownian=m=>m==='magnet'||m==='colloid'
export const unit=m=>polymer(m)?'τ':brownian(m)?'τᴮ':m==='sinter'?'s':'τᴰ'
export const names={sigmaX:'実効導電率 σx (S/m)',residual:'電流保存の相対残差',physicalP:'接触圧力 (MPa)',rotation:'回転エネルギー / 粒子',pairShrink:'二粒子の収縮率 (%)',seconds:'経過時間 (s)',...beadNames,coord:'平均近接数',largest:'最大集団 (%)',order:'配向度 S',field:'外場 H*',moment:'規格化磁化',packing:'公称充填率 (%)',contact:'接触圧力 P*',neck:'平均ネック半径 / R',shrink:'線収縮率 (%)',conductive:'最大導電集団 (%)',spanning:'x 方向の貫通 (0 / 1)',motion:'MSD / d²'}
export const ranges={
 side:['一辺の粒子数',4,6,1],fraction:['初期体積分率',.03,.25,.01],
 barrier:['反発強度 B / kBT',0,40,.5],screen:['遮蔽長 / d',.03,.3,.01],hamaker:['Hamaker 定数 / kBT',0,12,.5],
 coupling:['双極子相互作用 λ',0,12,.1],field:['磁場振幅 H*',0,6,.1],cycles:['磁場の周期数（0 は直流）',0,5,1],
 final:['最終充填率',.45,.68,.01],damping:['接触減衰係数',.1,2,.1],
 viscosity:['粘度 (Pa·s)',1,1e15,.01],surface:['表面張力 (N/m)',0,5,.001],duration:['保持時間 (s)',.000001,1e8,.000001],
 diameter:['粒径 d (nm)',1,1e7,.1],resistance:['接触抵抗 (Ω)',1e-6,1e12,.000001],decay:['伝導の減衰長 (nm)',.01,100,.01],
 friction:['摩擦係数',0,2,.01],poisson:['ポアソン比',0,.499,.001],young:['ヤング率 (GPa)',.0001,1200,.0001],
 temperature:['温度 (K)',1,5000,.1],solvent:['溶媒粘度 (mPa·s)',.001,1e5,.001],
 additive:['導電相の割合 (%)',5,95,1],gap:['導通許容すき間 / d',0,.15,.01],
 steps:['ステップ数',10,20000,1],seed:['乱数シード',0,4294967295,1]
}
export const modelFields={
 colloid:['fraction','barrier','screen','hamaker','diameter','temperature','solvent'],magnet:['fraction','coupling','field','cycles','diameter','temperature','solvent'],
 powder:['final','young','poisson','friction','damping'],electrode:['final','additive','gap','diameter','resistance','decay','young','poisson','friction','damping'],
 sinter:['diameter','surface','viscosity','duration','damping']
}
export const fields=m=>['side',...modelFields[m],'steps','seed']
export function defaults(m){
 if(polymer(m))return m==='cg'?beadDefaults():{...beadDefaults('composite'),filler:3,affinity:1}
 const bath={temperature:298,solvent:.89},solid={final:.63,damping:.8,young:1,poisson:.3,friction:.3}
 const presets={colloid:{...bath,diameter:100,fraction:.12,barrier:12,screen:.08,hamaker:8},magnet:{...bath,diameter:20,fraction:.12,coupling:5,field:6,cycles:0},
  powder:solid,sinter:{diameter:2000,surface:.3,viscosity:1e6,duration:1,damping:.8},
  electrode:{...solid,diameter:50,resistance:1000,decay:.5,additive:45,gap:.06}}
 // Large enough for clusters, chains and a percolating path to develop.
 return {mode:m,dim:3,side:6,seed:42,steps:brownian(m)?10000:m==='sinter'?1500:4000,dt:brownian(m)?.0001:.02,...presets[m]}
}
export const modeOf=p=>p.architecture==='composite'?'composite':p.mode
export function metrics(mode,p){
 return {cg:['rg','end','bond',p.architecture==='homo'?'temperature':'unlike'],composite:['adsorption','rg','end','temperature'],
  colloid:['largest','coord','motion'],magnet:['order','moment','largest','coord'],
  powder:['packing','coord','physicalP','rotation'],sinter:['neck','shrink','pairShrink','seconds'],electrode:['sigmaX','conductive','spanning','residual']}[mode]
}

// Separation is in diameters. Continue the DLVO energy linearly below a finite
// gap, then add a soft core. Smooth both energy and derivative at the cutoff.
export function interaction(p,x,y,z,cut,out){
 const r=Math.hypot(x,y,z)
 if(r>=cut){out.fill(0);return 0}
 if(!(r>.4))throw Error('粒子の重なりが大きすぎます。相互作用を弱めてください。')
 // Non-retarded Hamaker integral over two equal spheres and the
 // constant-potential, equal-surface-potential HHF double layer.
 const a=Math.max(1.04,r),b=a*a-1,s=Math.exp((1-a)/p.screen)
 const slope=p.hamaker/(6*a**3*b*b)-p.barrier*s/((1+s)*p.screen)
 const u=p.barrier*Math.log1p(s)-p.hamaker/6*(.5/b+.5/(a*a)+Math.log1p(-1/(a*a)))+slope*(r-a)
 const t=Math.max(0,1+4*(r-cut)),w=1-t*t*(3-2*t),overlap=Math.max(0,1-r)
 const g=(-w*slope+24*t*(1-t)*u+4000*overlap)/r
 out[0]=g*x;out[1]=g*y;out[2]=g*z
 return w*u+2000*overlap*overlap
}

export function secondsPerStep(p){
 if(brownian(p.mode))return p.dt*3*Math.PI*p.solvent*1e-3*(p.diameter*1e-9)**3/(1.380649e-23*p.temperature)
 if(p.mode==='sinter')return p.duration/p.steps
}

// Detect a winding cycle on a periodic graph. A pair straddling the seam is
// insufficient: there must be a connected path back to a periodic image.
export function network(types,edges,conductors=false){
 const adj=Array.from(types,()=>[])
 for(const [i,j,shift] of edges){
  if(conductors&&(!types[i]||!types[j]))continue
  adj[i].push([j,shift]);adj[j].push([i,-shift])
 }
 let largest=0,spanning=0,count=0
 const offset=[]
 for(let i=0;i<adj.length;i++){
  if(conductors&&!types[i])continue
  count++
  if(offset[i]!=null)continue
  const stack=[i];offset[i]=0
  for(const a of stack)for(const [b,dx] of adj[a]){
   const image=offset[a]+dx
   if(offset[b]==null){offset[b]=image;stack.push(b)}
   else if(offset[b]!==image)spanning=1
  }
  largest=Math.max(largest,stack.length)
 }
 return {largest:100*largest/(count||1),spanning}
}

export function particles(p){
 const mode=p.mode
 if(mode==='cg')return simulation(p)
 if(!Object.hasOwn(modelFields,mode)||p.dim!==3||p.dt!==defaults(mode).dt)throw Error('粒子モデルの設定を確認してください。')
 for(const key of fields(mode)){
  const [label,lo,hi,step]=ranges[key],v=p[key]
  if(!Number.isFinite(v)||v<lo||v>hi||step===1&&!Number.isInteger(v))throw Error(label+' ('+lo+' – '+hi+')')
 }
 const bd=brownian(mode),sinter=mode==='sinter',electrode=mode==='electrode'
 const {side,seed}=p,n=side**3,random=stream(seed)
 // Keep the mechanical relaxation interval fixed when the physical hold is
 // sampled more or less frequently. Cap the explicit mechanical substep.
 const substeps=sinter?Math.ceil(1500/p.steps):1
 const dt=sinter?30/(p.steps*substeps):p.dt
 const normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
 const phi=bd?p.fraction:sinter?.51:.32,a=Math.cbrt(Math.PI/(6*phi)),L0=a*side,L=[L0,L0,L0]
 const types=new Uint8Array(n),r=new Float64Array(3*n),v=new Float64Array(3*n),f=new Float64Array(3*n)
 const jitter=sinter?.026:bd?.22:.23
 for(let i=0;i<r.length;i++)r[i]=a*(Math.floor(i/3/side**(i%3))%side+.5)+(2*random()-1)*jitter
 if(electrode){
  const ids=Array.from(types,(_,i)=>i)
  for(let i=0;i<Math.round(n*p.additive/100);i++){
   const j=i+Math.floor((n-i)*random())
   types[ids[j]]=1;ids[j]=ids[i]
  }
 }
 const initial=r.slice(),bond=new Map(),buffer=[0,0,0],history=new Map()
 const spin=new Float64Array(3*n),torque=new Float64Array(3*n)
 const moments=mode==='magnet'?rotors(n,random):null
 const timeScale=secondsPerStep(p),ages=[]
 // Near 0.5 the nominal packing reaches 100%: no pores are left to shrink.
 if(sinter&&2e9*p.surface*p.duration/(p.diameter*p.viscosity)>.45+1e-12)
  throw Error('接触網の適用範囲を超えます。γt / (ηR) を 0.45 以下にしてください。')
 const growth=age=>ages[age]??=coalescence(2e9*p.surface*timeScale*age/(substeps*p.diameter*p.viscosity))
 const cut=bd?Math.min(L0*.499,mode==='magnet'?3:2):1.18
 const threshold=bd?1.15:electrode?1+p.gap:sinter?1.045:1
 const species=electrode?['活物質','導電相']:mode==='magnet'?['磁性粒子']:bd?['コロイド']:['粉末']
 const meta={types,groups:new Uint8Array(n),species,periodic:true,spacing:1,cutoff:cut,threshold}
 let step=0,pressure=0
 const field=()=>p.field*(p.cycles?Math.cos(2*Math.PI*p.cycles*step/p.steps):1)
 function forces(evolve){
  f.fill(0);torque.fill(0)
  const contacts=new Set()
  let virial=0
  visitPairs(r,L,3,true,cut,(i,j,d2,sx,sy,sz)=>{
   const u=3*i,w=3*j,x=r[u]-r[w]-sx,y=r[u+1]-r[w+1]-sy,z=r[u+2]-r[w+2]-sz
   const d=Math.sqrt(d2)
   if(moments)dipole(moments,torque,u,w,x,y,z,cut,p.coupling,buffer)
   else if(bd)interaction(p,x,y,z,cut,buffer)
   else{
    if(d<.4)throw Error('粒子の重なりが大きすぎます。圧縮を緩やかにしてください。')
    const id=i*n+j
    if(sinter){
     if(d<threshold&&!bond.has(id)&&evolve)bond.set(id,step)
     const since=bond.get(id)
     if(since==null&&d>=threshold)return
     const target=growth(step-(since??step)).distance
     const vn=((v[u]-v[w])*x+(v[u+1]-v[w+1])*y+(v[u+2]-v[w+2])*z)/d
     const g=(target-d-p.damping*vn)/d
     buffer[0]=x*g;buffer[1]=y*g;buffer[2]=z*g
     virial+=g*d2
    }else{
     if(d>=1)return
     contacts.add(id)
     virial+=d*contact(p,history,id,spin,torque,u,w,v,x,y,z,d,evolve,buffer)
    }
   }
   for(let k=0;k<3;k++){f[u+k]+=buffer[k];f[w+k]-=buffer[k]}
  })
  if(evolve)for(const id of history.keys())if(!contacts.has(id))history.delete(id)
  pressure=virial/(3*L[0]**3)
 }
 function advance(steps){
  for(let t=0;t<steps*substeps;t++){
   forces(true)
   if(moments)rotate(moments,torque,field(),dt,normal)
   const size=bd?L0:sinter?L[0]*Math.exp(.35*dt*pressure):
    L0*(1+(Math.cbrt(phi/p.final)-1)*Math.min(1,(step+1)/(.75*p.steps)))
   for(let j=0;j<r.length;j++){
    if(bd)r[j]+=dt*f[j]+Math.sqrt(2*dt)*normal()
    else{
     spin[j]+=10*dt*torque[j]
     v[j]=(v[j]+dt*f[j])*Math.exp(-.25*dt)
     r[j]=(r[j]+dt*v[j])*size/L[0]
    }
    if(!Number.isFinite(r[j]))throw Error('粒子モデルの設定を確認してください。')
   }
   L.fill(size);step++
  }
 }
 function frame(){
  if(!bd)forces(false)
  const edges=[],disp=new Float64Array(n)
  let order=0,msd=0
  visitPairs(r,L,3,true,threshold,(i,j,d2,sx,sy,sz)=>{
   edges.push([i,j,Math.round(sx/L[0])])
   order+=(3*(r[3*i+2]-r[3*j+2]-sz)**2/d2-1)/2
  })
  for(let i=0;i<n;i++){
   let sq=0
   for(let k=i*3;k<i*3+3;k++)sq+=(r[k]-initial[k]*L[0]/L0)**2
   disp[i]=Math.sqrt(sq);msd+=sq
  }
  const stats={coord:edges.length*2/n,motion:msd/n}
  const graph=network(types,edges,electrode)
  if(bd)stats.largest=graph.largest
  else Object.assign(stats,{packing:100*n*Math.PI/(6*L[0]**3),contact:pressure})
  if(timeScale)stats.seconds=step/substeps*timeScale
  if(moments){
   let moment=0
   for(let i=2;i<moments.length;i+=3)moment+=moments[i]/n
   Object.assign(stats,{field:field(),moment,order:order/(edges.length||1)})
  }
  if(sinter){
   stats.neck=Array.from(bond.values()).reduce((sum,since)=>sum+growth(step-since).neck,0)/(bond.size||1)
   stats.pairShrink=100*(1-growth(step).distance)
   stats.shrink=100*(1-L[0]/L0)
  }else if(!bd){
   stats.physicalP=pressure*1000*p.young/(3*(1-p.poisson**2))
   stats.rotation=spin.reduce((s,x)=>s+x*x,0)*.05/n
  }
  if(electrode){
   const electrical=graph.spanning?conductivity(types,edges,r,L,p.diameter,p.resistance,p.decay):{sigmaX:0,residual:0}
   Object.assign(stats,{conductive:graph.largest,spanning:graph.spanning,...electrical})
  }
  const links=electrode?edges.filter(([i,j])=>types[i]&&types[j]):edges
  return {step:step/substeps,time:sinter?stats.seconds:step*dt,L:L.slice(),r:r.slice(),disp,stats,links,moments:moments?.slice()}
 }
 return {meta,frame,advance}
}
