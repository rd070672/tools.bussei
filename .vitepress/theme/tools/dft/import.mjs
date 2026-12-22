import {parse} from '../../../../src/public/tools/crystal/parse.mjs'
import {norm,primitive,reciprocal,cart,det} from '../../../../src/public/tools/crystal/cell.mjs'
import {elements} from './crystal.mjs'
import {defaults} from './scf.mjs'

export function fromText(text,reduce=true){
  if(text.length>1_000_000)throw Error('size')
  let raw
  try{raw=parse(text)}catch{throw Error('format')}
  if(raw.atoms.some(x=>x.occ!==undefined&&x.occ!==1))throw Error('occupancy')
  const missing=[...new Set(raw.atoms.map(x=>x.s).filter(s=>!elements.includes(s)))]
  if(missing.length)throw Error('element:'+missing.join(', '))
  if(raw.atoms.length>256)throw Error('size')
  const {base,atoms}=reduce?primitive(raw):raw
  if(atoms.length>16)throw Error('size')
  const a=norm(base[0]),dual=reciprocal(base)
  if(base.some((v,i)=>norm(v)>24||norm(dual[i])>1||norm(v)*norm(dual[i])>2.5)
    ||Math.abs(det(base))<atoms.length)throw Error('shape')
  for(let i=0;i<atoms.length;i++)for(let j=0;j<i;j++){
    const d=atoms[i].p.map((v,k)=>v-atoms[j].p[k])
    if(norm(cart(base,d.map(x=>x-Math.round(x))))<.65)throw Error('shape')
  }
  const sites=atoms.map(t=>[t.s,t.p.map(x=>x-Math.round(x))])
  const structure={A:base.map(v=>v.map(x=>x/a)),a,sites,original:raw.atoms.length}
  const mag=atoms.filter(t=>['Fe','Co','Ni','Mn','Cr'].includes(t.s)).length
  const heavy=atoms.length>3||Math.abs(det(base))>85
  const cut=heavy?24:mag?48:24
  return {...defaults(),a,material:'Custom',structure,spin:!!mag,moment:mag*1.5,
    mesh:heavy?1:2,cut,mix:.3,smear:mag ? .2 :.08,iterations:60,bands:mag?7:4}
}
