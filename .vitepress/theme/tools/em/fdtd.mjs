import {waveGrid,eps0,z0,units} from './wave-models.mjs'
import {spectrum,probeSpectrum} from './spectra.mjs'

// Scalar Ez (TMz) or Hz (TEz), transverse fields use impedance scaling.
// Split the two curl contributions in the matched absorbing strips.
export function propagate(p,progress=()=>{},summary=false){
 const grid=waveGrid(p)
 const {n,h,mag,mat,tag,loss,flat,dt,dx,src,sourceY,steps,period,warnings}=grid
 const te=p.pol==='TE',periodic=p.edge==='periodic'||flat,pec=p.edge==='pec',count=n*h
 const array=()=>new Float64Array(count)
 const f=array(),fx=array(),fy=array(),u=array(),v=array()
 const ax=array(),ay=array(),bx=array(),by=array(),au=array(),av=array(),bu=array(),bv=array()
 const pad=Math.min(18,Math.round(.09*n))
 const damp=(x,size)=>pec?0:5/pad*Math.max(0,1-Math.min(x,size-x)/pad)**3
 for(let j=0;j<h;j++)for(let i=0;i<n;i++){
  const k=j*n+i,ix=k+1,iy=k+(j===h-1?1-h:1)*n
  if(te&&tag[k]===255)continue
  const D=te?mag:mat,H=te?mat:mag
  const sx=damp(i+.5,n),sy=periodic?0:damp(j+.5,h)
  const l=te?0:loss[k]*dt/(2*eps0*mat[k])
  ax[k]=(1-sx-l)/(1+sx+l);bx[k]=.65/(D[k]*(1+sx+l))
  ay[k]=(1-sy-l)/(1+sy+l);by[k]=.65/(D[k]*(1+sy+l))
  if(tag[k]===255||pec&&!te&&(!i||i===n-1||!j||j===h-1))ax[k]=ay[k]=bx[k]=by[k]=0
  if(i<n-1&&(!te||tag[ix]!==255)){
   const a=damp(i+1,n)+(te?(loss[ix]+loss[k])*dt/(2*eps0*(H[ix]+H[k])):0)
   au[k]=(1-a)/(1+a);bu[k]=1.3/((H[ix]+H[k])*(1+a))
  }
  if(!flat&&(periodic||j<h-1)&&(!te||tag[iy]!==255)){
   const a=(periodic?0:damp(j+1,h))+(te?(loss[iy]+loss[k])*dt/(2*eps0*(H[iy]+H[k])):0)
   av[k]=(1-a)/(1+a);bv[k]=1.3/((H[iy]+H[k])*(1+a))
  }
 }
 const trace=new Float64Array(steps),frames=[],stride=Math.ceil(steps/72)
 const probe=Math.floor(p.probeX*n/100)+Math.floor(p.probeY*h/100)*n
 let peak=0,tail=0
 const phase=p.source==='point'||flat?0:p.angle*Math.PI/180
 const source=[]
 for(let j=0;j<h;j++){
  const y=j+.5-sourceY,k=j*n+src
  if(pec&&!te&&(!j||j===h-1))continue
  if(tag[k]===255||p.source==='point'&&j!==Math.floor(sourceY))continue
  if((p.model==='plates'||p.model==='antenna'||p.model==='cavity')&&Math.abs(y)*dx>=p.aperture/2)continue
  const scale=p.source==='beam'?Math.exp(-((y*dx/p.waist)**2)):1
  if(scale>0)source.push([k,p.amp*scale,y*Math.sin(phase)*Math.sqrt(mat[k]*mag[k])/.65])
 }
 if(!source.length)throw Error('波源が導体内にあります。寸法を変更してください。')
 // Centre each transverse component in time as well as space. Predict its
 // next half step without changing the fields that drive the simulation.
 // 1D TM pulse energy budget. Sample staggered flux in homogeneous regions
 // either side of the stack and integrate Joule heating separately.
 const left=Math.floor(.16*n),right=n-left-1
 const budget=flat&&!te&&p.signal==='pulse'&&left>src+1
 let incident=0,reflected=0,transmitted=0,absorbed=0
 const flux=i=>{
  const h=k=>.5*((1+au[k])*u[k]+bu[k]*(f[k+1]-f[k]))
  return -(h(i)+h(i-1))/2
 }
 const uc=array(),vc=array()
 const snap=t=>{
  const main=Float32Array.from(f),x=new Float32Array(count),y=new Float32Array(count)
  for(let j=0,k=0;j<h;j++)for(let i=0;i<n;i++,k++){
   uc[k]=.5*((1+au[k])*u[k]+bu[k]*(i===n-1?0:f[k+1]-f[k]))
   if(!flat)vc[k]=.5*((1+av[k])*v[k]+bv[k]*(f[k+(j===h-1?1-h:1)*n]-f[k]))
  }
  const factor=(te?z0:-1/z0)*.5
  for(let k=0;k<count;k++){
   x[k]=factor*(vc[k]+(k>=n?vc[k-n]:periodic?vc[k+count-n]:0))
   y[k]=-factor*(uc[k]+(k%n?uc[k-1]:0))
  }
  frames.push({step:t,main,x,y})
 }
 // Longest interior span per row matching a common lossless medium.
 // Equality is exact, so only multiplications by one and repeated loads
 // disappear. The threshold affects cost only, never the field equations.
 const lo=new Int32Array(h),hi=new Int32Array(h)
 const center=Math.floor(h/2)*n+Math.floor(n/2)
 const cu=bu[center],cv=bv[center],cx=bx[center],cy=by[center]
 let interior=0
 for(let j=0;j<h;j++){
  lo[j]=hi[j]=j*n+1
  if(j===0||j===h-1)continue
  let start=j*n+1
  for(let k=start;k<(j+1)*n-1;k++){
   if(ax[k]!==1||ay[k]!==1||au[k]!==1||av[k]!==1||bu[k]!==cu||bv[k]!==cv||bx[k]!==cx||by[k]!==cy)start=k+1
   else if(k+1-start>hi[j]-lo[j]){lo[j]=start;hi[j]=k+1}
  }
  interior+=hi[j]-lo[j]
 }
 const useSpans=interior>count/3
 if(!summary)snap(0)
 for(let t=0;t<steps;t++){
  let local=0
  if(useSpans){
   // The interior has no attenuation. Leave the absorbing strips, last
   // column and wraparound in the general update.
   for(let j=0,k=0;j<h;j++){
    const next=j===h-1?n*(1-h):n,stop=k+n
    const begin=lo[j],end=hi[j]
    for(;k<begin;k++){
     u[k]=au[k]*u[k]+bu[k]*(f[k+1]-f[k])
     v[k]=av[k]*v[k]+bv[k]*(f[k+next]-f[k])
    }
    for(;k<end;k++){
     u[k]+=cu*(f[k+1]-f[k])
     v[k]+=cv*(f[k+n]-f[k])
    }
    for(;k<stop;k++){
     u[k]=au[k]*u[k]+bu[k]*(k===stop-1?0:f[k+1]-f[k])
     v[k]=av[k]*v[k]+bv[k]*(f[k+next]-f[k])
    }
   }
   for(let j=0,k=0;j<h;j++){
    const prev=j===0?count-n:-n,stop=k+n
    const begin=lo[j],end=hi[j]
    for(;k<begin;k++){
     fx[k]=ax[k]*fx[k]+bx[k]*(u[k]-(k>stop-n?u[k-1]:0))
     fy[k]=ay[k]*fy[k]+by[k]*(v[k]-(j||periodic?v[k+prev]:0))
     f[k]=fx[k]+fy[k]
     local=Math.max(local,Math.abs(f[k]))
    }
    for(;k<end;k++){
     fx[k]+=cx*(u[k]-u[k-1])
     fy[k]+=cy*(v[k]-v[k-n])
     f[k]=fx[k]+fy[k]
     local=Math.max(local,Math.abs(f[k]))
    }
    for(;k<stop;k++){
     fx[k]=ax[k]*fx[k]+bx[k]*(u[k]-u[k-1])
     fy[k]=ay[k]*fy[k]+by[k]*(v[k]-(j||periodic?v[k+prev]:0))
     f[k]=fx[k]+fy[k]
     local=Math.max(local,Math.abs(f[k]))
    }
   }
  }else{
   for(let j=0,k=0;j<h;j++){
    const next=j===h-1?n*(1-h):n
    for(let i=0;i<n;i++,k++){
     u[k]=au[k]*u[k]+bu[k]*(i===n-1?0:f[k+1]-f[k])
     if(!flat)v[k]=av[k]*v[k]+bv[k]*(f[k+next]-f[k])
    }
   }
   for(let j=0,k=0;j<h;j++){
    const prev=j===0?count-n:-n
    for(let i=0;i<n;i++,k++){
     fx[k]=ax[k]*fx[k]+bx[k]*(u[k]-(i?u[k-1]:0))
     if(!flat)fy[k]=ay[k]*fy[k]+by[k]*(v[k]-(j||periodic?v[k+prev]:0))
     f[k]=fx[k]+fy[k]
     local=Math.max(local,Math.abs(f[k]))
    }
   }
  }
  if(budget){
   const a=f[left],b=flux(left)
   incident+=(a+b)**2/4
   reflected+=(a-b)**2/4
   transmitted+=f[right]*flux(right)
   for(let k=left+1;k<right;k++)if(loss[k])absorbed+=loss[k]*f[k]**2*dt/(.65*eps0)
  }
  for(const [k,scale,delay] of source){
   const a=(t-delay)/period
   const window=p.signal==='pulse'?Math.exp(-(((a-4)/1.35)**2)):Math.min(1,Math.max(0,a/2))
   const value=scale*window*Math.sin(2*Math.PI*a)
   f[k]+=value;fx[k]+=value;local=Math.max(local,Math.abs(f[k]))
  }
  trace[t]=f[probe];peak=Math.max(peak,local)
  if(t>.95*steps)tail=Math.max(tail,local)
  if((t+1)%stride===0||t===steps-1){
   if(!Number.isFinite(peak)||peak>1e12)throw Error('電磁場が発散しました。格子と物性を確認してください。')
   if(!summary)snap(t+1)
   progress((t+1)/steps)
  }
 }
 if(p.signal==='pulse'&&tail>.02*peak)warnings.push('終了直前にも最大振幅の2%以上が残っています。共振や反射を調べ、時間を延ばして比較してください。')
 const spec=flat?spectrum(p):probeSpectrum(p,trace,dt)
 const metrics={peak,probePeak:trace.reduce((a,v)=>Math.max(a,Math.abs(v)),0)}
 if(spec.best)metrics.peakFrequency=spec.best.f
 if(!metrics.probePeak)warnings.push('観測点で信号が検出されません。観測点の位置と計算時間を確認してください。')
 else if(!flat&&!spec.best)warnings.push('観測帯域内に明確なピークがありません。周波数範囲を広げてください。')
 if(flat)Object.assign(metrics,{minRL:spec.best.RL,bandwidth:spec.span})
 else if(spec.Q&&['cavity','ring'].includes(p.model)){
  const windowWidth=1.5/(steps*dt*units(p))
  if(spec.best.f/spec.Q>windowWidth)metrics.Q=spec.Q
  else warnings.push('ピーク幅が観測時間による分解能に近いため、Q は表示しません。計算時間を延ばしてください。')
 }
 if(p.signal==='pulse')metrics.tail=100*tail/(peak||1)
 const energyBudget=budget&&incident>0?{R:reflected/incident,T:transmitted/incident,A:absorbed/incident,
   residual:1-(reflected+transmitted+absorbed)/incident}:null
 return {frames,metrics,trace,spec:spec.rows,warnings,dt,steps,energyBudget}
}
