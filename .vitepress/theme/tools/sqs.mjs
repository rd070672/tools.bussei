import {cart,dot} from './polytope.mjs'
const o=[0,0,0],fcc=[o,[.5,.5,0],[.5,0,.5],[0,.5,.5]]
export const lattices={
 fcc:['面心立方（FCC）',fcc],
 bcc:['体心立方（BCC）',[o,[.5,.5,.5]]],
 hcp:['六方最密（HCP）',[o,[2/3,1/3,.5]]],
 sc:['単純立方（SC）',[o]],
 diamond:['ダイヤモンド型',[...fcc,...fcc.map(p=>p.map(x=>x+.25))]]
}
const symbols=new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '))
export const presets=[
 ['Cu–Ni', 'fcc',3.56,3,'Cu Ni','50 50'],
 ['Fe–Cr','bcc',2.87,4,'Fe Cr','75 25'],
 ['Co–Cr–Fe–Mn–Ni','fcc',3.59,5,'Co Cr Fe Mn Ni','20 20 20 20 20'],
 ['Mg–Zn','hcp',3.21,4,'Mg Zn','87.5 12.5'],
 ['Si–Ge','diamond',5.54,2,'Si Ge','50 50']
]
export function init(i=0){
 const [,kind,a,r,elements,parts]=presets[i]
 return {kind,a,ratio:Math.sqrt(8/3),nx:r,ny:r,nz:r,elements,parts,seed:42,method:'anneal',steps:8000,shells:3,weight:'near'}
}
const split=s=>s.trim().split(/[\s,，、]+/)
const requireValue=(ok,message)=>{if(!ok)throw Error(message)}
export function configuration(p){
 const {kind,a,ratio,nx,ny,nz}=p
 const tiles=[nx,ny,nz],base=lattices[kind]?.[1]
 requireValue(base&&tiles.every(n=>Number.isInteger(n)&&n>=1&&n<=16),'繰り返し数は各方向1～16の整数を指定してください。')
 const n=base.length*nx*ny*nz
 requireValue(n>=4&&n<=1024,'合計4～1,024原子に収まるよう、繰り返し数を変更してください。')
 requireValue(a>=.5&&a<=30&&(kind!=='hcp'||ratio>=1.4&&ratio<=2),'格子定数は0.5～30 Å、六方晶の c/a は1.4～2です。')
 const basis=kind==='hcp'?[[a,0,0],[-a/2,a*Math.sqrt(3)/2,0],[0,0,a*ratio]]:[[a,0,0],[0,a,0],[0,0,a]]
 const cell=basis.map((r,i)=>r.map(x=>x*tiles[i]))
 const names=split(p.elements),parts=split(p.parts).map(Number),m=names.length
 requireValue(m>=2&&m<=8&&new Set(names).size===m&&names.every(h=>symbols.has(h)),'異なる元素記号を半角スペースで区切り、2～8種類指定してください。')
 requireValue(parts.length===m&&parts.every(x=>x>0&&x<=10000),'元素ごとに正の組成比を同じ順で指定してください。')
 const total=parts.reduce((a,b)=>a+b,0),exact=parts.map(x=>n*x/total)
 const counts=exact.map(Math.floor)
 const order=counts.map((_,i)=>i).sort((i,j)=>(exact[j]-counts[j])-(exact[i]-counts[i]))
 const left=n-counts.reduce((a,b)=>a+b,0)
 for(let i=0;i<left;i++)counts[order[i]]++
 requireValue(counts.every(x=>x>0),'原子数が0になる元素があります。セルを大きくするか組成比を変えてください。')
 requireValue(Number.isInteger(p.seed)&&p.seed>=1&&p.seed<=100,'シード値は1～100の整数です。')
 requireValue(Number.isInteger(p.steps)&&p.steps>=1&&p.steps<=50000,'試行数は1～50,000回の整数です。')
 requireValue(p.method!=='sample'||p.steps<=2000,'独立なランダム配置の比較は2,000回までです。')
 requireValue(Number.isInteger(p.shells)&&p.shells>=1&&p.shells<=6,'第1～6近接の範囲を指定してください。')
 const pos=[]
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)
  for(const site of base)pos.push(site.map((v,i)=>(v+[x,y,z][i])/tiles[i]))
 return {n,m,names,parts,counts,exact,tiles,base,basis,cell,pos,fractions:counts.map(x=>x/n)}
}
// Build translation orbits in the infinite lattice, then map them to the periodic cell.
// Multiple images of a neighbor remain separate bonds.
export function neighbors(g,p){
 const [nx,ny,nz]=g.tiles,B=g.base.length
 const offsets=g.base.map(origin=>{
  const list=[]
  for(let z=-3;z<=3;z++)for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)for(let b=0;b<B;b++){
   const vec=cart(g.basis,g.base[b].map((t,i)=>t-origin[i]+[x,y,z][i]))
   const d=Math.sqrt(dot(vec,vec))
   if(d>1e-8)list.push({x,y,z,b,d})
  }
  const shells=[]
  for(const a of list.sort((a,b)=>a.d-b.d)){
   if(!shells.length||a.d-shells.at(-1)[0].d>1e-6*p.a)shells.push([])
   if(shells.length>p.shells)break
   shells.at(-1).push(a)
  }
  return shells
 })
 const result=[]
 for(let s=0;s<p.shells;s++){
  const zc=offsets[0][s].length,d=offsets[0][s][0].d
  const adj=new Uint16Array(zc*g.n)
  let repeated=false
  for(let i=0;i<g.n;i++){
   const cell=Math.floor(i/B),x=cell%nx,y=Math.floor(cell/nx)%ny,z=Math.floor(cell/(nx*ny))
   const list=offsets[i%B][s]
   requireValue(list.length===zc,'等価な近接殻を作成できません。格子定数を確認してください。')
   const unique=new Set()
   for(let j=0;j<zc;j++){
    const v=list[j],wrap=(x,n)=>(x+3*n)%n
    const other=B*(wrap(x+v.x,nx)+nx*(wrap(y+v.y,ny)+ny*wrap(z+v.z,nz)))+v.b
    requireValue(other!==i,'第'+(s+1)+'近接に自分の周期像が含まれます。繰り返し数を増やすか、近接殻数を減らしてください。')
    adj[i*zc+j]=other;unique.add(other)
   }
   if(unique.size<zc)repeated=true
  }
  result.push({d,zc,adj,repeated,w:p.weight==='near'?1/(s+1):1})
 }
 return result
}
export function countsByShell(g,links,atoms){
 return links.map(({zc,adj})=>{
  const C=new Int32Array(g.m*g.m)
  for(let i=0;i<g.n;i++)for(let j=i*zc;j<(i+1)*zc;j++)C[atoms[i]*g.m+atoms[adj[j]]]++
  return C
 })
}
export function swap(g,links,C,a,i,j){
 const v=a[i],u=a[j],m=g.m
 for(let s=0;s<links.length;s++){
  const {adj,zc}=links[s],c=C[s]
  for(let l=0;l<zc;l++){
   const x=adj[i*zc+l],y=adj[j*zc+l]
   if(x!==j){
    const t=a[x]
    c[v*m+t]--;c[t*m+v]--;c[u*m+t]++;c[t*m+u]++
   }
   if(y!==i){
    const t=a[y]
    c[u*m+t]--;c[t*m+u]--;c[v*m+t]++;c[t*m+v]++
   }
  }
 }
 a[i]=u;a[j]=v
}
export function evaluate(g,links,C,details=true){
 const {n,m,fractions:x}=g
 let value=0,weights=0
 const shells=[]
 for(let s=0;s<links.length;s++){
  const {d,zc,w,repeated}=links[s],total=n*zc
  let error=0
  const pairs=details?[]:null
  for(let i=0;i<m;i++)for(let j=i;j<m;j++){
   const obs=C[s][i*m+j]/total,ideal=x[i]*x[j],factor=i===j?1:2
   error+=factor*(obs-ideal)**2/ideal
   if(details)pairs.push({i,j,observed:obs*factor,target:ideal*factor,alpha:1-obs/ideal})
  }
  value+=w*error/(m-1);weights+=w
  if(details)shells.push({s,d,zc,w,repeated,pairs,rms:Math.sqrt(error/(m-1))})
 }
 return details?{error:Math.sqrt(value/weights),shells}:value/weights
}
export function random(seed){
 let t=seed>>>0
 return ()=>{
  t=(t+0x6d2b79f5)>>>0
  let v=Math.imul(t^(t>>>15),1|t)
  v^=v+Math.imul(v^(v>>>7),61|v)
  return ((v^(v>>>14))>>>0)/4294967296
 }
}
export function shuffle(g,rng){
 const a=Uint8Array.from(g.counts.flatMap((n,i)=>Array(n).fill(i)))
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1)),v=a[j];a[j]=a[i];a[i]=v
 }
 return a
}

