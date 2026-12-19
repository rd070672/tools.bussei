import { groups } from './groups.mjs'
export { groups }

export const symbols = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ')
export function element(s) {
  const name = s.trim().toLowerCase()
  const symbol = name.charAt(0).toUpperCase() + name.slice(1)
  if (!symbols.includes(symbol)) throw Error('元素記号を確認してください。')
  return symbol
}
export const systems = ['三斜晶系','単斜晶系','斜方晶系','正方晶系','三方晶系','六方晶系','立方晶系']
export const systemOf = n => [2,15,74,142,167,194,230].findIndex(last => n <= last)
export const standard = /* @__PURE__ */ groups.filter((g,i) => i === 0 || groups[i-1].n !== g.n)
export const groupName = g => g.n + '  ' + g.hm + (g.choice ? ' :' + g.choice : '')
export const add = (a,b) => a.map((v,i) => v+b[i])
export const sub = (a,b) => a.map((v,i) => v-b[i])
export const scale = (a,n) => a.map(v => v*n)
export const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0)
export const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u]
export const norm = a => Math.hypot(...a)
export const unit = a => scale(a,1/norm(a))
export const det = ([a,b,c]) => dot(a,cross(b,c))
export const cart = (base,f) => [0,1,2].map(j => base.reduce((s,v,i) => s+v[j]*f[i],0))
export function reciprocal(base) {
  const volume = det(base)
  if (!Number.isFinite(volume) || Math.abs(volume)<1e-8) throw Error('格子ベクトルが一次独立になっていません。')
  return base.map((_,i) => scale(cross(base[(i+1)%3],base[(i+2)%3]),1/volume))
}
export const fraction = (base,p) => reciprocal(base).map(v => dot(p,v))
export function numeric(s) {
  const str = String(s).trim().replace(/−/g,'-').replace(/\(\d+\)(?=([Ee][+-]?\d+)?$)/,'').replace(/[dD]/,'e')
  const f = str.split('/')
  if (f.length > 2 || !f.every(t => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t))) throw Error('数値または分数を確認してください。')
  const n = Number(f[0])/Number(f[1] ?? 1)
  if (!Number.isFinite(n)) throw Error('数値の範囲または分母を確認してください。')
  return n
}
export function basis(params) {
  const [a,b,c,alpha,beta,gamma] = params.map(numeric)
  if (![a,b,c].every(v => v>0) || ![alpha,beta,gamma].every(v => v>0 && v<180)) throw Error('格子長は正、角度は 0° より大きく 180° 未満にしてください。')
  const [A,B,G] = [alpha,beta,gamma].map(v => v*Math.PI/180)
  const x=Math.cos(B), y=(Math.cos(A)-x*Math.cos(G))/Math.sin(G)
  if (1-x*x-y*y<=1e-12) throw Error('この角度の組合せでは立体を作れません。')
  return [[a,0,0],scale([Math.cos(G),Math.sin(G),0],b),scale([x,y,Math.sqrt(1-x*x-y*y)],c)]
}
export function parameters(base) {
  return [...base.map(norm),...base.map((_,i)=>{
    const cos=dot(unit(base[(i+1)%3]),unit(base[(i+2)%3]))
    return Math.acos(Math.min(1,Math.max(-1,cos)))*180/Math.PI
  })]
}

