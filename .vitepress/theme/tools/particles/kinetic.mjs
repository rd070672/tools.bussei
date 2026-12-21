import {grid,shuffle} from './grid.mjs'
const kb=8.617333262e-5
// Binary tree of local propensities. Replace leaves after each event,
// recomputing parents from both children to avoid accumulated rate drift.
export function kinetic(p,rng,s){
 const {N,near}=grid(p),{n,h,model:m}=p
 const walk=m==='walk',gas=m==='gas',film=m==='growth',pair=m==='couple',surface=m==='adatom'||film
 const a=new Int32Array(N),ids=new Int32Array(N).fill(-1),arr=shuffle(Array.from({length:N},(_,i)=>i),rng)
 const dx=new Int32Array(N),dy=new Int32Array(N),dirs=[[-1,0],[1,0],[0,-1],[0,1]]
 const count=pair?Math.floor(n/2)*h:p.atoms
 let time=0,sum=0,events=0
 if(!gas&&!film){
  let id=0
  for(let i=0;i<N;i++)if(pair?i%n<Math.floor(n/2):i<count){
   const j=pair?i:arr[i];a[j]=1;ids[j]=id++
  }
 }
 if(s){a.set(s.a);ids.set(s.ids);dx.set(s.dx);dy.set(s.dy);time=s.time;sum=s.sum;events=s.events}
 const hop=b=>p.attempt*Math.exp(-b/(kb*p.kelvin))
 const normal=hop(p.barrier),fast=hop(p.gb)
 const walkAt=new Int32Array(count)
 if(walk){
  if(s)walkAt.set(s.walkAt)
  else walkAt.set(arr.slice(0,count))
 }
 let base=1
 while(base<N)base*=2
 const tree=new Float64Array(base*2),rates=new Float64Array(N*4)
 function update(i){
  let rate=0
  if(gas)rate=a[i]?p.desorb:p.flux
  else if(a[i]){
   let bonds=0
   if(surface)for(let b=i*4;b<i*4+4;b++)bonds+=a[near[b]]>=a[i]
   const local=surface?hop(p.barrier+p.bond*bonds):normal
   for(let b=4*i;b<4*i+4;b++){
    const j=near[b],gb=m==='fast'&&i%n===Math.floor(n/2)&&j%n===i%n
    rates[b]=(!film&&a[j])?0:gb?fast:local
    rate+=rates[b]
   }
  }
  let k=base+i;tree[k]=rate
  while(k>1){k>>=1;tree[k]=tree[2*k]+tree[2*k+1]}
 }
 if(!walk)for(let i=0;i<N;i++)update(i)
 function step(){
  const total=walk?4*normal*count:tree[1]+(film?p.flux*N:0)
  if(!(total>0))throw Error('移動できる粒子がありません。占有率や障壁を見直してください。')
  time-=Math.log(rng())/total;events++
  let i,d,id,j
  if(walk){
   id=Math.floor(rng()*count);i=walkAt[id];d=Math.floor(4*rng());j=near[4*i+d];walkAt[id]=j
  }else{
   let r=rng()*total
   if(r>=tree[1]){i=Math.floor(rng()*N);a[i]++}
   else{
    let k=1
    while(k<base){k*=2;if(r>=tree[k]){r-=tree[k];k++}}
    i=k-base
    if(gas)a[i]=1-a[i]
    else{
     id=ids[i];d=0
     while(d<3&&r>=rates[i*4+d])r-=rates[i*4+d++]
     j=near[i*4+d]
     if(!film){ids[j]=id;ids[i]=-1}
    }
   }
  }
  if(j!=null){
   a[i]--;a[j]++
   if(!film){
    const [u,v]=dirs[d]
    sum+=1+2*(u*dx[id]+v*dy[id]);dx[id]+=u;dy[id]+=v
   }
  }
  if(!walk){
   update(i)
   if(j!=null)update(j)
   if(!gas)for(let b=0;b<4;b++){
    update(near[4*i+b]);if(j!=null)update(near[4*j+b])
   }
  }
  return 1
 }
 function observe(){
  const coverage=a.reduce((s,v)=>s+v,0)/N
  if(gas)return {coverage,time}
  if(film)return {coverage,roughness:Math.sqrt(a.reduce((s,v)=>s+(v-coverage)**2,0)/N),time}
  const msd=sum*p.spacing**2/count
  return {msd,D:time?msd/(4*time)*1e-18:0,time,coverage}
 }
 const profile=()=>Array.from({length:n},(_,i)=>{
  let v=0;for(let j=i;j<N;j+=n)v+=a[j]
  return [i*p.spacing,v/h]
 })
 return {step,observe,snapshot:()=>({data:a.slice(),...(walk?{tracked:walkAt[0]}:!gas&&!film?{tracked:ids.indexOf(0)}:{})}),
  save:()=>({a,ids,dx,dy,time,sum,events,walkAt}),extra:()=>gas?{}:{profile:profile()}}
}
