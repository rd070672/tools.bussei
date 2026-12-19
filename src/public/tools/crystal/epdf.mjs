import { det, norm, reciprocal } from './cell.mjs'
import { factor } from './diffraction.mjs'

const pi=Math.PI
const cutoff=20, dr=0.01
const taper=r=>r<15?1:(1+Math.cos(pi*(r-15)/5))/2
// Local maxima guide the cursor only. Do not assign chemical bonds from peak heights.
export function maxima(points) {
  let high=0
  const indices=[]
  for(let i=1;i<points.length-1;i++){
    const [r,y]=points[i]
    if(r>=1 && y>0 && y>=points[i-1][1] && y>points[i+1][1]){
      indices.push(i)
      high=Math.max(high,y)
    }
  }
  return indices.filter(i=>points[i][1]>=high*.1)
}
export function parseProfile(text) {
  if(text.length>3000000)throw Error('ファイルを 3 MB 以内にしてください。')
  const result=[]
  let header=true
  for(const raw of text.split(/\r?\n/)){
    const line=raw.split('#')[0].trim()
    if(!line)continue
    const parts=line.split(/\s*[,;]\s*|\s+/)
    if(header && /^[a-zA-Z]/.test(parts[0]) && !/^(NaN|Inf)/i.test(parts[0])){header=false;continue}
    header=false
    const [q,y]=parts.map(Number)
    if(parts.length!==2 || !parts.every(Boolean) || !Number.isFinite(q) || !Number.isFinite(y) || q<0 || q<=result.at(-1)?.[0])
      throw Error('Q が昇順の数値2列を指定してください。重複・欠測も確認します。')
    result.push([q,y])
  }
  if(result.length<10||result.length>50000)throw Error('10〜50,000 点のデータを指定してください。')
  return result
}

export function qGrid(low,high) {
  if(!(low>=0 && high<=30 && high-low>=1))throw Error('Q は 0〜30 Å⁻¹ で、幅を 1 Å⁻¹ 以上にしてください。')
  const n=Math.ceil((high-low)/.025)
  return Array.from({length:n+1},(_,i)=>i===n?high:low+(high-low)*i/n)
}
function species(model) {
  const counts=new Map()
  for(const {s,occ=1} of model.atoms) counts.set(s,(counts.get(s)??0)+occ)
  const total=[...counts.values()].reduce((a,b)=>a+b,0)
  return [...counts].map(([s,n])=>[s,n/total])
}
function weights(composition,q){
  let mean=0,self=0
  const factors=new Map()
  for(const [s,c] of composition){
    const f=factor(s,(q/(2*pi))**2)
    mean+=c*f
    self+=c*f*f
    factors.set(s,f)
  }
  return {mean,self,factors}
}

// A calibrated radial profile, not a single zone-axis spot diagram.
// Intensity input must already have dark, support and inelastic backgrounds removed.
export function experimental(profile,kind,model,low,high,scale) {
  const start=Math.max(low,profile[0][0]),end=Math.min(high,profile.at(-1)[0])
  qGrid(start,end)
  const data=[]
  for(let i=1;i<profile.length;i++){
    const [a,u]=profile[i-1],[b,v]=profile[i]
    if(b<=start||a>=end)continue
    if(b-a>.25)throw Error('Q の間隔が 0.25 Å⁻¹ を超えています。欠測区間を除いてください。')
    const x=Math.max(a,start),y=Math.min(b,end)
    if(!data.length)data.push([x,u+(x-a)*(v-u)/(b-a)])
    data.push([y,u+(y-a)*(v-u)/(b-a)])
  }
  if(data.length<10)throw Error('選択範囲に10点以上必要です。')
  if(kind==='intensity'){
    if(!model?.atoms.length)throw Error('電子散乱因子に使う構造を確認してください。')
    const composition=species(model)
    let xy=0,xx=0
    const values=data.map(([q,y])=>{
      const {mean,self}=weights(composition,q)
      if(q>=end-(end-start)*.2){xy+=self*y;xx+=y*y}
      return [q,y,mean,self]
    })
    const multiplier=scale===''?xy/xx:Number(scale)
    if(!Number.isFinite(multiplier)||multiplier<=0)throw Error('強度の倍率と高 Q 側のバックグラウンドを確認してください。')
    return {points:values.map(([q,y,m,s])=>[q,q*(multiplier*y-s)/(m*m)]),multiplier}
  }
  return {points:data.map(([q,y])=>[q,kind==='S'?q*(y-1):y])}
}

