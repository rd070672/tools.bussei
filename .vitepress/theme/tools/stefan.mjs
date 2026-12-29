// One-dimensional, one-phase Stefan problem. Specific enthalpy is measured
// relative to solid at Tm. The liquid starts at Tm and has no superheat.
export const boundaryDefaults=()=>({rho:7500,cp:700,k:30,latent:250,tm:1800,wall:1600,length:10,time:.5,n:128})
export function solidFront({rho,cp,k,latent,tm,wall,length,time,n}){
 const L=length/1000,H=latent*1000
 if(![rho,cp,k,H,L,time,tm,wall].every(x=>Number.isFinite(x)&&x>0)||wall>=tm)
  throw Error('物性値を正の数で指定し、冷却面温度を融点より低くしてください。')
 if(!Number.isInteger(n)||n<16||n>512)throw Error('分割数は 16〜512 の整数にしてください。')
 const alpha=k/(rho*cp),ste=cp*(tm-wall)/H
 // sqrt(pi) lambda exp(lambda²) erf(lambda) = Ste.
 // Positive-term expansion of 2 lambda exp(lambda²) integral(exp(-u²)).
 function balance(x){
  let term=2*x*x,sum=term
  for(let j=1;j<=128;j++){
   term*=2*x*x/(2*j+1)
   sum+=term
   if(term<sum*1e-16)break
  }
  return sum
 }
 if(!(ste>0&&ste<=1e4))throw Error('Ste 数の範囲を確認してください。')
 let lo=0,hi=4
 for(let j=0;j<65;j++){
  const mid=(lo+hi)/2
  if(balance(mid)<ste)lo=mid
  else hi=mid
 }
 const exact=2*hi*Math.sqrt(alpha*time)
 if(!(exact<L*.95))throw Error('界面が反対面に近づきます。長さを増やすか計算時間を短くしてください。')
 // Cell-centred finite volumes. Half spacing to a Dirichlet boundary,
 // insulated far end. Fo <= 0.30 keeps the first cell monotone.
 const dx=L/n,steps=Math.ceil(time*alpha/(.3*dx*dx)),dt=time/steps
 if(!steps||steps*n>8e6)throw Error('計算時間または分割数を減らしてください。')
 const e=new Float64Array(n).fill(H),temperature=new Float64Array(n)
 const update=()=>{for(let i=0;i<n;i++)temperature[i]=tm+Math.min(0,e[i])/cp}
 let released=0
 const rows=[[0,0,0,0]]
 for(let s=1;s<=steps;s++){
  update()
  let flux=2*k*(temperature[0]-wall)/dx
  released+=dt*flux
  for(let i=0;i<n;i++){
   const next=i===n-1?0:k*(temperature[i+1]-temperature[i])/dx
   e[i]+=(next-flux)*dt/(rho*dx)
   flux=next
  }
  if(s%Math.ceil(steps/100)===0||s===steps){
   const solid=e.reduce((a,q)=>a+1-Math.max(0,q)/H,0)*dx
   rows.push([s*dt,solid*1000,exact*Math.sqrt(s/steps)*1000,released])
  }
 }
 update()
 const computed=rows.at(-1)[1],stored=e.reduce((a,q)=>a+H-q,0)*rho*dx
 return {rows,computed,exact:exact*1000,error:100*(computed/(1000*exact)-1),balance:Math.abs(stored-released)/released,
  ste,steps,profile:Array.from(e,(q,i)=>[(i+.5)*dx*1000,temperature[i],1-Math.max(q,0)/H])}
}