export function prepare(p,text=''){
 const g=configuration(p),links=neighbors(g,p)
 const atoms=text.trim()?parsePoscar(g,text):shuffle(g,random(p.seed))
 return {g,links,atoms,initial:evaluate(g,links,countsByShell(g,links,atoms))}
}

export function search(p,text='',report=()=>{}){
 const {g,links,atoms,initial}=prepare(p,text)
 const score=a=>evaluate(g,links,countsByShell(g,links,a),false)
 const ref=random(p.seed^0xe4876b91)
 const values=Array.from({length:64},()=>Math.sqrt(score(shuffle(g,ref))))
 const mean=values.reduce((a,b)=>a+b,0)/values.length
 const sd=Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/values.length)
 const rng=random(p.seed^0xf31072f9),C=countsByShell(g,links,atoms)
 let energy=evaluate(g,links,C,false),min=energy,best=atoms.slice(),accepted=0,found=0
 const scale=Math.max(1e-12,mean**2/(4*links.length))
 const snapshot=step=>({step,accepted,mean,sd,found,best:best.slice(),error:Math.sqrt(min),current:Math.sqrt(energy),initial:initial.error})
 report(snapshot(0))
 const stride=Math.ceil(p.steps/120)
 for(let step=1;step<=p.steps&&min>1e-28;step++){
  let candidate=atoms
  if(p.method==='sample'){
   candidate=shuffle(g,rng);energy=score(candidate)
  }else{
   const i=Math.floor(g.n*rng())
   let j
   do{j=Math.floor(g.n*rng())}while(atoms[i]===atoms[j])
   swap(g,links,C,atoms,i,j)
   const next=evaluate(g,links,C,false)
   const temp=scale*1e-4**(step/p.steps)
   if(next<=energy||p.method==='anneal'&&rng()<Math.exp((energy-next)/temp)){
    accepted++;energy=next
   }else swap(g,links,C,atoms,i,j)
  }
  if(energy<min){min=energy;best=candidate.slice();found=step}
  if(step%stride===0&&step<p.steps&&min>1e-28)report(snapshot(step))
  if(step===p.steps||min<=1e-28)return snapshot(step)
 }
 return snapshot(0)
}
const row=v=>v.map(x=>Number(x.toFixed(14))).join(' ')
export function poscar(g,atoms){
 const lines=[g.names.join('-')+' | Bussei.jp','1.0',...g.cell.map(row),g.names.join(' '),g.counts.join(' '),'Direct']
 for(let i=0;i<g.m;i++)g.pos.forEach((v,k)=>{if(atoms[k]===i)lines.push(row(v))})
 return lines.join('\n')+'\n'
}
export function rndstr(g){
 const occ=g.names.map((s,i)=>s+'='+g.fractions[i].toPrecision(14)).join(',')
 return [...g.basis.map(row),'1 0 0','0 1 0','0 0 1',...g.base.map(v=>row(v)+' '+occ)].join('\n')+'\n'
}
export function parsePoscar(g,text){
 const lines=text.trim().split(/\r?\n/).map(x=>x.trim())
 const scale=Number(lines[1])
 const ok=lines.length>=8+g.n&&scale>0&&g.cell.every((v,i)=>{
  const a=split(lines[2+i])
  return v.every((x,j)=>Math.abs(x-scale*Number(a[j]))<1e-5)
 })
 requireValue(ok,'セル行列または原子数が一致しません。格子・寸法・繰り返し数をご確認ください。')
 const names=split(lines[5]),counts=split(lines[6]).map(Number)
 requireValue(names.length===g.m&&counts.length===g.m&&g.names.every((s,i)=>counts[names.indexOf(s)]===g.counts[i]),'POSCAR の元素または原子数が指定組成と異なります。')
 const start=/^s/i.test(lines[7])?9:8
 requireValue(/^d/i.test(lines[start-1])&&lines.length>=start+g.n,'元素名と Direct 座標のある POSCAR を指定してください。')
 const a=new Uint8Array(g.n).fill(255)
 let r=start
 names.forEach((s,i)=>{
  for(let k=0;k<counts[i];k++){
   const t=split(lines[r++]).slice(0,3).map(Number)
   const l=g.pos.findIndex(v=>v.every((x,h)=>Math.abs(x-t[h]-Math.round(x-t[h]))<1e-5))
   requireValue(l!==-1&&a[l]===255,'理想格子から外れた座標、または重複した座標があります。')
   a[l]=g.names.indexOf(s)
  }
 })
 return a
}
export function nextSeed(previous,rng=Math.random){
 // Choose uniformly among the other 99 seeds.
 const n=1+Math.floor(99*rng())
 return n>=previous?n+1:n
}
export function pairMeaning({alpha,i,j}){
 const same=i===j
 if(Math.abs(alpha)<.01)return '理想頻度に近い'
 if(alpha<0)return same?'同種が集まる傾向':'異種が隣り合う傾向'
 return same?'同種が離れる傾向':'異種が離れる傾向'
}
