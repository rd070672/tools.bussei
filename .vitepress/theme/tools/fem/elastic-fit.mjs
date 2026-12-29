import {validate,shaped} from './model.mjs'
import {mesh} from './mesh.mjs'

// [lower bound, upper bound, number of Chebyshev nodes]
export const axes=[[0,60,10],[1.5,3,7],[.2,.4,5]]
const parameters=p=>[p.neck,p.length/p.height,p.nu]
export function supportsFit(p){
 return !shaped(p)&&p.mode==='elastic'&&p.kind==='elastic'&&parameters(p).every((v,i)=>v>=axes[i][0]&&v<=axes[i][1])
}

function basis(value,i){
 const [lo,hi,count]=axes[i],x=2*(value-lo)/(hi-lo)-1,t=[1,x]
 while(t.length<count)t.push(2*x*t.at(-1)-t.at(-2))
 return t
}

function displacement(p,g,model){
 const {n,nu,height,length,neck}=p,extension=p.strain*length/100
 const q=new Float64Array(2*(n+1)*(n/2+1)),[a,b,c]=parameters(p).map(basis)
 const invalid='サロゲートモデルのデータを確認してください。'
 if(model[0]!==1||model[1]!==n||!Number.isInteger(model[2])||model[2]<1||
    model.length!==3+model[2]*(3+q.length))throw Error(invalid)
 for(let k=3;k<model.length;){
  const weight=a[model[k++]]*b[model[k++]]*c[model[k++]]
  for(let j=0;j<q.length;j++)q[j]+=weight*model[k++]
 }
 if(!q.every(Number.isFinite))throw Error(invalid)
 // Reflect the correction about both midlines and pin uy at the lower left.
 const ux=new Float64Array(g.nodes.length),uy=ux.slice()
 g.nodes.forEach(([x,y],k)=>{
  const i=Math.floor(k/g.step),j=k%g.step
  const start=2*(Math.min(i,2*n-i)*(n/2+1)+Math.min(j,n-j))
  const dx=i===0||i===2*n?0:Math.sign(n-i)*q[start]
  const dy=Math.sign(n/2-j)*q[start+1]-q[1]
  ux[k]=extension*(x/length+neck/100*dx)
  uy[k]=extension*(-nu*y/length+neck/100*dy)
 })
 return {ux,uy}
}

// Recover all stresses and the right-edge reaction from the same P1 field.
export function predict(p,model){
 validate(p)
 if(!supportsFit(p))throw Error('サロゲートの適用範囲外です。')
 const g=mesh(p),{ux,uy}=displacement(p,g,model)
 const sx=new Float64Array(g.cells.length),sy=sx.slice(),tau=sx.slice(),mises=sx.slice()
 const D=p.young*1000/(1-p.nu**2),right=g.nx*g.step
 let reaction=0,peak=0
 g.cells.forEach(({ids,dx,dy,area},e)=>{
  let ex=0,ey=0,gamma=0
  for(let i=0;i<3;i++){
   const k=ids[i]
   ex+=ux[k]*dx[i];ey+=uy[k]*dy[i];gamma+=ux[k]*dy[i]+uy[k]*dx[i]
  }
  const x=sx[e]=D*(ex+p.nu*ey),y=sy[e]=D*(ey+p.nu*ex),s=tau[e]=D*(1-p.nu)*gamma/2
  mises[e]=Math.sqrt(x*x-x*y+y*y+3*s*s)
  peak=Math.max(peak,mises[e])
  for(let i=0;i<3;i++)if(ids[i]>=right)reaction+=area*(x*dx[i]+s*dy[i])
 })
 const end={ux,uy,mises,sx,sy,tau}
 return Array.from({length:p.steps+1},(_,i)=>{
  const f=i/p.steps,values={}
  for(const [key,v] of Object.entries(end)){
   if(i===p.steps){values[key]=v;continue}
   const scaled=values[key]=new Float64Array(v.length)
   if(i)for(let j=0;j<v.length;j++)scaled[j]=v[j]*f
  }
  return {values,metrics:{strain:p.strain*f,nominal:reaction*f/p.height,load:reaction*f*p.thickness,peak:peak*f}}
 })
}

export function compareElastic(predicted,reference){
 const a=predicted.at(-1),b=reference.at(-1)
 let sum=0,norm=0
 b.values.mises.forEach((v,i)=>{
  sum+=(a.values.mises[i]-v)**2
  norm+=v*v
 })
 const error=k=>100*Math.abs(a.metrics[k]/b.metrics[k]-1)
 return {mises:100*Math.sqrt(sum/norm),nominal:error('nominal'),peak:error('peak')}
}
