import {phaseKey} from './energy.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'
import {descriptor} from '../../../../src/public/chemeleon2/screen.mjs'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'

export function referencePart(key){
  let h=0
  for(const ch of key)h=(31*h+ch.charCodeAt(0))%64
  return h
}
export function keyFor(model){
  if(!model?.atoms?.length||model.atoms.length>20)return null
  try{return phaseKey(model)}catch{return null}
}
const normalize=s=>spaceSymbol(s).replace(/[ _]/g,'')
export function sameGroup(sg,n){
  return !!sg&&!!n&&(sg===n||normalize(sg)===normalize(n))
}
const sources={
  Fe3GaTe2:'https://journals.iucr.org/j/issues/2026/03/00/chn5005/index.html',
  Fe3GeTe2:'https://doi.org/10.1134/S0021364022100101',
  Cu2ZnSnS4:'https://www.sciencedirect.com/science/article/pii/S2405844020305582'
}
export function recordLink({src,id}){
  if(src==='XRD')return sources[id]
  if(src==='Matbench')return 'https://doi.org/10.1038/s41524-020-00406-3'
  if(src==='JARVIS')return 'https://doi.org/10.6084/m9.figshare.6815699'
  return 'https://materialsproject.org/materials/'+encodeURIComponent(id)
}
export function signature(model,result){
  if(!result?.number||!keyFor(model))return null
  const sites=result.sites.map(s=>[s.element,s.m,s.symmetry].join(':')).sort().join('/')
  const {atoms,base}=model
  const geom=descriptor(atoms.map(a=>symbols.indexOf(a.s)+1),base,atoms.flatMap(a=>a.p)).slice(99)
  return {group:result.number,sites,geom}
}
export function similar(a,b){
  return a.group===b.group&&a.sites===b.sites&&
    Math.abs(a.geom[0]-b.geom[0])<=Math.log(1.05)&&
    a.geom.slice(1).every((v,i)=>Math.abs(v-b.geom[i+1])<=.05)
}
// U describes the visible generated batch, never the default gallery or saved items.
// N is conservatively composition-level. A failed request never means novel.
export function assess(items,batch){
  return items.map(({key,records,signature:s,above,valid},i)=>{
    const peers=items.filter((other,j)=>i!==j&&other.key===key)
    const stable=valid&&Number.isFinite(above)?above<=0:null
    const novel=key&&Array.isArray(records)?records.length===0:null
    const unique=!batch||!s||!valid?null:peers.some(p=>p.signature&&similar(s,p.signature))?false:
      peers.some(p=>!p.signature)?null:true
    const flags=[stable,unique,novel]
    return {stable,unique,novel,flags,sun:flags.includes(false)?false:flags.includes(null)?null:true}
  })
}
