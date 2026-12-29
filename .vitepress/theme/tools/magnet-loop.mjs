import {solver,driveFactor,waveform,integrationPlan,cycleIntervals} from './magnetics.mjs'

const N=cycleIntervals
export const loopFields={
 hx:[.001,2000],alpha:[.001,1],ms:[50,2500],A:[.1,60],K:[-2000,2000],t:[.5,30],coupling:[0,2]
}
export function loopKeys(p){
 return Object.keys(loopFields).filter(k=>k==='A'?p.exchange!==false:k==='K'?p.crystal!==false:
  k==='coupling'?['grains','nano'].includes(p.mode)&&p.exchange!==false:true)
}
export function fieldAt(p,i){
 return p.hx*driveFactor(waveform(p),(.25+i/N)%1)
}

// Begin at zero, follow the actual initial transient to the positive peak,
// then sample one complete descending and ascending branch in time order.
export function loopRun(p,warm=0,progress=()=>{}){
 if(p.zeeman===false||!['sine','triangle'].includes(waveform(p))||![0,1,2].includes(warm))
  throw Error('正弦波または三角波を選択してください。')
 const {stepCap,steps,dt}=integrationPlan(p)
 const sim=solver({...p,dt:stepCap,demagInterval:1,checkDemag:false})
 const skip=steps*(warm+.25),stride=steps/N,end=skip+steps
 const mx=[]
 for(let i=0;i<=end;i++){
  if(i)sim.tick()
  if(i>=skip&&(i-skip)%stride===0)mx.push(sim.mx)
  if(i%stride===0)progress(i/end)
 }
 return {mx,dt,steps}
}

// A decimal entered by hand can differ from a computed knot by a few ulps.
const sameValue=(x,y)=>Math.abs(x-y)<=8*Number.EPSILON*Math.max(1,Math.abs(x),Math.abs(y))
export function sampleValues(p,key,lo,hi,count){
 const bounds=loopFields[key]
 if(!loopKeys(p).includes(key)||![4,6,10].includes(count)||!Number.isFinite(lo)||!Number.isFinite(hi)||
   lo<bounds[0]||hi>bounds[1]||lo>=hi||(key==='t'&&hi>Math.min(p.lx,p.ly)/2))
  throw Error('予測範囲の下限と上限を確認してください。')
 const values=Array.from({length:count},(_,i)=>i===count-1?hi:lo+(hi-lo)*i/(count-1))
 if(values.some((x,i)=>i&&sameValue(x,(x+values[i-1])/2)))throw Error('予測範囲を広げてください。')
 return values
}

// Require opposite signs at the extrema and a single crossing. Treat a
// zero plateau, a tangency or repeated switching as ambiguous.
function crossing(m,start,direction){
 const end=start+N/2
 if(m[start]*direction<=0||m[end]*direction>=0)return null
 let found=null
 for(let i=start+1;i<=end;i++){
  if(m[i]===0){
   if(found!==null||m[i-1]*m[i+1]>=0)return null
   found=i
  }else if(m[i-1]*m[i]<0){
   if(found!==null)return null
   found=i-1+m[i-1]/(m[i-1]-m[i])
  }
 }
 return found
}
const mix=(a,b,w)=>a+(b-a)*w
function read(y,i){
 const k=Math.floor(i)
 return k>=N?y[N]:mix(y[k],y[k+1],i-k)
}
export function loopStats(p,m,supported=[true,true]){
 // Fixed-phase mixing can create a zero even when one input never switches.
 const down=supported[0]?crossing(m,0,1):null,up=supported[1]?crossing(m,N/2,-1):null
 const h=i=>i===null?null:mix(fieldAt(p,Math.floor(i)),fieldAt(p,Math.ceil(i)),i%1)
 const hd=h(down),hu=h(up)
 return {down,up,hd,hu,hc:hd===null||hu===null?null:Math.abs(hu-hd)/2,
  rd:m[N/4],ru:m[3*N/4],gap:Math.abs(m[0]-m[N])}
}

// Map the interpolated reversal phase back onto each training curve.
// Both ends of each branch stay fixed, including any non-closure.
export function predictLoop(knots,x){
 if(!Number.isFinite(x)||x<knots[0].value||x>knots.at(-1).value)return null
 const anchor=knots.find(k=>sameValue(k.value,x))
 if(anchor)return {mx:anchor.mx,anchor:true,aligned:0}
 const j=knots.findIndex(k=>k.value>=x)
 const b=knots[j]
 const a=knots[j-1],w=(x-a.value)/(b.value-a.value)
 const mx=[],supported=[]
 let aligned=0
 for(const start of [0,N/2]){
  const end=start+N/2,dir=start?-1:1
  const l=crossing(a.mx,start,dir),r=crossing(b.mx,start,dir)
  const mid=l===null||r===null?null:mix(l,r,w)
  supported.push(mid!==null)
  if(mid!==null)aligned++
  for(let i=start?start+1:0;i<=end;i++){
   const phase=z=>mid===null?i:i<mid?mix(start,z,(i-start)/(mid-start)):mix(z,end,(i-mid)/(end-mid))
   mx.push(mix(read(a.mx,phase(l)),read(b.mx,phase(r)),w))
  }
 }
 return {mx,anchor:false,aligned,supported}
}
export function loopError(m,ref){
 const diff=m.map((v,i)=>Math.abs(v-ref[i]))
 return {diff,max:Math.max(...diff),rmse:Math.sqrt(diff.reduce((s,d)=>s+d*d,0)/diff.length)}
}

export function loopRows(p,warm,key,value,pred,ref){
 const header=['phase','time_ps','mu0Hx_mT','branch','mx_'+(pred.anchor?'training':'predicted')]
 if(ref)header.push('mx_LLG','abs_error')
 return [[...header,'parameter','value','waveform','frequency_GHz','warm_cycles','mu0Hy_mT','mu0Hz_mT'],
  ...pred.mx.map((v,i)=>{
   const phase=i/N
   const row=[phase,(warm+.25+phase)*1000/p.frequencyGHz,fieldAt(p,i),i<=N/2?'down':'up',v]
   if(ref)row.push(ref[i],Math.abs(v-ref[i]))
   return [...row,key,value,waveform(p),p.frequencyGHz,warm,p.hy,p.hz]
  })]
}
