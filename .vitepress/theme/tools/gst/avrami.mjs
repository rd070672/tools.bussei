// Descriptive fit on the source frame index. No assumption of physical duration.
export function avrami(f,start,lo=.1,hi=.8){
 if(!Number.isInteger(start)||start<0||start>=f.length-2||!(lo>0&&lo<hi&&hi<1))return null
 const baseline=f[start]
 if(baseline>=1)return null
 const rows=[]
 f.forEach((x,i)=>{
  const u=(x-baseline)/(1-baseline)
  if(i>start&&u>=lo&&u<=hi)rows.push([Math.log(i-start),Math.log(-Math.log1p(-u))])
 })
 const n=rows.length
 if(n<5)return null
 const mean=a=>a.reduce((x,y)=>x+y,0)/n
 const x=mean(rows.map(r=>r[0])),y=mean(rows.map(r=>r[1]))
 const cov=mean(rows.map(([a,b])=>(a-x)*(b-y)))
 const vx=mean(rows.map(([a])=>(a-x)**2)),vy=mean(rows.map(([,b])=>(b-y)**2))
 const exponent=cov/vx,intercept=y-exponent*x
 if(!(exponent>0)||!vy)return null
 return {n,exponent,r2:cov**2/(vx*vy),line:f.slice(start).map((_,i)=>[i+start,
   100*(1-(1-baseline)*Math.exp(-Math.exp(intercept)*i**exponent))])}
}
