import {grid,histogram} from './grid.mjs'
// Kirchhoff equations on spanning components, unit voltage between edges.
function network(mask,near,n,g){
 const N=mask.length,V=new Float64Array(N),r=V.slice(),v=V.slice(),Av=V.slice(),free=[]
 for(let i=0;i<N;i++)if(mask[i]===2){
  const x=i%n;V[i]=1-x/(n-1)
  if(x&&x<n-1)free.push(i)
 }
 function apply(u,out){
  for(const i of free){
   let z=0
   for(let t=4*i;t<i*4+4;t++){const j=near[t];if(mask[j]===2)z+=u[i]-u[j]}
   out[i]=z
  }
 }
 apply(V,Av)
 let sq=0
 for(const i of free){v[i]=r[i]=-Av[i];sq+=r[i]**2}
 for(let k=0;k<Math.min(N,2000)&&sq>1e-16;k++){
  apply(v,Av)
  let denom=0,next=0
  for(const i of free)denom+=v[i]*Av[i]
  const a=sq/denom
  for(const i of free){V[i]+=a*v[i];r[i]-=a*Av[i];next+=r[i]**2}
  for(const i of free)v[i]=r[i]+v[i]*next/sq
  sq=next
 }
 let current=0
 for(let i=0;i<N;i+=n)if(mask[i]===2&&mask[i+1]===2)current+=1-V[i+1]
 return {V,G:g*current,residual:Math.sqrt(sq)}
}
export function percolation(p,rng,s){
 const {N,near}=grid(p),{n,h,model:m}=p
 const parent=new Int32Array(N),size=new Int32Array(N),edges=new Uint8Array(N),a=new Uint8Array(N)
 let trials=0,lr=0,tb=0,G=0,last={},diameters=[],voltage,bonds
 if(s){trials=s.trials;lr=s.lr;tb=s.tb;G=s.G}
 function root(i){
  while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 function join(i,j){
  i=root(i);j=root(j)
  if(i===j)return
  if(size[i]<size[j]){const t=i;i=j;j=t}
  parent[j]=i;size[i]+=size[j];edges[i]|=edges[j]
 }
 function populate(){
  a.fill(0)
  if(m==='bond'){a.fill(1);return}
  if(m==='site'||m==='network'){
   for(let i=0;i<N;i++)a[i]=Number(rng()<p.fill)
   return
  }
  let filled=0
  const b=p.radius,l=(m==='rod'||m==='plate')?b*p.aspect:b
  for(let t=0;filled<N*p.fill&&t<4*N;t++){
   const x=Math.floor(rng()*n),y=Math.floor(rng()*h),theta=Math.PI*(rng()-.5)*(1-p.alignment)
   const u=Math.cos(theta),v=Math.sin(theta)
   const rx=Math.ceil(Math.abs(l*u)+Math.abs(b*v)),ry=Math.ceil(Math.abs(l*v)+Math.abs(b*u))
   for(let j=Math.max(0,y-ry);j<=Math.min(h-1,y+ry);j++)for(let i=Math.max(0,x-rx);i<=Math.min(n-1,x+rx);i++){
    const k=j*n+i
    if(a[k])continue
    const r=(i-x)*u+(j-y)*v,s=(j-y)*u-(i-x)*v
    if(m==='plate'?Math.abs(r)<=l&&Math.abs(s)<=b:r*r/l**2+s*s/b**2<=1){a[k]=1;filled++}
   }
  }
 }
 function step(){
  populate();trials++
  let count=0,links=0,max=0,horizontal=false,vertical=false
  if(m==='bond')bonds=new Uint8Array(N)
  for(let i=0;i<N;i++)if(a[i]){
   const x=i%n
   count++;parent[i]=i;size[i]=1
   edges[i]=Number(!x)+2*(x===n-1)+4*(i<n)+8*(i>=N-n)
   if(x&&a[i-1]&&(m!=='bond'||rng()<p.fill)){join(i,i-1);links++;if(bonds)bonds[i]|=1}
   if(i>=n&&a[i-n]&&(m!=='bond'||rng()<p.fill)){join(i,i-n);links++;if(bonds)bonds[i]|=2}
  }
  diameters=[]
  for(let i=0;i<N;i++)if(a[i]){
   const r=root(i),e=edges[r]
   if(i===r){max=Math.max(max,size[r]);diameters.push(size[r])}
   if((e&3)===3){horizontal=true;a[i]=2}
   if((e&12)===12){vertical=true;if(a[i]!==2)a[i]=3}
  }
  lr+=horizontal;tb+=vertical
  const rate=lr/trials
  last={horizontal:rate,vertical:tb/trials,largest:max/N,occupied:m==='bond'?links/(2*N-h-n):count/N,
   err:Math.sqrt(rate*(1-rate)/trials)}
  if(m==='network'){
   const r=network(a,near,n,1/(1/p.conductance+p.contact))
   voltage=r.V;G+=r.G;last.G=G/trials;last.residual=r.residual
  }
  return 1
 }
 return {step,observe:()=>({...last}),snapshot:()=>({data:a.slice(),bonds,voltage}),save:()=>({trials,lr,tb,G}),extra:()=>({histogram:histogram(diameters)})}
}
