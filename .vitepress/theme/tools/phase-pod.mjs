// Non-intrusive space-time POD. Sample index runs over the entire trajectory,
// so the modes describe spatial structures and their evolution jointly.
import {createModel,controls,inputs} from './phase-models.mjs'
import {simulation,solidInputs} from './solidification.mjs'
import {maps} from './phase-display.mjs'

const solidVariables={under:['過冷度',.1,80],anis:['異方性',0,.85],heat:['潜熱による温度上昇',0,80],D:['液相拡散係数',1,15]}
export function variables(p){
 if(p.mode==='solid')return Object.keys(solidVariables).filter(k=>solidInputs(p).includes(k))
 const active=inputs(p)
 // Use only continuous controls that leave the time discretization fixed.
 return ['mobility','load','kappa','gamma','width','stored','drive','diffusion','a','quad','mean','matrix','shear','notch'].filter(k=>active.includes(k))
}
export const variable=(k,p)=>solidVariables[k]||controls[p?.mode==='oxidation'&&k==='diffusion'?'oxygenD':k]
export function targets(p){
 if(p.mode==='solid')return [[0,'フェーズフィールド φ'],[1,'溶質濃度 (%)'],[2,'温度 (K)']]
 const ids=p.layout?[1]:p.mode==='corrosion'?[0,1]:[0]
 return ids.map(i=>[i,maps(p)[i][1]])
}
export function plan(p,key,lo,hi,count,index){
 if(!variables(p).includes(key)||!targets(p).some(([i])=>i===index))throw Error('予測条件を確認してください。')
 const [,a,b]=variable(key)
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<a||hi>b||hi-lo<1e-8||![4,6,8].includes(count))throw Error('学習範囲を確認してください。')
 return Array.from({length:count},(_,i)=>i===count-1?hi:lo+(hi-lo)*i/(count-1))
}
export function trajectory(p,index,notify=()=>{}){
 const solid=p.mode==='solid',model=solid?simulation(p):createModel(p)
 const size=p.n**2,last=Math.min(20,p.steps),data=new Float32Array((last+1)*size)
 const times=[],steps=[]
 let at=0
 for(let i=0;i<=last;i++){
  const step=Math.round(i*p.steps/last)
  if(solid){for(let j=at;j<step;j++)model.tick()}
  else model.advance(step-at)
  const frame=model.frame(),y=frame.fields[index]
  if(!y.every(Number.isFinite))throw Error('計算が発散しました。係数を下げてください。')
  data.set(y,i*size);times.push(frame.time);steps.push(step)
  at=step;notify(i/last)
 }
 return {data,steps,times}
}

function dot(a,b){
 let s=0
 for(let i=0;i<a.length;i++)s+=a[i]*b[i]
 return s
}
// Symmetric Jacobi diagonalization of the small sample Gram matrix.
function eigen(A){
 const n=A.length,V=A.map((_,i)=>A.map((_,j)=>+(i===j)))
 const scale=Math.max(...A.map((row,i)=>row[i]))
 for(let sweep=0;sweep<50;sweep++){
  let done=true
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
   const a=A[i][i],b=A[j][j],d=A[i][j]
   if(Math.abs(d)<=scale*1e-13)continue
   done=false
   const theta=.5*Math.atan2(2*d,a-b),c=Math.cos(theta),s=Math.sin(theta)
   for(let k=0;k<n;k++){
    if(k!==i&&k!==j){
     const x=A[k][i],y=A[k][j]
     A[i][k]=A[k][i]=c*x+s*y
     A[j][k]=A[k][j]=c*y-s*x
    }
    const x=V[k][i],y=V[k][j]
    V[k][i]=c*x+s*y;V[k][j]=c*y-s*x
   }
   A[i][i]=c*c*a+2*c*s*d+s*s*b
   A[j][j]=s*s*a-2*c*s*d+c*c*b
   A[i][j]=A[j][i]=0
  }
  if(done)break
 }
 return A.map((row,i)=>({lambda:Math.max(0,row[i]),v:V.map(r=>r[i])})).sort((a,b)=>b.lambda-a.lambda)
}