// Fractional positions use a half-open cell. Look up neighboring bins across periodic faces.
const eps = 2e-5
const wrap = x => Math.abs(x-Math.round(x)) < eps ? 0 : x-Math.floor(x)
function indexSites() {
  const map=new Map()
  const bins=50000
  const key=([x,y,z]) => (x*bins+y)*bins+z
  const bin=p=>p.map(x=>Math.floor(wrap(x)*bins))
  return {
    set(a) { map.set(key(bin(a.p)),a) },
    find(p) {
      const q=p.map(wrap), [x,y,z]=bin(q)
      for (let i=x-1;i<=x+1;i++) for(let j=y-1;j<=y+1;j++) for(let k=z-1;k<=z+1;k++) {
        const a=map.get(key([(i+bins)%bins,(j+bins)%bins,(k+bins)%bins]))
        if (a && q.every((s,d)=>Math.abs(s-a.p[d]-Math.round(s-a.p[d]))<eps)) return a
      }
    }
  }
}
export const limit=12000
export function cell(base, sites, ops, name, note='') {
  reciprocal(base)
  if (base.some(v=>norm(v)>1e5 || norm(v)<0.01)) throw Error('格子ベクトルの長さを確認してください。')
  if (!sites.length || sites.length>limit || sites.length*(ops?.length||1)>200000) throw Error('原子数がゼロ、または表示上限を超えています。')
  const atoms=[], index=indexSites()
  function insert(s,p,site,occ=1) {
    if(p.length!==3 || p.some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw Error('原子座標を確認してください。')
    const a={s,p:p.map(wrap)}
    if(site)a.site=site
    if(occ!==1)a.occ=occ
    const old=index.find(a.p)
    if(old && (old.occ??1)!==occ)throw Error('同じ位置に異なる占有率が指定されています。')
    if(old && old.s!==s)throw Error('異なる元素の位置が重なっています。原点・座標・占有率を確認してください。')
    if(!old) {
      index.set(a)
      atoms.push(a)
      if(atoms.length>limit)throw Error('表示上限は 12,000 原子です。')
    }
  }
  // Carry each independent input position through symmetry expansion and replication.
  // A flat coordinate list (POSCAR, P1) supplies no equivalence classes.
  const sequence=new Map()
  for(const {s,p,site,occ} of sites){
    if(!ops)insert(s,p,site,occ)
    else {
      const id=(sequence.get(s)??0)+1
      sequence.set(s,id)
      for(const op of ops)insert(s,[0,1,2].map(i=>dot(op.slice(3*i,3*i+3),p)+op[9+i]/12),ops.length>1?id:null,occ)
    }
  }
  return {base,atoms,name,note}
}

// Determine the full group of pure translations, including POSCARs with no space-group tag.
export function primitive(input) {
  const {atoms,base}=input
  const index=indexSites(), byType=new Map()
  for(const a of atoms){
    index.set(a)
    if(!byType.has(a.s))byType.set(a.s,[])
    byType.get(a.s).push(a)
  }
  const rare=[...byType.values()].sort((a,b)=>a.length-b.length)[0]
  const translations=[]
  let work=0
  for(const a of rare){
    const t=sub(a.p,rare[0].p).map(wrap)
    if(atoms.every(b=>{
      if(++work>1500000) throw Error('並進の探索範囲が広すぎます。小さい入力セルを使用してください。')
      const match=index.find(add(b.p,t))
      return match?.s===b.s && match.occ===b.occ
    }))translations.push(t)
  }
  const n=translations.length
  if(n===1)return {...input,note:'並進対称性を調べた結果、入力セルは原始胞です。'}
  const shifts=translations.map(t=>t.map(v=>Math.round(v*n)/n%1))
  // A triangular basis of the translation group modulo integer shifts.
  const transform=[0,1,2].map(i=>{
    const candidates=shifts.filter(t=>t[i]>0 && t.slice(i+1).every(v=>v===0))
    return candidates.sort((a,b)=>a[i]-b[i])[0] || [0,1,2].map(j=>Number(i===j))
  })
  if(Math.abs(det(transform)*n-1)>1e-7)throw Error('並進対称性を確定できません。分率座標の精度を確認してください。')
  // Use familiar high-symmetry primitive axes for F and I lattices.
  const has=p=>shifts.some(t=>norm(sub(t,p))<eps)
  if(n===4 && has([0,.5,.5]) && has([.5,0,.5]) && has([.5,.5,0]))
    transform.splice(0,3,[0,.5,.5],[.5,0,.5],[.5,.5,0])
  if(n===2 && has([.5,.5,.5]))transform.splice(0,3,[-.5,.5,.5],[.5,-.5,.5],[.5,.5,-.5])
  const result=cell(transform.map(v=>cart(base,v)),atoms.map(a=>({...a,p:fraction(transform,a.p)})),null,input.name,'入力セルの 1/'+n+' の体積。方位は表示中の格子基準です。')
  if(result.atoms.length*n!==atoms.length)throw Error('原始胞の原子数が整合しません。座標の精度を確認してください。')
  return result
}
export function supercell(input, ns) {
  if(ns.length!==3||ns.some(n=>!Number.isInteger(n)||n<1||n>20))throw Error('繰り返し数は各軸 1〜20 の整数にしてください。')
  const count=ns.reduce((v,n)=>v*n,input.atoms.length)
  if(count>limit)throw Error('表示上限は 12,000 原子です。繰り返し数を小さくしてください。')
  const atoms=[]
  for(let i=0;i<ns[0];i++)for(let j=0;j<ns[1];j++)for(let k=0;k<ns[2];k++)
    for(const a of input.atoms)atoms.push({...a,p:add(a.p,[i,j,k]).map((v,d)=>v/ns[d])})
  return {...input,atoms,base:input.base.map((v,i)=>scale(v,ns[i])),note:'入力セルの '+ns.join(' × ')+' 倍。方位・面指数は表示中のセルが基準です。'}
}
export function indicesOf(text) {
  return text.trim().replaceAll('−','-').split(/\s*,\s*|\s+/).map(x=>/^[+-]?\d+$/.test(x)?Number(x):NaN)
}
export function viewDirection(base,indices,normal) {
  if(indices.length!==3||indices.some(n=>!Number.isInteger(n)||Math.abs(n)>999)||!indices.some(Boolean))throw Error('方位は 0 だけにならないよう、整数を3つ指定してください。')
  return unit(cart(normal?reciprocal(base):base,indices))
}
