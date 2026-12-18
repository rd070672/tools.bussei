import { dioxides } from './oxides.mjs'
import { standard, add, sub, scale, cart, cross, dot, unit, norm, fraction, basis, cell } from './cell.mjs'

// Representative room-temperature lattice constants (Å). See the page for sources.
export const materials = [
  ['MgO','岩塩',4.212], ['SrTiO3','ペロブスカイト',3.905], ['NaCl','岩塩',5.640],
  ['GaAs','閃亜鉛鉱',5.6533], ['ZnS','閃亜鉛鉱',5.409], ['Si','ダイヤモンド',5.431],
  ['Ge','ダイヤモンド',5.658], ['Fe','bcc',2.8665], ['Cr','bcc',2.885],
  ['Mo','bcc',3.147], ['W','bcc',3.165], ['Cu','fcc',3.615], ['Ni','fcc',3.524],
  ['Ag','fcc',4.086], ['Au','fcc',4.078], ['Al','fcc',4.050], ['Pt','fcc',3.924],
  ['Pd','fcc',3.890], ['Co','hcp',2.507,4.069], ['Ti','hcp',2.951,4.684],
  ['Mg','hcp',3.209,5.211]
].map(([name,type,a,c])=>({ name,type,a,c })).concat(dioxides)

// Sort each film group by the atomic number of the metal.
// Mn and MnN use face-centred tetragonal axes.
const lookup=name=>materials.find(m=>m.name===name)
export const filmGroups=[
  ['金属',[
    lookup('Cr'),{name:'Mn',type:'γ・面心正方',a:3.796,c:3.592},
    ...['Fe','Co','Ni','Cu'].map(lookup)
  ]],
  ['二元系',[
    {name:'ScN',type:'岩塩',a:4.440},{name:'TiN',type:'岩塩',a:4.238},
    {name:'VN',type:'岩塩',a:4.137},{name:'MnN',type:'θ・正方晶岩塩',a:4.256,c:4.189},
    {name:'Fe4N',type:'γ′・逆ペロブスカイト',a:3.795},{name:'NiO',type:'岩塩',a:4.177}
  ]],
  ['その他の薄膜',[
    ...['Al','Ti','Pd'].map(lookup),{name:'Ta',type:'bcc',a:3.306},
    lookup('W'),lookup('Pt')
  ]],
  ['単斜晶酸化物',dioxides]
]
export const films=filmGroups.flatMap(([,items])=>items)

const identity=[[1,0,0],[0,1,0],[0,0,1]]
const face=[[0,.5,.5],[.5,0,.5],[.5,.5,0]]
const body=[[-.5,.5,.5],[.5,-.5,.5],[.5,.5,-.5]]
const gcd=(a,b)=>b ? gcd(b,a%b) : Math.abs(a)
const reduceIndex=p=>scale(p,1/p.reduce(gcd,0))
const wrap=x=>Math.abs(x-Math.round(x))<1e-8 ? 0 : x-Math.floor(x)
const degrees=180/Math.PI
const integerRange=n=>Array.from({length:n},(_,i)=>i)

export const planes = m => m.sites ? ['001','010','100','110','111'] : m.type==='hcp' ? ['001','100','110','101','102'] : m.c ? ['001','100','110','101','111'] : ['001','110','111','211','113']
function crystal(m) {
  const {a,c,name,type}=m
  const hex=type==='hcp'
  if (![a,...(c!==undefined?[c]:[])].every(v=>Number.isFinite(v)&&v>=1&&v<=30))
    throw Error('格子定数を 1〜30 Å で指定してください。')
  if(m.sites){
    if(!Number.isFinite(m.b)||m.b<1||m.b>30||!Number.isFinite(c)||!Number.isFinite(m.beta)||m.beta<60||m.beta>120)
      throw Error('格子定数は 1〜30 Å、β は 60〜120° で指定してください。')
    const base=basis([a,m.b,c,90,m.beta,90])
    const model=cell(base,m.sites.map(([s,...p])=>({s,p})),standard[13].ops,name)
    return {p:identity,base,sites:model.atoms.map(({s,p})=>({s,p:cart(base,p)}))}
  }
  const conventional=basis([a,a,c??a,90,90,hex?120:90])
  const p=type==='bcc' ? body : (hex || name==='SrTiO3' || name==='Fe4N') ? identity : face
  const [s,t]=name.match(/[A-Z][a-z]?/g)
  const sites=[[s,0,0,0]]
  if(type==='岩塩'||name==='MnN')sites.push([t,.5,.5,.5])
  if(type==='ダイヤモンド'||type==='閃亜鉛鉱')sites.push([t||s,.25,.25,.25])
  if(name==='Fe4N')sites.push(...face.map(f=>['Fe',...f]),['N',.5,.5,.5])
  if(hex)sites.push([s,2/3,1/3,.5])
  if(name==='SrTiO3')sites.push(['Ti',.5,.5,.5],['O',0,.5,.5],['O',.5,0,.5],['O',.5,.5,0])
  return {p,base:p.map(v=>cart(conventional,v)),sites:sites.map(([s,...f])=>({s,p:cart(conventional,f)}))}
}

