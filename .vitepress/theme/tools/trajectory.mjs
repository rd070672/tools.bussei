import {dot,norm,sub,scale,voronoi} from './polytope.mjs'
const check=(test,msg='座標、列名、原子数を確認してください。')=>{if(!test)throw Error(msg)}
const words=s=>s.trim().split(/\s+/)
const axes=[0,1,2]
export const examples=[
 ['Cu · FCC',3.1,[3.615,3.615,3.615],[3,3,3],[[0,0,0],[.5,.5,0],[0,.5,.5],[.5,0,.5]]],
 ['Fe · BCC',3.45,[2.87,2.87,2.87],[4,4,4],[[0,0,0],[.5,.5,.5]]],
 ['Mg · HCP',3.85,[3.21,3.21*Math.sqrt(3),3.21*Math.sqrt(8/3)],[4,3,3],[[0,0,0],[.5,.5,0],[.5,1/6,.5],[0,2/3,.5]]]
]
export function demo(which){
 const [name,,a,n,basis]=examples[which],L=n.map((v,i)=>v*a[i])
 const xyz=[]
 for(let i=0;i<n[0];i++)for(let j=0;j<n[1];j++)for(let k=0;k<n[2];k++)
 for(const b of basis)xyz.push([i,j,k].map((v,d)=>(v+b[d])*a[d]))
 return Array.from({length:31},(_,t)=>[
  xyz.length,'Lattice="'+[L[0],0,0,0,L[1],0,0,0,L[2]].join(' ')+'" Properties=species:S:1:pos:R:3',
  ...xyz.map((p,i)=>name.slice(0,2)+' '+p.map((v,d)=>(v+.065*Math.sin(t*Math.PI/15)*Math.sin(52*i+4*d+t*.2)).toFixed(14)).join(' '))
 ].join('\n')).join('\n')
}
export function parse(text){
 const lines=text.trim().split(/\r?\n/),frames=[]
 let cur=0,total=0
 function line(){check(cur<lines.length,'ファイルの途中でデータが途切れています。');return lines[cur++].trim()}
 const dump=lines[0].trim()==='ITEM: TIMESTEP'
 while(cur<lines.length){
  if(!lines[cur].trim()){cur++;continue}
  let flags=null,massCol=-1,fixedCol=-1
  let step=frames.length,time,dim=3,sample=false,L=null,origin=[0,0,0],id=-1,type=0,col=[1,2,3],scaled=false,unwrapped=false
  if(dump){
   check(line()==='ITEM: TIMESTEP')
   step=Number(line());check(Number.isFinite(step)&&line()==='ITEM: NUMBER OF ATOMS')
  }
  const n=Number(line())
  check(Number.isInteger(n)&&n>=1&&n<=10400&&(total+=n)<=300000&&frames.length<5000,'1フレーム1～10,400原子、合計30万座標、最大5,000フレームです。')
  if(dump){
   check(/^ITEM: BOX BOUNDS\s+pp\s+pp\s+pp$/.test(line()),'dump は3方向周期境界の直方体セルに対応します。')
   L=axes.map(i=>{
    const b=words(line()).map(Number);check(b.length===2);origin[i]=b[0];return b[1]-b[0]
   })
   const head=line();check(head.startsWith('ITEM: ATOMS '))
   const fields=words(head).slice(2)
   id=fields.indexOf('id');type=fields.indexOf(fields.includes('element')?'element':'type')
   const suffix=['u','su','','s'].find(s=>['x','y','z'].every(a=>fields.includes(a+s)))
   check(type>=0&&id>=0&&suffix!=null,'id・type または element と、x y z、xs ys zs、xu yu zu のいずれかが必要です。')
   scaled=suffix.startsWith('s');unwrapped=suffix.endsWith('u')
   massCol=fields.indexOf('mass')
   if(!unwrapped){
    const indices=['ix','iy','iz'].map(key=>fields.indexOf(key))
    if(indices.some(i=>i>=0)){
     check(indices.every(i=>i>=0),'周期像の番号 ix, iy, iz は3列とも指定してください。')
     flags=indices;unwrapped=true
    }
   }
   col=['x','y','z'].map(a=>fields.indexOf(a+suffix))
  }else{
   const meta=line(),match=meta.match(/Lattice\s*=\s*"([^"]+)"/i)
   if(/Lattice\s*=/i.test(meta)){
    check(match,'Lattice は二重引用符で指定してください。')
    const b=words(match[1]).map(Number)
    check(b.length===9&&b.every((v,i)=>i%4===0||v===0),'直交・軸平行のセルに対応します。')
    L=[b[0],b[4],b[8]]
   }
   if(/pbc\s*=/i.test(meta)){
    if(/pbc\s*=\s*"F\s+F\s+F"/i.test(meta))L=null
    else check(L&&/pbc\s*=\s*"T\s+T\s+T"/i.test(meta),'周期条件は Lattice 付きの T T T または F F F を指定してください。')
   }
   const fields=meta.match(/Properties\s*=\s*"?([^"\s]+)/i)?.[1].split(':')
   if(fields){
    type=-1;col=[]
    let offset=0
    for(let j=0;j<fields.length;j+=3){
     const name=fields[j],width=Number(fields[j+2])
     check(Number.isInteger(width)&&width>0,'Properties の列数を確認してください。')
     if(['species','element','type','Z'].includes(name)&&width===1&&(name!=='Z'||type<0))type=offset
     if(name==='pos'&&width===3)col=axes.map(k=>offset+k)
     if(name==='id'&&width===1)id=offset
     if((name==='mass'||name==='masses')&&width===1)massCol=offset
     if(name==='bussei_fixed'&&width===1)fixedCol=offset
     offset+=width
    }
    check(type>=0&&col.length===3,'拡張XYZには species と pos の列が必要です。')
   }
   sample=/\bsample=GST225_CAM26412\b/.test(meta)
   dim=/\bdim=2\b/.test(meta)?2:3
   step=Number(meta.match(/\bstep=(\d+)\b/i)?.[1]??step)
   const stamp=meta.match(/\btime_(ps|fs)\s*=\s*([^\s]+)/i)
   if(stamp&&Number.isFinite(+stamp[2]))time=+stamp[2]/(stamp[1].toLowerCase()==='fs'?1000:1)
   unwrapped=/\bunwrapped=1\b/.test(meta)
  }
  if(L)check(L.every(x=>x>0&&Number.isFinite(x)),'セルの長さを確認してください。')
  const atoms=Array.from({length:n},(_,i)=>{
   const values=words(line()),key=id<0?i+1:Number(values[id]),el=values[type]
   const r=col.map((j,k)=>scaled?Number(values[j])*L[k]:Number(values[j])-origin[k])
   if(flags)flags.forEach((j,k)=>{
    const image=Number(values[j])
    check(Number.isSafeInteger(image),'周期像の番号は整数で指定してください。')
    r[k]+=image*L[k]
   })
   const mass=massCol<0?null:Number(values[massCol])
   if(massCol>=0)check(Number.isFinite(mass)&&mass>0,'質量を確認してください。')
   check(Number.isSafeInteger(key)&&key>0&&el&&/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,20}$/.test(el)&&r.every(Number.isFinite))
   const atom=mass==null?{key,el,r}:{key,el,r,mass}
   if(fixedCol>=0){
    check(['0','1'].includes(values[fixedCol]),'固定・駆動原子の指定は 0 または 1 です。')
    atom.fixed=values[fixedCol]==='1'
   }
   return atom
  }).sort((a,b)=>a.key-b.key)
  const first=frames[0]
  check(atoms.every((a,i)=>!i||atoms[i-1].key!==a.key),'同じ原子IDが複数あります。')
  if(first)check(n===first.atoms.length&&!!first.L===!!L&&first.dim===dim&&first.sample===sample&&first.unwrapped===unwrapped&&atoms.every((a,i)=>a.key===first.atoms[i].key&&a.el===first.atoms[i].el),'周期条件・原子数・ID・元素が共通のデータを指定してください。')
  frames.push({atoms,L,origin,step,unwrapped,time,dim,sample,coordinates:flags?'ix iy iz':unwrapped?'連続座標':L?'最短変位':'座標差'})
 }
 check(frames.length,'フレームがありません。')
 return frames
}
export const diff=(a,b,L)=>L?a.map((v,i)=>v-b[i]-L[i]*Math.round((v-b[i])/L[i])):sub(a,b)
// Keep the same periodic image when the box stretches. The box origin
// is added only in the laboratory frame, never scaled as a displacement.
export function trackedPosition(frame,prev,L,i,images,relative=false){
 const box=frame.L||L
 return frame.atoms[i].r.map((x,k)=>{
  if(box&&!frame.unwrapped&&prev){
   const before=prev.atoms[i].r[k]/(prev.L||L)[k]
   images[k]-=Math.round(x/box[k]-before)
  }
  const origin=relative?0:(frame.origin?.[k]??0)
  return x+origin+(box?images[k]*box[k]:0)
 })
}
export function displacement(frames,L,reference=0,element='',correction={}){
 const images=frames[0].atoms.map(()=>[0,0,0])
 const track=frames.map((frame,t)=>frame.atoms.map((_,i)=>
  trackedPosition(frame,frames[t-1],L,i,images[i],correction.affine)))
 return frames.map(({atoms,step},t)=>{
  const delta=track[t].map((v,i)=>v.map((x,k)=>{
   const ratio=correction.affine&&frames[t].L?frames[t].L[k]/frames[reference].L[k]:1
   return x-track[reference][i][k]*ratio
  }))
  const included=i=>!correction.moving||!atoms[i].fixed
  if(correction.drift){
   const mean=[0,0,0]
   let mass=0
   for(const [i,v] of delta.entries())if(included(i)){
    const m=atoms[i].mass??1
    mass+=m
    for(let k=0;k<3;k++)mean[k]+=v[k]*m
   }
   if(mass)for(const v of delta)for(let k=0;k<3;k++)v[k]-=mean[k]/mass
  }
  const sq=delta.map(v=>dot(v,v)),sel=sq.filter((_,i)=>included(i)&&(!element||atoms[i].el===element))
  return {step,delta,sq,msd:sel.length?sel.reduce((s,v)=>s+v,0)/sel.length:null}
 })
}
// Recognize the exact bond graphs of the standard CNA signatures.
function signature(common,adj){
 if(common.length<4||common.length>6)return 'other'
 const degree=common.map(k=>common.filter(l=>adj[k].has(l)).length).sort().join('')
 if(degree==='1111')return '421'
 if(degree==='0112')return '422'
 if(/^2+$/.test(degree)){
  const connected=new Set([common[0]])
  for(const v of connected)for(const u of common)if(adj[v].has(u))connected.add(u)
  if(connected.size===common.length)return String(common.length).repeat(3)
 }
 return 'other'
}

