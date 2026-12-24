import {defaults,setup} from './band.mjs'
import {interpolate} from './images.mjs'

export function mobileMask(meta,texts){
  if(!meta)return undefined
  const {ids,fixed}=meta
  if(!Array.isArray(ids)||!Array.isArray(fixed)||!ids.every(Number.isSafeInteger)||
     new Set(ids).size!==ids.length||!fixed.every(id=>ids.includes(id))||
     texts.slice(0,2).some(t=>{
       const matches=Array.from(t.matchAll(/! ID (\d+)\s*$/gm),m=>Number(m[1]))
       return matches.length!==ids.length||matches.some((id,j)=>id!==ids[j])
     }))throw Error('mask')
  return ids.map(id=>!fixed.includes(id))
}
export function restorePath(data){
  const {inputs,options,mode,metadata,count,cache,version}=data
  if(version!==1||!['scan','neb','ci'].includes(options.method)||inputs.length!==2||
     !Array.isArray(cache)||cache.length>7000)throw Error('file')
  const settings=Object.fromEntries(Object.keys(defaults).map(k=>[k,options[k]]))
  if(Object.entries(defaults).some(([k,v])=>typeof settings[k]!==typeof v))throw Error('settings')
  const {images}=interpolate(inputs,count,mode)
  setup(images,{...settings,mobile:mobileMask(metadata,inputs)})
  for(const [key,{row,history}] of cache){
    const valid=s=>Number.isInteger(s.it)&&[s.free,s.energy,s.residual].every(Number.isFinite)
    if(typeof key!=='string'||row.converged!==true||!valid(row.step)||!Array.isArray(history)||
      !history.length||history.length>120||!history.every(valid)||row.step.it!==history.length||
      history.at(-1).free!==row.step.free||row.forces!=null&&(!Array.isArray(row.forces)||
      row.forces.length!==images[0].atoms.length||row.forces.some(f=>!Array.isArray(f)||f.length!==3||!f.every(Number.isFinite))))
      throw Error('file')
  }
  return {inputs,settings,mode,count,metadata,cache}
}