// Find a primitive, right-handed oriented cell. In primitive coordinates
// u × v = h and h · w = 1 ensure exactly one primitive bulk cell per repeat.
export function surface(material,hkl) {
  if(!planes(material).includes(hkl))throw Error('結晶面を選択してください。')
  const {p,base,sites}=crystal(material)
  const h=reduceIndex(p.map(v=>Math.round(2*dot(v,[...hkl].map(Number)))))
  const uv=[],stack=[]
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
    const f=[i,j,k], d=dot(h,f)
    if((!i&&!j&&!k)||(d!==0&&d!==1))continue
    const r=cart(base,f)
    ;(d===0 ? uv : stack).push({f,r,length:norm(r)})
  }
  const shortest=(a,b)=>a.length-b.length
  // Break equal-length ties in favour of positive conventional directions.
  uv.sort((a,b)=>Math.abs(shortest(a,b))>1e-9 ? shortest(a,b) :
    b.r[0]-a.r[0]||b.r[1]-a.r[1]||b.r[2]-a.r[2])
  const u=uv[0]
  const v=uv.find(q=>cross(u.f,q.f).every((x,i)=>x===h[i]))
  const w=stack.sort(shortest)[0]
  if(!v||!w)throw Error('面内の並進ベクトルを決定できません。')
  const z=unit(cross(u.r,v.r)), x=unit(u.r), y=cross(z,x)
  const project=r=>[dot(r,x),dot(r,y),dot(r,z)]
  const vectors=[u.r,v.r,w.r]
  const points=sites.map(a=>({s:a.s,p:fraction(vectors,a.p).map(wrap)}))
  const levels=[...new Set(points.map(a=>+a.p[2].toFixed(9)))].sort((a,b)=>a-b)
  return {material,hkl,points,levels,local:vectors.map(project),uvw:[u,v].map(a=>cart(p,a.f))}
}

function net(surface,u,v) {
  const map=p=>add(scale(surface.local[0],p[0]),scale(surface.local[1],p[1]))
  const a=map(u),b=map(v)
  const x=norm(a), l=norm(b), t=dot(a,b)/x, y=norm(cross(a,b))/x
  return {surface,u,v,x,l,t,y,angle:Math.atan2(y,t)*degrees,area:x*y,n:u[0]*v[1]-v[0]*u[1]}
}
export function direction(grid,p) {
  const [a,b]=grid.surface.uvw
  const idx=reduceIndex(add(scale(a,p[0]),scale(b,p[1])).map(v=>Math.round(v*2)))
  return '['+idx.map(Math.round).join(' ')+']'
}

// Enumerate 2D sublattices in Hermite normal form, then Gauss-reduce each basis.
function nets(s,limit,film) {
  const result=[]
  for(let a=1;a<=limit;a++)for(let b=1;b*a<=limit;b++)for(let k=0;k<a;k++){
    let u=[a,0],v=[k,b]
    for(;;){
      const g=net(s,u,v)
      if(g.l<g.x-1e-9){[u,v]=[v,scale(u,-1)];continue}
      if(Math.abs(g.t)<=g.x/2+1e-9){result.push(g);break}
      v=sub(v,scale(u,Math.round(g.t/g.x)))
    }
    if(film)for(const [r,t] of [[u,v],[v,scale(u,-1)]]){
      if(r===v)result.push(net(s,r,t))
      for(const sign of [-1,1]){
        result.push(net(s,r,add(t,scale(r,sign))))
        result.push(net(s,add(r,scale(t,sign)),t))
      }
    }
  }
  return result
}