// Ordered pair counts per periodic cell. Bin the distance, not Q, separately
// for every element pair so the electron form factors can vary with Q.
export function pairs({base,atoms}) {
  const limits=reciprocal(base).map(v=>norm(v)*cutoff)
  const n=atoms.length, population=atoms.reduce((sum,a)=>sum+(a.occ??1),0)
  if(!n || n*n*limits.reduce((m,r)=>m*(1+Math.floor(2*r)),1)>16000000)
    throw Error('ePDF の計算量が大きすぎます。原始胞か小さなセルを使ってください。')
  const hist=new Map(), [a,b,c]=base
  for(let i=0;i<n;i++)for(let j=i;j<n;j++){
    const [s,t]=[atoms[i].s,atoms[j].s].sort()
    const key=s+'-'+t
    if(!hist.has(key))hist.set(key,{s,t,bins:new Float64Array(cutoff/dr+1)})
    const bins=hist.get(key).bins
    const [u,v,w]=atoms[j].p.map((x,k)=>x-atoms[i].p[k])
    for(let l=Math.ceil(-limits[0]-u);l<=limits[0]-u;l++)
    for(let m=Math.ceil(-limits[1]-v);m<=limits[1]-v;m++)
    for(let h=Math.ceil(-limits[2]-w);h<=limits[2]-w;h++){
      if(i===j&&!l&&!m&&!h)continue
      const x=u+l,y=v+m,z=w+h
      const r=Math.hypot(x*a[0]+y*b[0]+z*c[0],x*a[1]+y*b[1]+z*c[1],x*a[2]+y*b[2]+z*c[2])
      if(r>=cutoff)continue
      if(r<dr)throw Error('原子間距離が短すぎます。重複や単位を確認してください。')
      const k=Math.floor(r/dr), f=r/dr-k, count=(i===j?1:2)*(atoms[i].occ??1)*(atoms[j].occ??1)/population
      bins[k]+=count*(1-f)
      bins[k+1]+=count*f
    }
  }
  const shells=[]
  for(const {s,t,bins} of hist.values())bins.forEach((count,k)=>{
    if(count>0) shells.push({s,t,r:k*dr,count})
  })
  return {shells,composition:species({atoms}),rho:population/Math.abs(det(base))}
}

// Fourier transform of the excess pair density. Smoothly terminate both the
// lattice and its uniform-density reference between 15 and 20 Å.
export function modelProfile({shells,composition,rho},grid) {
  const size=cutoff/dr+1
  const sin=new Float64Array(size),coeff=new Float64Array(size)
  const byPair=new Map()
  for(let j=1;j<size;j++)coeff[j]=4*pi*rho*dr*(j*dr)*taper(j*dr)
  for(const {s,t,r,count} of shells){
    const key=s+'-'+t
    if(!byPair.has(key))byPair.set(key,{s,t,terms:[]})
    byPair.get(key).terms.push([Math.round(r/dr),count*taper(r)/r])
  }
  if(grid.length*shells.length>12000000)throw Error('原子対が多いため Q の範囲かセルを小さくしてください。')
  return grid.map(q=>{
    let background=0,total=0
    const {mean,factors}=weights(composition,q)
    for(let j=1;j<size;j++){
      sin[j]=Math.sin(q*j*dr)
      background+=coeff[j]*sin[j]
    }
    for(const {s,t,terms} of byPair.values()){
      let sum=0
      for(const [k,w] of terms)sum+=sin[k]*w
      total+=factors.get(s)*factors.get(t)*sum
    }
    return [q,total/(mean*mean)-background]
  })
}

// Trapezoid weights allow nonuniform experimental grids.
export function transform(points,lorch) {
  const max=points.at(-1)[0]
  const terms=points.map(([q,y],i)=>{
    const x=pi*q/max
    const dq=((points[i+1]?.[0]??q)-(points[i-1]?.[0]??q))/2
    return [q,y*dq*2/pi*(lorch && x?Math.sin(x)/x:1)]
  })
  const result=new Float64Array(601)
  for(const [q,w] of terms){
    for(let i=1;i<result.length;i++)result[i]+=w*Math.sin(q*i*.02)
  }
  if(!result.every(Number.isFinite))throw Error('強度の値を確認してください。')
  return Array.from(result,(v,i)=>[i*.02,v])
}
