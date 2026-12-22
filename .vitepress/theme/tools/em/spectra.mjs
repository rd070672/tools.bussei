import {stack,units,length,c,eps0} from './wave-models.mjs'

// Normal incidence, exp(+i omega t). Cascade scattering coefficients
// from the back so that evanescent factors never grow exponentially.
const add=([a,b],[c,d])=>[a+c,b+d],sub=([a,b],[c,d])=>[a-c,b-d]
const mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c]
const abs2=([a,b])=>a*a+b*b
const div=(x,[a,b])=>mul(x,[a/(a*a+b*b),-b/(a*a+b*b)])
const root=([a,b])=>{
 const v=Math.sqrt((Math.hypot(a,b)+Math.abs(a))/2)
 if(!v)return [0,0]
 return a>=0?[v,b/(2*v)]:[Math.abs(b)/(2*v),b>0?v:-v]
}
const one=[1,0]
function optical(q,p,f){
 const w=2*Math.PI*f*units(p)
 let e=[q.eps,-q.sigma/(eps0*w)],u=[q.mu,0]
 if(q.primary&&p.disp==='measured'){
  const rows=p.measured
  if(f<rows[0][0]||f>rows.at(-1)[0])throw Error('実測範囲外の周波数は補外できません。')
  let lo=0,hi=rows.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(rows[mid][0]<f)lo=mid;else hi=mid}
  const a=rows[lo],b=rows[hi],mix=k=>a[k]+(b[k]-a[k])*(f-a[0])/(b[0]-a[0])
  e=[mix(1),-mix(2)];u=[mix(3),-mix(4)]
 }else if(q.primary&&p.disp!=='fixed'){
  const x=f/p.pole,g=p.damp/p.pole
  const d=p.disp==='debye'?[1,x]:[p.disp==='drude'?-x*x:1-x*x,g*x]
  const shift=div([p.strength,0],d)
  if(p.disp==='magnetic')u=add(u,shift);else e=add(e,shift)
 }
 // Passive media for exp(+iωt) have Im(n) <= 0. Taking the root
 // of the product directly would select gain in double-negative media.
 const index=mul(root(e),root(u)),Z=div(u,index),k=w*length(p)*q.thick/c
 const amp=Math.exp(k*index[1])
 return {Z,P:[amp*Math.cos(k*index[0]),-amp*Math.sin(k*index[0])]}
}
export function rt(p,f){
 const all=stack(p).map(q=>optical(q,p,f)),metal=p.back==='pec'
 let r=metal?[-1,0]:[0,0],t=metal?[0,0]:one
 let z=[1/Math.sqrt(p.sub),0]
 for(let i=all.length-1;i>=-1;i--){
  const {Z,P}=i<0?{Z:one,P:one}:all[i]
  if(!metal||i!==all.length-1){
   const a=div(sub(z,Z),add(z,Z)),den=add(one,mul(a,r))
   t=div(mul(add(one,a),t),den);r=div(add(a,r),den)
  }
  t=mul(t,P);r=mul(r,mul(P,P));z=Z
 }
 const R=abs2(r),T=abs2(t)*Math.sqrt(p.sub)
 if(!Number.isFinite(R+T))throw Error('分散パラメータを確認してください。')
 return {R,T,A:Math.max(0,1-R-T),RL:10*Math.log10(Math.max(1e-15,R)),SE:-10*Math.log10(Math.max(1e-15,T))}
}
export function spectrum(p){
 const rows=Array.from({length:201},(_,i)=>{
  const f=i===200?p.end:p.start+(p.end-p.start)*i/200
  return {f,...rt(p,f)}
 })
 const best=rows.reduce((a,b)=>a.R<b.R?a:b)
 let span=0,left=null
 for(const q of rows){
  if(q.R>.1)left=null
  else {left??=q.f;span=Math.max(span,q.f-left)}
 }
 return {rows,best,span}
}

// A small DFT of the local probe. No interpretation as power transmission.
export function probeSpectrum(p,signal,dt){
 const rows=[],windowed=new Float64Array(signal.length)
 let sum=0
 for(let j=0;j<signal.length;j++){
  const w=.5-.5*Math.cos(2*Math.PI*j/(signal.length-1))
  windowed[j]=signal[j]*w;sum+=w
 }
 for(let i=0;i<=160;i++){
  const f=p.start+(p.end-p.start)*i/160,a=2*Math.PI*f*units(p)*dt
  let re=0,im=0
  for(let j=0;j<signal.length;j++){
   const v=windowed[j]
   re+=v*Math.cos(a*j);im+=v*Math.sin(a*j)
  }
  rows.push({f,amplitude:2*Math.hypot(re,im)/sum})
 }
 const best=rows.reduce((a,b)=>a.amplitude>b.amplitude?a:b)
 let i=rows.indexOf(best),j=i
 if(!best.amplitude||!i||i===rows.length-1)return {rows,best:null,Q:null}
 const half=best.amplitude/Math.SQRT2
 while(i>0&&rows[i].amplitude>half)i--
 while(j<rows.length-1&&rows[j].amplitude>half)j++
 let Q=null
 if(p.signal==='pulse'&&rows[i].amplitude<=half&&rows[j].amplitude<=half){
  const cross=(a,b)=>a.f+(b.f-a.f)*(half-a.amplitude)/(b.amplitude-a.amplitude)
  const width=cross(rows[j],rows[j-1])-cross(rows[i],rows[i+1])
  if(width>=4*(rows[1].f-rows[0].f))Q=best.f/width
 }
 return {rows,best,Q}
}