export function fitPOD(samples,values,retain=.9999){
 const n=samples.length,m=samples[0].length
 if(n<3||samples.some(a=>a.length!==m)||values.length!==n||!(retain>0&&retain<=1))throw Error('Invalid training data')
 const mean=Float64Array.from(samples[0],(_,i)=>{
  let s=0
  for(const y of samples)s+=y[i]
  return s/n
 })
 const centered=samples.map(y=>Float32Array.from(y,(v,i)=>v-mean[i]))
 const G=centered.map(()=>Array(n))
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++)G[i][j]=G[j][i]=dot(centered[i],centered[j])
 const pairs=eigen(G),total=pairs.reduce((s,r)=>s+r.lambda,0),basis=[],coeff=[]
 let captured=0
 for(const {lambda,v} of pairs){
  if(captured>=retain*total||lambda<=1e-12*total||basis.length>=n-1)break
  const norm=Math.sqrt(lambda),u=new Float32Array(m)
  for(let j=0;j<m;j++){
   let s=0
   for(let i=0;i<n;i++)s+=centered[i][j]*v[i]
   u[j]=s/norm
  }
  basis.push(u);coeff.push(v.map(x=>x*norm));captured+=lambda
 }
 return {mean:Float32Array.from(mean),basis,coeff,values,retained:total?Math.min(1,captured/total):1}
}

// Shape-preserving cubic Hermite interpolation on equispaced samples.
function cubic(y,i,t){
 const last=y.length-1
 function slope(j){
  if(j===0||j===last){
   const s=j?-1:1,a=(y[j+s]-y[j])*s,b=(y[j+2*s]-y[j+s])*s
   const d=(3*a-b)/2
   return d*a<=0?0:Math.sign(a)*Math.min(Math.abs(d),3*Math.abs(a))
  }
  const a=y[j]-y[j-1],b=y[j+1]-y[j]
  return a*b<=0?0:2*a*b/(a+b)
 }
 return y[i]+t*t*(3-2*t)*(y[i+1]-y[i])+t*(1-t)*((1-t)*slope(i)-t*slope(i+1))
}
export function average(y){
 let sum=0
 for(const x of y)sum+=x
 return sum/y.length
}
export function reconstruct(model,x,p,index,key){
 const {values,mean,basis,coeff}=model,n=values.length
 if(!Number.isFinite(x)||x<values[0]||x>values[n-1])return null
 const pos=(x-values[0])*(n-1)/(values[n-1]-values[0]),j=Math.min(n-2,Math.floor(pos))
 const weights=coeff.map(y=>cubic(y,j,pos-j))
 const data=mean.slice(),size=p.n**2
 // Corrosion has an open boundary at y=max. Its solute can leave the domain.
 const conserved=['spinodal','precip'].includes(p.mode)||index===1&&p.mode==='solid'
 const bounded=!!p.layout||index===0&&['solid','oxidation','crack','corrosion'].includes(p.mode)
 // When the parameter changes the initial field, use the solver's initializer
 // at the requested value. Interpolate changes from that state, not the
 // initial notch, inclusion profile or imposed composition itself.
 const variesInitially=p.mode==='crack'&&key==='notch'||
  p.mode==='precip'&&['matrix','kappa'].includes(key)||
  p.mode==='spinodal'&&key==='mean'||p.mode==='solid'&&key==='under'&&index===2
 const initial=variesInitially?(p.mode==='solid'?simulation:createModel)({...p,[key]:x}).frame().fields[index]:null
 const adjust=initial&&new Float64Array(size)
 for(let i=0;i<data.length;i++){
  let v=mean[i]
  for(let k=0;k<weights.length;k++)v+=basis[k][i]*weights[k]
  if(initial){
   if(i<size){adjust[i]=initial[i]-v;data[i]=initial[i];continue}
   v+=adjust[i%size]
  }
  if(bounded)v=Math.min(1,Math.max(0,v))
  if(p.mode==='crack'&&i>=size)v=Math.max(data[i-size],v)
  data[i]=v
 }
 let drift=null
 if(conserved){
  const y0=data.subarray(0,size)
  const target=p.mode==='spinodal'?(key==='mean'?x:p.mean):p.mode==='solid'?p.c0:average(y0)
  drift=0
  for(let i=0;i<data.length;i+=size){
   const y=data.subarray(i,i+size),offset=target-average(y)
   if(i||!initial)for(let k=0;k<size;k++)y[k]+=offset
   drift=Math.max(drift,Math.abs(average(y)-target))
  }
 }
 return {data,drift}
}
export function compare(y,ref){
 let sum=0,max=0,variance=0
 const mean=average(ref)
 for(let i=0;i<y.length;i++){
  const d=y[i]-ref[i]
  max=Math.max(max,Math.abs(d));sum+=d*d;variance+=(ref[i]-mean)**2
 }
 return {rmse:Math.sqrt(sum/y.length),max,r2:variance>0?1-sum/variance:null}
}
