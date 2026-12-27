import {phaseKey} from './energy.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'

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
// Only a completed, force/stress-checked, common-method hull can pass S.
// A composition reference without atomic coordinates cannot establish novelty.
export function assess(comparison,records,batch){
  const resolved=!!comparison?.matches
  const stable=comparison?.hull?.stable??null
  const unique=resolved&&batch?comparison.duplicates.length===0:null
  const novel=!resolved?null:comparison.matches.length?false:
    !Array.isArray(records)||records.some(r=>!comparison.checkedIds.includes(r.id))?null:true
  const flags=[stable,unique,novel]
  return {stable,unique,novel,flags,sun:flags.includes(false)?false:flags.includes(null)?null:true}
}
