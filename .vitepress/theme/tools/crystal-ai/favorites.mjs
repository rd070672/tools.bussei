import {validTarget} from './formula.mjs'
import {candidate,metrics} from './analysis.mjs'
import {cell,symbols,limit} from '../../../../src/public/tools/crystal/cell.mjs'

export const storageKey='bussei:crystal-ai:favorites:v1'

// A viewer cell can be larger than a generated candidate and can have partial sites.
// Keep coordinates at full precision, without display copies or transient controls.
export function viewerSnapshot({base,atoms,name,note,credit}){
  if(!Array.isArray(base)||base.length!==3||base.some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))||
     !Array.isArray(atoms)||!atoms.length||atoms.length>limit||
     [name,note,credit].some(s=>s!=null&&(typeof s!=='string'||s.length>2000||/[\r\n]/.test(s))))throw Error('invalid cell')
  const sites=atoms.map(({s,p,site,occ=1})=>{
    if((!symbols.includes(s)&&!(typeof s==='string'&&/^X[1-9]\d*$/.test(s)))||
       !Array.isArray(p)||!Number.isFinite(occ)||occ<=0||occ>1||
       (site!=null&&(!Number.isInteger(site)||site<1)))throw Error('invalid site')
    return {s,p,site,occ}
  })
  const model=cell(base,sites,null,name,note)
  if(model.atoms.length!==atoms.length)throw Error('duplicate site')
  if(credit)model.credit=credit
  return {origin:'viewer',model}
}

export function viewerRow(model){
  // The generator's geometry filter must not reject an imported cell.
  let stats={}
  if(model.atoms.length<=240){
    try{stats=metrics(model)}catch{}
  }
  return {origin:'viewer',model,stats}
}

// Store the completed cell only. No recomputation or model download on reload.
export function snapshotOf(row){
  if(!row.frames&&!row.record)return viewerSnapshot(row.model)
  if(row.record)return row.record
  const {model,seed,input,pattern,values,targets,match,origin,required,group,steps}=row
  const frame={
    base:model.base,atom:model.atoms.map(a=>symbols.indexOf(a.s)+1),
    coords:model.atoms.flatMap(a=>a.p),step:steps??row.frames.at(-1).step,group,assignment:row.assignment,units:row.units
  }
  return {frame,seed,input,pattern,values,targets,match,origin,required}
}
export function sameRecord(a,b){
  return JSON.stringify(a)===JSON.stringify(b)
}
export function restore(record){
  if(record.origin==='viewer'){
    const {model}=viewerSnapshot(record.model)
    return {...viewerRow(model),record}
  }
  const {frame,seed,input,pattern,values,targets,match,origin,required}=record
  if(!['live','space','formula','target','discovery','hybrid'].includes(origin)||
     !Number.isInteger(seed)||seed<0||seed>4294967295||
     ![50,64,128,256].includes(frame.step)||!Array.isArray(frame.atom)||
     !frame.atom.length||frame.atom.length>(frame.group?240:20)||
     frame.atom.some(z=>!Number.isInteger(z)||z<1||z>99)||
     frame.coords.length!==frame.atom.length*3||!frame.coords.every(Number.isFinite)||
     frame.base.length!==3||!frame.base.every(r=>r.length===3&&r.every(Number.isFinite))||
     (frame.group!=null&&(!Number.isInteger(frame.group)||frame.group<1||frame.group>230))||
     (frame.assignment!=null&&(!frame.group||!['literature','automatic'].includes(frame.assignment)))||
     (frame.units!=null&&(!Number.isInteger(frame.units)||frame.units<1||frame.units>20||frame.atom.length%frame.units!==0))||
     (values!=null&&(values.length!==4||!values.every(Number.isFinite)))||
     (targets&&!targets.every(validTarget))||
     (required!=null&&(!Number.isInteger(required)||required<1||required>99))||
     (pattern!=null&&(!input||!frame.units||typeof pattern!=='string'||pattern.length>100))||
     (input!=null&&(typeof input!=='string'||input.length>100)))throw Error('invalid favorite')
  const row=candidate([frame],seed)
  if(origin==='live')row.model.credit='Chemeleon2 MP-20 v1 DDIM50 seed '+seed+' | unrelaxed'
  delete row.frames
  return {...row,origin,steps:frame.step,input,pattern,values,targets,match,required,record}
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