function classify(ids,adj,cut){
 const counts={}
 if(ids.length<=24)for(const j of ids){
  const key=signature(ids.filter(k=>adj[j].has(k)),adj)
  counts[key]=(counts[key]||0)+1
 }
 let label='Other'
 if(ids.length===14&&counts[666]===8&&counts[444]===6)label='BCC'
 if(ids.length===12){
  if(counts[421]===12)label='FCC'
  if(counts[421]===6&&counts[422]===6)label='HCP'
  if(counts[555]===12)label='ICO'
 }
 return {label,cut,ids,n421:ids.length<=24?counts[421]||0:null,counts}
}

// Keep the neighbors in the same periodic image relative to the center.
function localGraph(atoms,L,i,ids,cut){
 const adj=[],r=[]
 for(const j of ids){
  adj[j]=new Set()
  r[j]=diff(atoms[j].r,atoms[i].r,L)
  for(const k of ids)if(adj[k]&&k!==j&&norm(sub(r[j],r[k]))<cut){
   adj[j].add(k);adj[k].add(j)
  }
 }
 return adj
}
function fixed(atoms,L,i,adj,cut,include){
 const ids=[...adj[i]].filter(j=>!include||include[j])
 const graph=ids.length<=24&&L&&3*cut>=Math.min(...L)?localGraph(atoms,L,i,ids,cut):adj
 return classify(ids,graph,cut)
}

