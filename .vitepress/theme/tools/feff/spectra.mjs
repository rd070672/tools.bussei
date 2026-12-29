// FEFF 10 xmu.dat: omega, E-EF, k, mu, mu0, chi. Use column 1 for
// ensemble averages. Per-site alignment would erase chemical shifts.
const values=line=>line.trim().replace(/[Dd]([+-]?\d+)/g,'e$1').split(/\s+/).map(Number)
export function table(text,n){
 const rows=[]
 for(const line of text.trim().split(/\r?\n/)){
  if(!line.trim()||/^\s*[#!%]/.test(line))continue
  const row=values(line)
  if(row.length<n||!row.slice(0,n).every(Number.isFinite)||rows.length&&row[0]<=rows.at(-1)[0])throw Error('データ列または軸の昇順を確認してください。')
  rows.push(row.slice(0,n))
 }
 if(rows.length<2)throw Error('データ点が不足しています。')
 return rows
}
export function pathData(text){
 const lines=text.trim().split(/\r?\n/),i=lines.findIndex(l=>l.includes('nleg, deg, reff'))
 if(i<0)throw Error('経路ヘッダーがありません。')
 const [legs,deg,r]=values(lines[i])
 if(!Number.isInteger(legs)||legs<2||legs>20||!(r>0)||!Number.isFinite(deg))throw Error('散乱経路を確認してください。')
 const vertices=lines.slice(i+2,i+2+legs).map(l=>{
  const a=l.trim().split(/\s+/),v=a.slice(0,3).map(Number)
  if(!a[5]||!v.every(Number.isFinite))throw Error('経路の原子座標を確認してください。')
  return {s:a[5],v}
 })
 const rows=table(lines.slice(i+3+legs).join('\n'),7).map(([k,phc,mag,ph,red,lambda,rep])=>[k,phc+ph,mag*red,lambda,rep])
 return {legs,deg,r,vertices,rows}
}
function bracket(rows,x){
 if(x<rows[0][0]-1e-8||x>rows.at(-1)[0]+1e-8)return null
 let l=0,h=rows.length-1
 while(h-l>1){const m=(l+h)>>1;if(rows[m][0]>x)h=m;else l=m}
 return [rows[l],rows[h],(x-rows[l][0])/(rows[h][0]-rows[l][0])]
}
function interp(rows,x,col){
 const pair=bracket(rows,x)
 if(!pair)return NaN
 const [a,b,t]=pair
 return a[col]+t*(b[col]-a[col])
}
export function meanCurve(sets,column){
 const total=sets.reduce((s,a)=>s+a.weight,0)
 const out=[]
 for(const [x] of sets[0].rows){
  const y=sets.reduce((s,a)=>s+a.weight*interp(a.rows,x,column),0)/total
  if(Number.isFinite(y))out.push([x,y])
 }
 if(out.length<2)throw Error('共通のエネルギー範囲がありません。')
 return out
}
export const initial={s02:1,sigma2:0,dr:0,e0:0,power:2,kmin:3,kmax:15,window:'hann',shift:0,axis:'relative'}
export function contribution(path,k,{s02,sigma2,dr,e0}){
 // Larch FeffPath, linear interpolation, real energy correction, C3=C4=0.
 const q=Math.sqrt(k*k-e0/3.809982116)
 if(!(q>0))return NaN
 const pair=bracket(path.rows,q)
 if(!pair)return NaN
 const [a,b,t]=pair,at=j=>a[j]+t*(b[j]-a[j])
 const phase=at(1),amp=at(2),u=1/at(3),v=at(4),r=path.r,d=dr-2*sigma2/r
 const damp=Math.exp(-2*r*u-2*sigma2*(v*v-u*u)-2*u*d)
 return path.deg*s02*amp*damp*Math.sin(2*q*r+phase+2*v*d-4*sigma2*v*u)/(q*(r+dr)**2)
}
export function transform(rows,window){
 const n=rows.length
 if(n<3)throw Error('FT 範囲を広げてください。')
 const dk=rows[1][0]-rows[0][0]
 if(rows.some(([k],i)=>Math.abs(k-rows[0][0]-i*dk)>1e-5))throw Error('FT には等間隔の k が必要です。')
 const weights=rows.map(([k,v],i)=>[k,v*(window==='hann'?Math.sin(Math.PI*i/(n-1))**2:1)*dk/Math.sqrt(Math.PI)])
 return Array.from({length:401},(_,i)=>{
  const r=i*.02
  let re=0,im=0
  for(const [k,y] of weights){re+=y*Math.cos(2*k*r);im-=y*Math.sin(2*k*r)}
  return [r,Math.hypot(re,im),re,im]
 })
}
export const omitted=sites=>new Set(sites.flatMap(s=>s.paths.filter(t=>!t.used).map(t=>t.key)))
export function calculate(sites,p,excluded=omitted(sites),focus=''){
 if(!sites.length)throw Error('サイトを選択してください。')
 if(![p.e0,p.dr,p.s02,p.sigma2,p.shift,p.kmin,p.kmax,p.power].every(Number.isFinite)||p.sigma2<0||p.sigma2>.1||p.s02<0||p.s02>2||Math.abs(p.dr)>.5||Math.abs(p.e0)>30||!(p.kmin>=1&&p.kmax>p.kmin))throw Error('補正値または FT 範囲を確認してください。')
 const sum=sites.reduce((s,a)=>s+a.weight,0)
 const paths=sites.flatMap(a=>a.paths.filter(path=>!excluded.has(path.key)).map(path=>[path,a.weight/sum]))
 const curve=(name,col)=>meanCurve(sites.map(a=>({weight:a.weight,rows:a[name]})),col)
 const near=curve('near',3),far=curve('far',3),ref=curve('near',1)
 const ef=ref[0][0]-ref[0][1],offset=p.axis==='relative'?-ef:p.shift
 const energy=rows=>rows.map(([x,y])=>[x+offset,y])
 const raw=curve('chi',1)
 const oscillations=[],selected=[],ftRows=[]
 for(const [k] of raw){
  if(k<1)continue
  let y=0,one=0
  for(const [path,w] of paths){
   const v=contribution(path,k,p)*w
   y+=v
   if(path.key===focus)one=v
  }
  if(!Number.isFinite(y))continue
  const weighted=y*k**p.power
  oscillations.push([k,weighted,y])
  selected.push([k,one*k**p.power])
  if(k>=p.kmin&&k<=p.kmax)ftRows.push([k,weighted])
 }
 if(!ftRows.length||ftRows[0][0]-p.kmin>.051||p.kmax-ftRows.at(-1)[0]>.051)throw Error('補正後の有効な k 範囲内で FT の上下限を指定してください。')
 const derivative=near.slice(1,-1).map(([x],i)=>[x+offset,(near[i+2][1]-near[i][1])/(near[i+2][0]-near[i][0])])
 const start=Math.max(...sites.map(s=>s.far.find(row=>row[2]>=3)?.[0]??Infinity))
 return {ef,near:energy(near),far:energy(far.filter(([x])=>x>=start)),derivative,oscillations,selected,
  raw:raw.filter(([k])=>k>=1).map(([k,y])=>[k,y*k**p.power]),ft:transform(ftRows,p.window),count:paths.length}
}
