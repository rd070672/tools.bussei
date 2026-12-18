import pairs from './mix-pairs.json' with {type:'json'}
import { number } from './analysis.mjs'

export const elements=Object.keys(pairs)
export function binary(a,b) {
  const h=pairs[a]?.[b]??pairs[b]?.[a]
  if(!Number.isFinite(h)) throw Error(a+'–'+b+' のデータがありません。')
  return h
}

function solve(a) {
  const n=a.length
  for(let j=0;j<n;j++){
    let pivot=j
    for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i
    if(Math.abs(a[pivot][j])<1e-11)return null
    ;[a[j],a[pivot]]=[a[pivot],a[j]]
    const q=a[j][j]
    for(let k=j;k<=n;k++)a[j][k]/=q
    for(let i=0;i<n;i++)if(i!==j){
      const f=a[i][j]
      for(let k=j;k<=n;k++)a[i][k]-=f*a[j][k]
    }
  }
  return a.map(row=>row[n])
}

const sum=x=>x.reduce((a,b)=>a+b,0)
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)

// H = x' A x / 2. On each face the free gradient components are equal.
// A singular stationary set reaches a lower-dimensional face at the same H.
export function optimize(A,low,high) {
  const n=A.length, x=Array(n).fill(0), free=[]
  const eps=1e-10
  let min,max
  function visit(i,remain){
    if(remain < -eps)return
    if(i<n){
      for(const v of low[i]===high[i]?[low[i]]:[low[i],high[i]]){
        x[i]=v
        visit(i+1,remain-v)
      }
      x[i]=0
      if(low[i]!==high[i]){
        free.push(i)
        visit(i+1,remain)
        free.pop()
      }
      return
    }
    const y=x.slice()
    if(!free.length){
      if(Math.abs(remain)>eps)return
    }else{
      if(remain<sum(free.map(j=>low[j]))-eps || remain>sum(free.map(j=>high[j]))+eps)return
      const sol=free.length===1?[remain]:solve([
        ...free.map(j=>[...free.map(k=>A[j][k]),-1,-dot(A[j],x)]),
        free.map(()=>1).concat(0,remain)
      ])
      if(!sol)return
      for(let k=0;k<free.length;k++){
        const j=free[k]
        if(sol[k]<low[j]-eps || sol[k]>high[j]+eps)return
        y[j]=Math.max(low[j],Math.min(high[j],sol[k]))
      }
    }
    const h=dot(y,A.map(row=>dot(row,y)))/2
    if(!min || h<min.h)min={h,x:y}
    if(!max || h>max.h)max={h,x:y}
  }
  visit(0,1)
  if(!min)throw Error('組成の下限と上限の範囲内で合計を 100 at.% にできません。')
  return {min,max}
}

export function mixing(rows) {
  const n=rows.length
  if(n<2||n>8)throw Error('2〜8 元系を選んでください。')
  if(new Set(rows.map(r=>r.s)).size!==n)throw Error('異なる元素を選択してください。')
  const low=rows.map(r=>number(r.low,r.s+' の下限',0,100)/100)
  const high=rows.map(r=>number(r.high,r.s+' の上限',0,100)/100)
  if(low.some((l,i)=>l>high[i]))throw Error('各元素の下限を上限以下にしてください。')
  const amount=rows.map(r=>number(r.amount,r.s+' の原子比',0))
  const total=sum(amount)
  if(!Number.isFinite(total))throw Error('原子比の桁を小さくしてください。')
  if(!total)throw Error('組成の合計を正にしてください。')
  const x=amount.map(a=>a/total), contributions=[]
  const A=rows.map(({s:a},i)=>rows.map(({s:b},j)=>{
    if(i===j)return 0
    const value=binary(a,b)
    if(i<j)contributions.push([a+'–'+b,value,4*value*x[i]*x[j]])
    return 4*value
  }))
  const {min,max}=optimize(A,low,high)
  const h=sum(contributions.map(a=>a[2]))
  const outside=x.some((v,i)=>v<low[i]-1e-12 || v>high[i]+1e-12)
  return {min,max,h,x,total,outside,contributions,rows:[
    ['入力組成の混合エンタルピー',h,'kJ/mol'],
    ['範囲内の最小値',min.h,'kJ/mol'],['範囲内の最大値',max.h,'kJ/mol']
  ]}
}
