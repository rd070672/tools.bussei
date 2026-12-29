// FEFF 10 xmu.dat: omega, e (NOT E-EF), k, mu, mu0, chi. Use column 1 for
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
export function measurement(text){
 const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!/^[#!%]/.test(s))
 // Skip one heading row in any language, quoted or not. NaN and Infinity are bad data.
 const first=(lines[0]||'').replace(/^\uFEFF/,'')
 const cells=first.split(first.includes(',')?',':/\s+/).map(s=>s.replaceAll('"','').trim())
 if(/^[a-zA-Z]/.test(first)&&!/^(NaN|Infinity)\b/i.test(first)||first&&!cells.some(s=>!s||/^[+-]?(NaN|Infinity)$/i.test(s)||Number.isFinite(Number(s.replace(/[Dd]([+-]?\d+)$/,'e$1')))))lines.shift()
 else if(lines.length)lines[0]=first
 for(const line of lines){
  const cols=line.includes(',')?line.split(','):line.split(/\s+/)
  if(cols.length!==2||cols.some(x=>!x.trim()))throw Error('欠損のない2列のデータを指定してください。')
 }
 return table(lines.join('\n').replaceAll(',',' '),2)
}
export function pathData(text){
 const lines=text.trim().split(/\r?\n/),i=lines.findIndex(l=>l.includes('nleg, deg, reff'))
 if(i<0)throw Error('経路ヘッダーがありません。')
 const [legs,deg,r]=values(lines[i])
 if(!Number.isInteger(legs)||legs<2||legs>20||!(r>0&&deg>0)||!Number.isFinite(r+deg))throw Error('散乱経路を確認してください。')
 const vertices=lines.slice(i+2,i+2+legs).map(l=>{
  const a=l.trim().split(/\s+/),v=a.slice(0,3).map(Number)
  if(!a[5]||!v.every(Number.isFinite))throw Error('経路の原子座標を確認してください。')
  return {s:a[5],v}
 })
 const rows=table(lines.slice(i+3+legs).join('\n'),7).map(([k,phc,mag,ph,red,lambda,rep])=>[k,phc+ph,mag*red,lambda,rep])
 if(rows.some(row=>!(row[3]>0)||!row.every(Number.isFinite)))throw Error('経路の平均自由行程と振幅を確認してください。')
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
 // Use the union within the common interval so no site's edge is undersampled.
 const mesh=[...new Set(sets.flatMap(a=>a.rows.map(row=>row[0])))].sort((a,b)=>a-b)
 for(const x of mesh){
  const y=sets.reduce((s,a)=>s+a.weight*interp(a.rows,x,column),0)/total
  if(Number.isFinite(y))out.push([x,y])
 }
 if(out.length<2)throw Error('共通のエネルギー範囲がありません。')
 return out
}
// Second-order centered difference for the uneven mesh in xmu.dat.
export function differentiate(rows){
 return rows.slice(1,-1).map(([x,y],i)=>{
  const [a,u]=rows[i],[b,v]=rows[i+2],h=x-a,j=b-x
  return [x,(j*(y-u)/h+h*(v-y)/j)/(h+j)]
 })
}
export function origin(rows){
 const zero=rows.find(row=>Math.abs(row[2])<1e-7)
 if(!zero)throw Error('xmu.dat に k = 0 の基準点がありません。')
 return zero[0]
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
// Same window and k weight as the calculated curve. Null when the measured range is too short.
export function measuredTransform(rows,{kmin,kmax,power,window},dk=.05){
 const n=Math.floor((kmax-kmin)/dk+1e-6)+1
 const data=Array.from({length:Math.max(0,n)},(_,i)=>{
  const k=kmin+i*dk
  return [k,interp(rows,k,1)*k**power]
 })
 return data.length<3||data.some(row=>!Number.isFinite(row[1]))?null:transform(data,window)
}
export const correctionKeys=['s02','sigma2','dr','e0','power','kmin','kmax','window']
export const omitted=sites=>new Set(sites.flatMap(s=>s.paths.filter(t=>!t.used).map(t=>t.key)))
export function calculate(sites,p,excluded=omitted(sites),focus=''){
 if(!sites.length)throw Error('サイトを選択してください。')
 if(![p.e0,p.dr,p.s02,p.sigma2,p.shift,p.kmin,p.kmax,p.power].every(Number.isFinite)||p.sigma2<0||p.sigma2>.1||p.s02<0||p.s02>2||Math.abs(p.dr)>.5||Math.abs(p.e0)>30||!(p.kmin>=1&&p.kmax>p.kmin))throw Error('補正値または FT 範囲を確認してください。')
 const sum=sites.reduce((s,a)=>s+a.weight,0)
 const all=sites.flatMap(a=>a.paths.map(path=>[path,a.weight/sum]))
 const paths=all.filter(([path])=>!excluded.has(path.key))
 const focused=all.find(([path])=>path.key===focus)
 const curve=(name,col)=>meanCurve(sites.map(a=>({weight:a.weight,rows:a[name]})),col)
 const near=curve('near',3),far=curve('far',3)
 const ef=sites.reduce((s,a)=>s+a.weight*origin(a.near),0)/sum,offset=p.axis==='relative'?-ef:p.shift
 const energy=rows=>rows.map(([x,y])=>[x+offset,y])
 const raw=curve('chi',1)
 const oscillations=[],selected=[],ftRows=[]
 for(const [k] of raw){
  if(k<1)continue
  let y=0
  for(const [path,w] of paths){
   y+=contribution(path,k,p)*w
  }
  if(!Number.isFinite(y))continue
  const weighted=y*k**p.power
  oscillations.push([k,weighted,y])
  if(focused){
   const one=contribution(focused[0],k,p)*focused[1]
   if(Number.isFinite(one))selected.push([k,one*k**p.power])
  }
  if(k>=p.kmin&&k<=p.kmax)ftRows.push([k,weighted])
 }
 const bounds=oscillations.length?[oscillations[0][0],oscillations.at(-1)[0]]:null
 const ftError=!bounds||p.kmin<bounds[0]||p.kmax>bounds[1]
  ?'FT の上下限を補正後の有効範囲'+(bounds?'（'+bounds.join('～')+' Å⁻¹）':'')+'内で指定してください。'
  :ftRows.length<3?'FT 範囲を広げてください。':''
 const derivative=energy(meanCurve(sites.map(a=>({weight:a.weight,rows:differentiate(a.near.map(row=>[row[0],row[3]]))})),1))
 const start=Math.max(...sites.map(s=>s.far.find(row=>row[2]>=3)?.[0]??Infinity))
 return {ef,near:energy(near),far:energy(far.filter(([x])=>x>=start)),derivative,oscillations,selected,
  raw:raw.filter(([k])=>k>=1).map(([k,y])=>[k,y*k**p.power]),ftError,ft:ftError?[]:transform(ftRows,p.window),count:paths.length}
}
