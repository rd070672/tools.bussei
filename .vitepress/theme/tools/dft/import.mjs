import {parse} from '../../../../src/public/tools/crystal/parse.mjs'
import {norm,primitive,reciprocal,cart,det} from '../../../../src/public/tools/crystal/cell.mjs'
import {elements} from './crystal.mjs'
import {defaults,initialize} from './scf.mjs'

export function fromText(text,reduce=true,parameters){
  if(text.length>1_000_000)throw Error('size')
  let raw
  try{raw=parse(text,parameters)}catch(cause){throw Error('format',{cause})}
  if(raw.atoms.some(x=>x.occ!==undefined&&x.occ!==1))throw Error('occupancy')
  const missing=[...new Set(raw.atoms.map(x=>x.s).filter(s=>!elements.includes(s)))]
  if(missing.some(s=>/^X\d+$/.test(s)))throw Error('species')
  if(missing.length)throw Error('element:'+missing.join(', '))
  if(raw.atoms.length>256)throw Error('size')
  const {base,atoms}=reduce?primitive(raw):raw
  if(atoms.length>24)throw Error('size')
  const a=norm(base[0]),dual=reciprocal(base)
  if(base.some((v,i)=>norm(v)>36||norm(dual[i])>1||norm(v)*norm(dual[i])>2.5)
    ||Math.abs(det(base))<atoms.length)throw Error('shape')
  for(let i=0;i<atoms.length;i++)for(let j=0;j<i;j++){
    const d=atoms[i].p.map((v,k)=>v-atoms[j].p[k])
    if(norm(cart(base,d.map(x=>x-Math.round(x))))<.65)throw Error('shape')
  }
  const sites=atoms.map(t=>[t.s,t.p.map(x=>x-Math.round(x))])
  const structure={A:base.map(v=>v.map(x=>x/a)),a,sites,original:raw.atoms.length}
  const mag=atoms.filter(t=>['Fe','Co','Ni','Mn','Cr'].includes(t.s)).length
  const heavy=atoms.length>3||Math.abs(det(base))>85
  const symbol=atoms[0].s
  const single=atoms.every(t=>t.s===symbol)
  const template=single&&['Si','Ge','Cu','C','Al','Na','Fe','Co','Ni'].includes(symbol)?symbol:null
  const preset=defaults(template??'Si')
  const settings=template?{...preset,moment:preset.moment*atoms.length}:
    {...preset,spin:!!mag,moment:mag*1.5,mix:.25,smear:mag ? .15 : .08,iterations:80,
      bands:Math.min(12,Math.max(mag?7:4,atoms.length))}
  return initialize({...settings,a,material:'Custom',structure,mesh:heavy?1:2})
}
