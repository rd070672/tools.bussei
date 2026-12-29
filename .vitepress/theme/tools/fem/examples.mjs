import {defaults,inputs} from './model.mjs'

// Only the properties needed by the current equation are copied. H and Gc
// remain independent experiment inputs. Sources and conditions: tool-fem.md.
export const materials={
 steel:{name:'構造用鋼 S235',young:210,nu:.3,yieldStress:235},
 stainless:{name:'ステンレス鋼 SUS304',young:193,nu:.29,yieldStress:215,k:16.2,density:8000,capacity:500},
 aluminum:{name:'アルミニウム合金 6061-T6',young:68.9,nu:.33,yieldStress:276,k:167,density:2700,capacity:896},
 copper:{name:'銅 C11000',young:117,nu:.328,k:391,density:8910,capacity:385},
 concrete:{name:'コンクリート C30/37',young:32.837,nu:.2},
 glass:{name:'ホウケイ酸ガラス BOROFLOAT 33',young:64,nu:.2,k:1.2,density:2230,capacity:830,epsilon:4.6},
 alumina:{name:'アルミナ AD-96',young:303,nu:.21,k:24.7,density:3720,capacity:880,epsilon:9},
 vacuum:{name:'真空',epsilon:1,mu:1},
 niZn:{name:'NiZn フェライト 4C65',mu:125},
 mnZn:{name:'MnZn フェライト 3C90',mu:2300}
}
const properties={
 elastic:['young','nu'],plastic:['young','nu','yieldStress'],crack:['young','nu'],
 steady:['k'],transient:['k','density','capacity'],electric:['epsilon'],magnetic:['mu']
}
export const available=p=>Object.keys(materials).filter(id=>properties[p.kind].every(k=>k in materials[id]))
export function applyMaterial(p,id){
 if(id==='manual')return {...p,material:id}
 const source=id==='default'?defaults(p.mode,p.kind):materials[id]
 if(!source||!properties[p.kind].every(k=>Number.isFinite(source[k])))throw Error('解析条件に合う材料を選択してください。')
 const next={...p,material:id}
 for(const k of properties[p.kind])next[k]=source[k]
 return next
}
export function materialId(p){
 const id=p.material??'default'
 const source=id==='default'?defaults(p.mode,p.kind):materials[id]
 return source&&properties[p.kind].every(k=>p[k]===source[k])?id:'manual'
}

export const sizes={1:'試験片',10:'部品',100:'部材',1000:'構造物',10000:'大型構造物'}
const geometric=['length','height','initial','cx','cy','radius']
const precision=x=>Number(x.toPrecision(13))
export const mmPerUnit=p=>p.unit==='m'?1000:1
export const sizeLength=(p,s)=>defaults(p.mode,p.kind).length*s
export function sizeId(p){
 const mm=precision(p.length*mmPerUnit(p))
 return Object.keys(sizes).find(s=>sizeLength(p,s)===mm)??''
}
export function inputSpec(p,key){
 const [label,min,max]=inputs[key]
 if(p.unit!=='m'||!geometric.includes(key))return inputs[key]
 const metric={cx:'円孔中心 x (m)',cy:'円孔中心 y (m)',radius:'円孔半径 (m)',length:'長さ (m)',height:'高さ (m)',initial:'初期き裂長さ (m)'}
 return [metric[key],min/1000,max/1000]
}

// Preserve separators, circle markers and invalid tokens for the contour parser.
function geometry(p,multiplier){
 const next={...p}
 if(multiplier===1)return next
 const scaled=v=>precision(v*multiplier)
 for(const k of geometric)if(Number.isFinite(p[k]))next[k]=scaled(p[k])
 if(p.contours)next.contours=p.contours.replace(/[^\s,]+/g,s=>Number.isFinite(Number(s))?String(scaled(Number(s))):s)
 return next
}
export function changeUnit(p,unit){
 const ratio=mmPerUnit(p)/(unit==='m'?1000:1)
 return {...geometry(p,ratio),unit}
}
// Solver, surrogate, saved settings and CSV coordinates always use mm.
export function solverInput(p){
 const next=geometry(p,mmPerUnit(p))
 delete next.unit
 delete next.material
 return next
}
export function resize(p,size){
 if(!Object.hasOwn(sizes,size)||!Number.isFinite(p.length)||p.length<=0)throw Error('長さを正の数で入力してください。')
 const length=sizeLength(p,size),unit=length>=1000?'m':'mm'
 const factor=length/(p.length*mmPerUnit(p))
 const next=geometry(p,length/mmPerUnit({unit})/p.length)
 next.unit=unit
 next.length=length/mmPerUnit(next)
 // Geometric similarity at fixed strain. Preserve G, thermal similarity
 // and magnetic flux density when moving between the example sizes.
 const powers={thickness:1,opening:.5,duration:2,source:-2,current:-1}
 for(const [k,power] of Object.entries(powers)){
  if(Number.isFinite(p[k]))next[k]=precision(p[k]*factor**power)
 }
 return next
}
