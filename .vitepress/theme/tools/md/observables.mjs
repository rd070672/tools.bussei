import {kb,conversion} from './presets.mjs'
import {pairParameters,pairValue} from './forces.mjs'
export const names={
 temperature:'温度 (K)',target:'目標温度 (K)',
 pressure:'圧力 (GPa)',volume:'体積 (Å³)',
 kinetic:'運動エネルギー (eV/原子)',potential:'位置エネルギー (eV/原子)',
 total:'全エネルギー (eV/原子)',msd:'平均二乗変位 (Å²)',
 acceptance:'体積変更の採択率 (%)',stress:'公称応力 (GPa)',strain:'ひずみ',
 left:'高温浴領域 (K)',right:'低温浴領域 (K)',force:'滑り方向の駆動力 (nN)',like:'同種近接対の割合 (%)'
}
const plane={pressure:'面内圧力 (N/m)',volume:'面積 (Å²)',stress:'公称応力 (N/m)'}
export function name(k,d){return d===2&&plane[k]||names[k]}
export function speedDistribution(frame,p,meta){
 const count=24,top=Math.max(1,...frame.speed)*1.01,ds=top/count,rows=[],theory=[]
 const bins=Array(count).fill(0)
 for(const v of frame.speed)bins[Math.floor(v/ds)]++
 for(let j=0;j<count;j++){
  const v=(j+.5)*ds
  rows.push([v,100*bins[j]/frame.speed.length])
  let sum=0
  if(frame.stats.temperature>0)for(const m of meta.masses){
   const variance=conversion*kb*frame.stats.temperature/m*1e10
   sum+=(p.dim===3?Math.sqrt(2/Math.PI/variance)*v:1)*v/variance*Math.exp(-v*v/(2*variance))
  }
  theory.push([v,100*ds*sum/frame.speed.length])
 }
 return {rows,theory}
}
export function potentialCurve(p,which){
 const pair=pairParameters(p)[which]
 return Array.from({length:90},(_,i)=>{
  const r=pair.sigma*(.96+i*(2.5-.96)/89)
  return [r,pairValue(r,pair)[0]]
 })
}
export function radial(frame,meta,p){
 const n=meta.types.length,{L,r}=frame,d=p.dim,bins=54
 const limit=meta.periodic?Math.min(...L.slice(0,d))/2:meta.spacing*3
 const dr=limit/bins,count=Array(bins).fill(0)
 for(let i=0;i<n;i++)for(let j=0;j<i;j++){
  let v=0
  for(let k=0;k<d;k++){
   let x=r[i*3+k]-r[j*3+k]
   if(meta.periodic)x-=L[k]*Math.round(x/L[k])
   v+=x*x
  }
  const b=Math.floor(Math.sqrt(v)/dr)
  if(b<bins)count[b]++
 }
 const vol=L.slice(0,d).reduce((s,x)=>s*x,1),c=d===2?Math.PI:4*Math.PI/3
 return count.map((v,i)=>[(i+.5)*dr,meta.periodic?v*vol/(n*(n-1)/2*c*dr**d*((i+1)**d-i**d)):v])
}
