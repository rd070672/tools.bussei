import {visitPairs} from './neighbors.mjs'
import {kb,conversion,ionic} from './presets.mjs'
import {pairParameters,pairValue} from './forces.mjs'
export const names={
 temperature:'温度 (K)',target:'目標温度 (K)',substrate:'基板温度 (K)',
 pressure:'圧力 (GPa)',volume:'体積 (Å³)',
 kinetic:'運動エネルギー (eV/原子)',potential:'位置エネルギー (eV/原子)',
 total:'全エネルギー (eV/原子)',msd:'平均二乗変位 (Å²)',
 acceptance:'体積変更の採択率 (%)',stress:'公称応力 (GPa)',strain:'ひずみ',
 travelY:'y 方向の駆動変位 (Å)',normalForce:'上側に働く垂直力 (nN)',
 travel:'x 方向の駆動変位 (Å)',upper:'上側表面の平均変位 (Å)',lower:'下側表面の平均変位 (Å)',slip:'表面間の相対変位 (Å)',
 gripTop:'上端の最近接対残存率 (%)',gripBottom:'下端の最近接対残存率 (%)',
 advance:'き裂進展量の推定値 (Å)',force:'滑り方向の駆動力 (nN)',like:'同種近接対の割合 (%)'
}
const plane={pressure:'面内圧力 (N/m)',volume:'面積 (Å²)',stress:'公称応力 (N/m)'}
export function name(k,d){return d===2&&plane[k]||names[k]}
export function speedDistribution(frame,p,meta){
 const moving=(_,i)=>meta.groups[i]!==1&&meta.groups[i]!==2
 const speeds=frame.speed.filter(moving),masses=meta.masses.filter(moving)
 const count=24,top=Math.max(1,...speeds)*1.01,ds=top/count,rows=[],theory=[]
 const bins=Array(count).fill(0)
 for(const v of speeds)bins[Math.floor(v/ds)]++
 for(let j=0;j<count;j++){
  const v=(j+.5)*ds
  rows.push([v,100*bins[j]/speeds.length])
  let sum=0
  if(frame.stats.temperature>0)for(const m of masses){
   const variance=conversion*kb*frame.stats.temperature/m*1e10
   sum+=(p.dim===3?Math.sqrt(2/Math.PI/variance)*v:1)*v/variance*Math.exp(-v*v/(2*variance))
  }
  theory.push([v,100*ds*sum/speeds.length])
 }
 return {rows,theory}
}
export function potentialCurve(p,which){
 const pair=pairParameters(p)[which]
 const start=(ionic(p.potential) ? .76 : .96)*pair.sigma
 return Array.from({length:90},(_,i)=>{
  const r=start+i*(pair.cut-start)/89
  return [r,pairValue(r,pair)[0]]
 })
}
export const extendedRdf=(frame,meta,p)=>p.potential==='dpa'&&Math.min(...frame.L)<3*meta.spacing
export function radial(frame,meta,p){
 const n=meta.types.length,{L,r}=frame,d=p.dim,bins=54
 const images=extendedRdf(frame,meta,p)
 const limit=images?1.5*meta.spacing:meta.periodic?Math.min(...L.slice(0,d))/2:meta.spacing*3
 const dr=limit/bins,count=Array(bins).fill(0)
 function record(d2){
  const b=Math.floor(Math.sqrt(d2)/dr)
  if(b<bins)count[b]++
 }
 if(images){
  // For tiny periodic DPA cells the first shell can lie beyond half
  // the shortest side. Count all images, omitting only the atom itself.
  const [a,b,c]=L
  const wrapped=r.map((x,i)=>x%L[i%3])
  for(let i=0;i<r.length;i+=3)for(let j=0;j<=i;j+=3){
   const dx=wrapped[i]-wrapped[j],dy=wrapped[i+1]-wrapped[j+1],dz=wrapped[i+2]-wrapped[j+2]
   for(let u=Math.ceil((dx-limit)/a);u<=(dx+limit)/a;u++)
    for(let v=Math.ceil((dy-limit)/b);v<=(dy+limit)/b;v++)
     for(let w=Math.ceil((dz-limit)/c);w<=(dz+limit)/c;w++){
      if(i===j&&!u&&!v&&!w)continue
      const k=Math.floor(Math.hypot(dx-u*a,dy-v*b,dz-w*c)/dr)
      if(k<bins)count[k]+=i===j ? .5 : 1
     }
  }
 }else if(meta.periodic){
  // The RDF extends to half the box. Wrap once instead of dividing
  // coordinates by the box length for each of the N(N-1)/2 pairs.
  const pos=r.map((x,i)=>i%3<d?x-L[i%3]*Math.floor(x/L[i%3]):0)
  for(let i=0;i<pos.length;i+=3)for(let j=0;j<i;j+=3){
   const x=Math.abs(pos[i]-pos[j]),y=Math.abs(pos[i+1]-pos[j+1])
   let sq=Math.min(x,L[0]-x)**2+Math.min(y,L[1]-y)**2
   if(d===3){
    const z=Math.abs(pos[i+2]-pos[j+2])
    sq+=Math.min(z,L[2]-z)**2
   }
   if(sq<limit*limit)record(sq)
  }
 }else visitPairs(r,L,d,false,limit,(i,j,sq)=>record(sq))
 const vol=L.slice(0,d).reduce((s,x)=>s*x,1),c=d===2?Math.PI:4*Math.PI/3
 const pairs=n*(images?n:n-1)/2
 return count.map((v,i)=>[(i+.5)*dr,meta.periodic?v*vol/(pairs*c*dr**d*((i+1)**d-i**d)):v])
}
