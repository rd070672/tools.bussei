import { number } from './analysis.mjs'

const factorial=[1n]
for (let i=1;i<=41;i++) factorial.push(factorial[i-1]*BigInt(i))
const product=(...terms)=>terms.reduce((p,n)=>p*factorial[n],1n)
function gcd(a,b) {
  while (b) [a,b]=[b,a%b]
  return a
}

const zero=reason=>({value:0,square:0,fraction:'0',reason})
const valid=(j,m)=>Number.isInteger(2*j) && j>=0 && Number.isInteger(j-m) && Math.abs(m)<=j

// Condon–Shortley. DLMF 34.1.1 と 34.2.4 で m₃ = −M とすると位相因子は相殺する。
// 階乗と交代和を整数比で保持し、相殺によるゼロと係数の二乗を厳密に求める。
export function cg(j1,m1,j2,m2,J,M) {
  if (!valid(j1,m1) || !valid(j2,m2) || !valid(J,M) || j1>10 || j2>10 || J>20)
    throw Error('角運動量と磁気量子数の範囲を確認してください。')
  if (M!==m1+m2) return zero('M が m₁ + m₂ と一致しません。')
  if (J<Math.abs(j1-j2) || J>j1+j2 || !Number.isInteger(j1+j2-J))
    return zero('三角条件または J の刻みを満たしません。')
  const a=j1+j2-J, b=j1-m1, c=j2+m2, d=J-j2+m1, e=J-j1-m2
  let num=0n, den=1n
  for (let k=Math.max(0,-d,-e);k<=Math.min(a,b,c);k++) {
    const f=product(k,a-k,b-k,c-k,d+k,e+k)
    num=num*f+(k%2?-den:den)
    den*=f
  }
  if (!num) return zero('許容範囲内ですが、展開の各項が打ち消し合います。')
  const sign=num<0n?-1:1
  const top=num*num*BigInt(2*J+1)*product(a,J+j1-j2,J-j1+j2,j1+m1,b,c,j2-m2,J+M,J-M)
  const bottom=den*den*factorial[j1+j2+J+1]
  const g=gcd(top,bottom)
  const n=top/g, f=bottom/g
  const square=Number(n)/Number(f)
  return {value:sign*Math.sqrt(square),square,fraction:f===1n?String(n):n+'/'+f,reason:''}
}

export const range=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>lo+i)
export const quantum=n=>Number.isInteger(n)?String(n):2*n+'/2'
export function coupling({j1,m1,j2,m2,J,M}) {
  const sum=m1+m2
  const selected=cg(j1,m1,j2,m2,J,M)
  const rows=range(Math.max(Math.abs(j1-j2),Math.abs(sum)),j1+j2)
    .map(j=>({j,m:sum,...cg(j1,m1,j2,m2,j,sum)}))
  return {selected,rows}
}

// 満占有の 2p 殻。空きの割合は同一スピンの 3d 軌道間で一様とする。
export function transitions(j,q,up=1,down=1) {
  if (![1.5,0.5].includes(j) || ![-1,0,1].includes(q)) throw Error('吸収端と偏光を確認してください。')
  const holes=[number(up,'↑ の空き割合',0,1),number(down,'↓ の空き割合',0,1)]
  const rows=[]
  const spin=[0,0]
  for (const mj of range(-j,j)) {
    for (const ms of [0.5,-0.5]) {
      const ml=mj-ms, md=ml+q
      if (Math.abs(ml)>1) continue
      const core=cg(1,ml,0.5,ms,j,mj)
      const dipole=cg(1,ml,1,q,2,md)
      const weight=core.square*dipole.square
      const i=ms>0?0:1
      const intensity=weight*holes[i]
      rows.push({mj,ml,ms,md,core:core.value,dipole:dipole.value,weight,intensity})
      spin[i]+=intensity
    }
  }
  return {j,q,rows,spin,total:spin[0]+spin[1]}
}

export function xmcd({j,q,up,down}) {
  const selected=transitions(j,q,up,down)
  const edges=[1.5,0.5].map(edge=>{
    const plus=transitions(edge,1,up,down).total
    const minus=transitions(edge,-1,up,down).total
    const difference=plus-minus
    return {edge,plus,minus,difference:Math.abs(difference)<1e-14?0:difference}
  })
  return {selected,edges}
}
