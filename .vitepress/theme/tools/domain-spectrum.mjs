import {plan} from './field-fft.mjs'
export function domains(values,n){
 if(n<4||values.length!==n*n)return null
 const mean=values.reduce((s,v)=>s+v,0)/(n*n)
 const N=2**Math.ceil(Math.log2(n)),re=new Float64Array(N*N),im=re.slice()
 const x=plan(N,1),y=plan(N,N)
 for(let j=0;j<n;j++){
  for(let i=0;i<n;i++)re[j*N+i]=values[j*n+i]-mean
  x(re,im,j*N,false)
 }
 for(let i=0;i<N;i++)y(re,im,i,false)
 const bins=Array.from({length:N/2},()=>[0,0])
 let sum=0,weighted=0
 for(let k=1;k<N*N;k++){
  const i=k%N,j=Math.floor(k/N),r=Math.hypot(Math.min(i,N-i),Math.min(j,N-j))
  if(r>N/2)continue
  const power=(re[k]**2+im[k]**2)/(n*n),b=bins[Math.round(r)-1]
  b[0]+=power;b[1]++
  sum+=power;weighted+=r/N*power
 }
 return {mean,spacing:sum>1e-16?sum/weighted:null,points:bins.map(([s,c],i)=>[(i+1)/N,c?s/c:0])}
}