// Stukowski, Eqs. 6–7. Test the close-packed shell first, then BCC.
// For BCC both shells estimate the same cubic lattice constant.
export function commonNeighbors(atoms,L,adj,cut,element='',adaptive=false){
 const species=new Set(Array.isArray(element)?element:[element])
 const include=atoms.map(a=>!element||species.has(a.el))
 const sites=include.flatMap((ok,i)=>ok?[i]:[])
 const maxSq=L?(Math.min(...L)/2)**2:Infinity
 return atoms.map((a,i)=>{
  if(!include[i])return {label:'Excluded',ids:[],cut:null,n421:null}
  if(!adaptive)return fixed(atoms,L,i,adj,cut,include)
  const nearest=[]
  for(const j of sites)if(i!==j){
   let sq=0
   for(let k=0;k<3;k++){
    let dx=atoms[j].r[k]-a.r[k]
    if(L)dx-=L[k]*Math.round(dx/L[k])
    sq+=dx*dx
   }
   if(sq>=maxSq||nearest.length===14&&sq>=nearest[13].sq)continue
   let k=nearest.length
   while(k&&nearest[k-1].sq>sq)k--
   nearest.splice(k,0,{sq,j})
   if(nearest.length>14)nearest.pop()
  }
  const ids=nearest.slice(0,12).map(v=>v.j)
  if(ids.length<12)return {label:'Other',ids,cut:null,n421:null}
  const mean=(lo,hi)=>nearest.slice(lo,hi).reduce((s,v)=>s+Math.sqrt(v.sq),0)/(hi-lo)
  const factor=(1+Math.SQRT2)/2
  const rc=factor*mean(0,12)
  const packed=classify(ids,localGraph(atoms,L,i,ids,rc),rc)
  if(packed.label!=='Other'||nearest.length<14)return packed
  const bccCut=factor*(2/Math.sqrt(3)*mean(0,8)+mean(8,14))/2
  const both=nearest.map(v=>v.j)
  const bcc=classify(both,localGraph(atoms,L,i,both,bccCut),bccCut)
  return bcc.label==='BCC'?bcc:packed
 })
}
// A continuous diagnostic of the counted bonds, not a phase assignment.
export function fraction421({ids,n421}){
 return ids.length&&n421!=null?n421/ids.length:null
}
export function analyze(atoms,L,cut,a='',b='',dim=3){
 check(cut>0&&Number.isFinite(+cut),'カットオフは正の値を入力してください。')
 check(!L||cut<Math.min(...L.slice(0,dim))/2,'カットオフを最短辺の半分未満に下げてください。')
 const side=L?Math.min(...L.slice(0,dim)):0
 const n=atoms.length,adj=atoms.map(()=>new Set()),bins=120
 const max=L?side/2:2*cut,dr=max/bins
 const hist=Array(bins).fill(0)
 let pairs=0
 const matches=(u,v)=>(!a||u===a)&&(!b||v===b)
 for(let i=0;i<n;i++)for(let j=0;j<i;j++){
  const u=atoms[i],v=atoms[j]
  let sq=0
  for(let k=0;k<3;k++){
   let d=u.r[k]-v.r[k]
   if(L)d-=L[k]*Math.round(d/L[k])
   sq+=d*d
  }
  const r=Math.sqrt(sq)
  check(r>1e-8,'重複する原子があります。セル寸法と座標を確認してください。')
  if(r<cut){
   adj[i].add(j);adj[j].add(i)
   check(adj[i].size<=256&&adj[j].size<=256,'近接原子が256個を超えました。カットオフを小さくしてください。')
  }
  if(matches(u.el,v.el)||matches(v.el,u.el)){
   pairs++
   if(r<max)hist[Math.min(bins-1,Math.floor(r/dr))]++
  }
 }
 const volume=L?.slice(0,dim).reduce((x,y)=>x*y,1)
 const rdf=hist.map((count,i)=>[(i+.5)*dr,L&&pairs?count*volume/(pairs*(dim===2?Math.PI:4*Math.PI/3)*dr**dim*((i+1)**dim-i**dim)):count])
 const labels=atoms.map((_,i)=>dim===2||![12,14].includes(adj[i].size)?"Other":fixed(atoms,L,i,adj,cut).label),coord=adj.map(s=>s.size)
 return {adj,labels,coord,pairs,rdf}
}
export function cellAt(atoms,L,index){
 const vectors=[]
 for(let i=0;i<atoms.length;i++)if(i!==index){
  const d=diff(atoms[i].r,atoms[index].r,L)
  if(!L){vectors.push(d);continue}
  // In the self-image box only the two nearest images along each axis can cut a face.
  for(let mask=0;mask<8;mask++)vectors.push(d.map((v,k)=>v+((mask>>k)&1?(v>=0?-1:1)*L[k]:0)))
 }
 const box=L?scale(L,.5):Array(3).fill(Math.max(1,...vectors.map(norm))*8)
 const cell=voronoi(vectors,box)
 if(!L&&cell.vertices.some(p=>p.some((v,i)=>Math.abs(v)>=box[i]-1e-7)))return null
 const counts={}
 for(const f of cell.faces)counts[f.length]=(counts[f.length]||0)+1
 return {...cell,counts}
}
