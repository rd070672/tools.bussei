// Match single phases on a common 2theta grid. This is a shortlist, not a phase fraction.
const rad=Math.PI/180
function mean(a,r){
  const out=new Float64Array(a.length)
  let sum=0
  for(let i=-r;i<a.length;i++){
    if(i+r<a.length)sum+=a[i+r]
    if(i-r-1>=0)sum-=a[i-r-1]
    if(i>=0)out[i]=sum/(Math.min(i+r,a.length-1)-Math.max(0,i-r)+1)
  }
  return out
}
function smooth(values,step){
  const r=Math.max(1,Math.round(.2/step))
  return mean(mean(values,r),r)
}
export function measured({x,y},low,high){
  // Estimate the baseline from local minima of a lightly smoothed trace.
  const step=(high-low)/Math.ceil((high-low)/.02)
  const curve=new Float64Array(Math.round((high-low)/step)+1)
  let j=1
  for(let i=0;i<curve.length;i++){
    const angle=low+i*step
    while(j<x.length-1&&x[j]<angle)j++
    curve[i]=y[j-1]+(angle-x[j-1])*(y[j]-y[j-1])/(x[j]-x[j-1])
  }
  const r=Math.round(1/step),trace=mean(curve,1)
  const background=mean(trace.map((v,i)=>{
    for(let k=Math.max(0,i-r);k<=Math.min(i+r,trace.length-1);k++)v=Math.min(v,trace[k])
    return v
  }),r)
  const clean=curve.map((v,i)=>Math.max(0,v-background[i]))
  const max=clean.reduce((a,b)=>Math.max(a,b),0)
  if(!(max>0))throw Error('flat')
  return {low,high,step,curve:clean.map(x=>x*100/max)}
}
export function matcher({curve,step,low}){
  const target=smooth(curve,step)
  const norm=target.reduce((sum,x)=>sum+x*x,0)
  // An isotropic change of lattice lengths by f maps sin(theta_ref) to sin(theta_ref)/f.
  const maps=[0,...Array.from({length:8},(_,i)=>[i+1,-1-i]).flat()].map(k=>{
    const scale=1+k*.0025
    return {scale,indices:target.map((_,i)=>{
      if(k===0)return i
      const s=Math.sin((low+i*step)*rad/2)*scale
      return s>=1?-1:(2*Math.asin(s)/rad-low)/step
    })}
  })
  return pattern=>{
    if(pattern.low!==low||pattern.curve.length!==curve.length||Math.abs(step-pattern.step)>1e-9)throw Error('grid')
    const ref=smooth(pattern.curve,step)
    let score=0,best=1,raw=0
    for(const {scale,indices} of maps){
      let dot=0,sum=0
      for(let i=0;i<indices.length;i++){
        const pos=indices[i],j=Math.floor(pos)
        if(j<0||j>=ref.length)continue
        const x=ref[j]+((ref[j+1]??0)-ref[j])*(pos-j)
        dot+=target[i]*x
        sum+=x*x
      }
      const value=norm&&sum?Math.min(1,dot/Math.sqrt(norm*sum)):0
      if(scale===1)raw=value
      if(value>score){score=value;best=scale}
    }
    return {score,raw,scale:best}
  }
}
export function strongest(pattern){
  const {curve,step,low,wave}=pattern
  const i=curve.reduce((best,x,j)=>x>curve[best]?j:best,0)
  const angle=low+step*i
  return {angle,d:wave/(2*Math.sin(angle*rad/2))}
}
