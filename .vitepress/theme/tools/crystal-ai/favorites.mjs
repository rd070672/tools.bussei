import {candidate} from './analysis.mjs'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'

export const storageKey='bussei:crystal-ai:favorites:v1'

// Store the completed cell only. No recomputation or model download on reload.
export function snapshotOf(row){
  const {model,seed,input,values,targets,match,origin,required,group,steps}=row
  const frame={
    base:model.base,atom:model.atoms.map(a=>symbols.indexOf(a.s)+1),
    coords:model.atoms.flatMap(a=>a.p),step:steps??row.frames.at(-1).step,group
  }
  return {frame,seed,input,values,targets,match,origin,required}
}
export function sameRecord(a,b){
  return JSON.stringify(a)===JSON.stringify(b)
}
export function restore(record){
  const {frame,seed,input,values,targets,match,origin,required}=record
  if(!['live','space','formula','target','hybrid'].includes(origin)||
     !Number.isInteger(seed)||seed<0||seed>4294967295||
     ![50,64,128,256].includes(frame.step)||!Array.isArray(frame.atom)||
     !frame.atom.length||frame.atom.length>(frame.group?240:20)||
     frame.atom.some(z=>!Number.isInteger(z)||z<1||z>99)||
     frame.coords.length!==frame.atom.length*3||!frame.coords.every(Number.isFinite)||
     frame.base.length!==3||!frame.base.every(r=>r.length===3&&r.every(Number.isFinite))||
     (frame.group!=null&&(!Number.isInteger(frame.group)||frame.group<1||frame.group>230))||
     (values!=null&&(values.length!==4||!values.every(Number.isFinite)))||
     (targets&&!targets.every(t=>Number.isInteger(t.key)&&t.key>=0&&t.key<4&&Number.isFinite(t.value)&&Number.isFinite(t.tolerance)))||
     (required!=null&&(!Number.isInteger(required)||required<1||required>99))||
     (input!=null&&(typeof input!=='string'||input.length>100)))throw Error('invalid favorite')
  const row=candidate([frame],seed)
  if(origin==='live')row.model.credit='Chemeleon2 MP-20 v1 DDIM50 seed '+seed+' | unrelaxed'
  delete row.frames
  return {...row,origin,steps:frame.step,input,values,targets,match,required,record}
}

export function loadFavorites(storage){
  const records=JSON.parse(storage.getItem(storageKey)??'[]')
  if(!Array.isArray(records))throw Error('invalid favorites')
  return records.map(restore)
}

export function updateFavorites(storage,record,remove=false){
  const current=loadFavorites(storage)
  const others=current.filter(row=>!sameRecord(row.record,record))
  if(!remove)others.unshift(restore(record))
  storage.setItem(storageKey,JSON.stringify(others.map(row=>row.record)))
  return others
}
