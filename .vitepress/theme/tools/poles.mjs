import { standard, systems, systemOf, basis, reciprocal, dot, cart, cross, norm, unit,
  scale, sub } from '../../../src/public/tools/crystal/cell.mjs'
import { number } from './analysis.mjs'

export { standard, systems, systemOf }
export const presets = [
  { name:'Cu (001)', group:225, lengths:[3.615], normal:'0 0 1', axis:'1 0 0', pair:['1 1 1','1 1 0'] },
  { name:'Si (111)', group:227, lengths:[5.431], normal:'1 1 1', axis:'1 -1 0', pair:['1 1 1','2 2 0'] },
  { name:'Mg (0001)', group:194, lengths:[3.209,3.209,5.211], normal:'0 0 0 1', axis:'2 -1 -1 0', pair:['1 0 -1 1','1 0 -1 0'] },
  { name:'TiO₂ (001)', group:136, lengths:[4.594,4.594,2.959], normal:'0 0 1', axis:'1 0 0', pair:['1 0 1','1 1 0'] }
]

export function example(i=0) {
  const { group, lengths, normal, axis, pair }=presets[i]
  const [a,b=a,c=a]=lengths
  return { group, cell:[a,b,c,90,100,90], normal, axis, rotation:0,
    targets:pair.map(text=>({ kind:'plane', text })), family:true, equalArea:false }
}

// 三方晶は六方軸、単斜晶は b 軸を独立軸とする標準設定。
export const independent = [[0,1,2,3,4,5],[0,1,2,4],[0,1,2],[0,2],[0,2],[0,2],[0]]
export function parameters(group,cell) {
  const sys=systemOf(group)
  const [a,b,c,alpha,beta,gamma]=cell
  return [a,sys>=3?a:b,sys===6?a:c,sys===0?alpha:90,sys<=1?beta:90,
    sys===0?gamma:sys===4||sys===5?120:90]
}

export function indices(text,kind,hex) {
  const parts=text.trim().replace(/−/g,'-').replace(/^[(\[]|[)\]]$/g,'').trim().split(/[\s,]+/)
  if (!parts.every(x=>/^[+-]?\d{1,4}$/.test(x)) || !parts.some(Number))
    throw Error('0 以外を含む整数を空白で区切ってください。')
  const [u,v,t,w]=parts.map(Number)
  if (parts.length===3) return [u,v,t]
  if (!hex || parts.length!==4) throw Error(hex?'指数は3個または4個です。':'指数は3個です。')
  if (u+v+t!==0) throw Error('4指数では先頭3個の和を 0 にしてください。')
  return kind==='plane'?[u,v,w]:[u-t,v-t,w]
}

export function radius(chi,equalArea) {
  const half=chi*Math.PI/360
  return equalArea ? Math.SQRT2*Math.sin(half) : Math.tan(half)
}
const deg=180/Math.PI
const snap=x=>Math.abs(x)<1e-12?0:x

function project(vector,frame,equalArea) {
  const coords=frame.map(e=>snap(dot(e,vector)))
  const flipped=coords[2]<0
  const [x,y,z]=flipped?scale(coords,-1):coords
  const length=Math.hypot(x,y)
  const chi=Math.atan2(length,z)*deg
  const phi=length===0?null:(Math.atan2(y,x)*deg+360)%360
  const k=length===0?0:radius(chi,equalArea)/length
  return {chi,phi,x:x*k,y:y*k,flipped}
}

function orbit(group,kind,index) {
  // x' = R x + t. 方向には R、面指数には R^(-T) が作用し、並進 t は消える。
  const unique=new Map()
  for (const op of group.ops) {
    const matrix=[op.slice(0,3),op.slice(3,6),op.slice(6,9)]
    const rows=kind==='plane'?reciprocal(matrix):matrix
    const next=rows.map(row=>Math.round(dot(row,index)))
    unique.set(next.join(' '),next)
  }
  return [...unique.values()]
}

export function poleFigure(input) {
  const {group,cell,normal,axis,rotation,targets,family,equalArea}=input
  const sys=systemOf(group)
  const direct=basis(parameters(group,cell).map((v,i)=>number(v,i<3?'格子長':'格子角',0,i<3?1e6:180)))
  const dual=reciprocal(direct)
  function parse(text,kind,label) {
    try { return indices(text,kind,sys===4||sys===5) }
    catch(e) { throw Error(label+'　'+e.message) }
  }
  const h=parse(normal,'plane','試料面')
  const u=parse(axis,'direction','基準方向')
  const z=unit(cart(dual,h))
  const reference=unit(cart(direct,u))
  const transverse=cross(z,reference)
  if (norm(transverse)<1e-9) throw Error('基準方向が試料面の法線と平行です。面内の方向を指定してください。')
  const y0=unit(transverse), x0=cross(y0,z)
  const angle=number(rotation,'面内回転',-360,360)/deg
  const x=sub(scale(x0,Math.cos(angle)),scale(y0,Math.sin(angle)))
  const frame=[x,cross(z,x),z]

  const sets=targets.map(({kind,text},i)=>{
    const id=i?'B':'A'
    const idx=parse(text,kind,id)
    const plane=kind==='plane'
    const vector=v=>cart(plane?dual:direct,v)
    const raw=vector(idx)
    const poles=new Map()
    // 上半球に折り返した同一点は一つにまとめ、赤道では両端を区別する。
    const all=family?orbit(standard[group-1],kind,idx):[idx]
    for (const v of [idx,...all]) {
      const p=project(unit(vector(v)),frame,equalArea)
      const key=[p.x,p.y].map(n=>Math.round(n*1e10)).join(',')
      if (!poles.has(key)) {
        const label=(plane?'(':'[')+v.join(' ')+(plane?')':']')
        poles.set(key,{...p,id,label,index:v})
      }
    }
    const points=[...poles.values()]
    return { id,kind,points,selected:points[0],d:plane?1/norm(raw):null,vector:unit(raw) }
  })
  const [a,b]=sets
  const theta=Math.atan2(norm(cross(a.vector,b.vector)),dot(a.vector,b.vector))*deg
  const acute=Math.min(theta,180-theta)
  const mixed=a.kind!==b.kind
  return { sets,projected:dot(h,u)!==0,theta,
    name:mixed?'面と方向の角度':a.kind==='plane'?'面間角':'方向間の角度',
    angle:mixed?90-acute:a.kind==='plane'?acute:theta }
}