// Singular values of S * inverse(F), with u along x and +v on the y-positive side.
// This includes angle mismatch and is invariant to a rigid in-plane rotation.
function match(substrates,films) {
  let best=Infinity, winner
  for(const s of substrates)for(const f of films){
    if(Math.abs(Math.sqrt(s.area/f.area)-1)>best+1e-10)continue
    const a=s.x/f.x, d=s.y/f.y, b=(s.t-a*f.t)/f.y
    const sum=Math.hypot(a+d,b), diff=Math.hypot(a-d,b)
    const high=(sum+diff)/2-1, low=(sum-diff)/2-1
    const score=Math.max(Math.abs(high),Math.abs(low))
    if(score>best+1e-10 || (Math.abs(score-best)<1e-10 && s.area>=winner.s.area-1e-9))continue
    winner={s,f,score,high,low,mu:f.x/s.x-1,mv:f.l/s.l-1,angle:f.angle-s.angle}
    best=score
  }
  return winner
}
export function compare(sub,film,limit) {
  if(!Number.isInteger(limit)||limit<1||limit>12)throw Error('面積倍率の上限は 1〜12 です。')
  const sets=(m,film)=>planes(m).map(h=>nets(surface(m,h),limit,film))
  const a=sets(sub,false), b=sets(film,true)
  return a.flatMap(ss=>b.map(ff=>match(ss,ff)))
    .sort((x,y)=>Math.abs(x.score-y.score)<1e-10 ? x.s.area-y.s.area : x.score-y.score)
}

export function terminations(g) {
  const {levels,points}=g.surface
  return levels.map((z,i)=>[...new Set(points.filter(a=>Math.abs(a.p[2]-z)<1e-8).map(a=>a.s))].join('・')+' ('+(i+1)+')')
}

// List representatives of Z² modulo the chosen superlattice.
export function translations(g) {
  const {u,v,n}=g
  const points=[]
  for(let i=0;i<n && points.length<n;i++)for(let j=0;j<n && points.length<n;j++){
    const p=[wrap((v[1]*i-v[0]*j)/n),wrap((u[0]*j-u[1]*i)/n)]
    if(!points.some(r=>norm(sub(r,p))<1e-8))points.push(p)
  }
  return points
}
function slab(g,count,termination,top) {
  const {points,levels,local}=g.surface
  const phase=levels[termination]
  if(phase===undefined)throw Error('終端面を指定してください。')
  const vectors=[[g.x,0,0],[g.t,g.y,0],[0,0,1]]
  const shifts=translations(g), atoms=[]
  for(const {s,p} of points)for(const i of integerRange(count)){
    const dz=top ? -wrap(phase-p[2])-i : wrap(p[2]-phase)+i
    const pos=cart(local,[p[0],p[1],phase+dz])
    const ax=unit(add(scale(local[0],g.u[0]),scale(local[1],g.u[1])))
    const r=fraction(vectors,[dot(pos,ax),pos[1]*ax[0]-pos[0]*ax[1],dz*local[2][2]])
    for(const t of shifts)atoms.push({s,p:[wrap(r[0]+t[0]),wrap(r[1]+t[1]),r[2]]})
  }
  return atoms
}
function nearest(base,a,b) {
  let min=Infinity, pair
  for(const x of a)for(const y of b){
    const [u,v,w]=sub(y.p,x.p)
    if(Math.abs(w)*base[2][2]>=min)continue
    for(let j=Math.round(v)-1;j<=Math.round(v)+1;j++){
      const i=Math.round(u+(v-j)*base[1][0]/base[0][0])
      const d=norm(cart(base,[u-i,v-j,w]))
      if(d<min){min=d;pair=x.s+'–'+y.s}
    }
  }
  return {min,pair}
}
export function join({s,f}, {ns,nf,ts,tf,gap,vacuum,du,dv}) {
  if(![ns,nf].every(x=>Number.isInteger(x)&&x>=1&&x<=24))throw Error('積層周期数は 1〜24 の整数で指定してください。')
  if(!(gap>=.5&&gap<=15&&vacuum>=5&&vacuum<=100&&[du,dv].every(x=>Math.abs(x)<=1)))
    throw Error('面間隔は 0.5〜15 Å、真空幅は 5〜100 Å、面内移動は −1〜1 で指定してください。')
  const sub=slab(s,ns,ts,true), film=slab(f,nf,tf,false)
  const slabS=-Math.min(...sub.map(a=>a.p[2])),slabF=Math.max(...film.map(a=>a.p[2]))
  const c=slabS+gap+slabF+vacuum
  const base=[[s.x,0,0],[s.t,s.y,0],[0,0,c]]
  const offset=vacuum/2+slabS
  for(const a of sub)a.p[2]=(a.p[2]+offset)/c
  for(const a of film)a.p=[wrap(a.p[0]+du),wrap(a.p[1]+dv),(a.p[2]+gap+offset)/c]
  const model=atoms=>{
    const m=cell(base,atoms,null,'界面')
    if(m.atoms.length!==atoms.length)throw Error('原子位置が重なっています。格子と積層条件を確認してください。')
    return m
  }
  return {combined:model(sub.concat(film)),substrate:model(sub),film:model(film),
    slabS,slabF,offset, ...nearest(base,sub,film)}
}
export const adhesion=(es,ef,ej,area)=>(es+ef-ej)*16.02176634/area
