import {preparePhase,settingsFor,runPhase,compareHull,criteria} from './strict-dft.mjs'
import wasmURL from '../dft/pw.wasm?url'
import init from '@spglib/moyo-wasm'
import url from '@spglib/moyo-wasm/moyo_wasm_bg.wasm?url'
import {keyFor} from './sun.mjs'
import {primitiveCell,equivalent} from './periodic-match.mjs'
import {sameComposition,competitors} from './mp20.mjs'

let ready
const primitives=new Map()
function primitive(m){
  if(!m.id)return primitiveCell(m)
  if(!primitives.has(m.id))primitives.set(m.id,primitiveCell(m))
  return primitives.get(m.id)
}
async function match(model,peers){
  const cell=primitive(model)
  const refs=await sameComposition(model)
  const matches=refs.filter(other=>equivalent(cell,primitive(other))||equivalent(primitive(other),cell)).map(m=>m.id)
  const duplicates=peers.filter(({model:m})=>equivalent(cell,primitive(m))||equivalent(primitive(m),cell)).map(p=>p.index)
  return {matches,duplicates,compared:refs.length,checkedIds:refs.map(m=>m.id)}
}
async function verify(data){
  const {model,peers,mesh}=data
  const settings=settingsFor(model,mesh)
  const phases=await competitors(model)
  const candidates=[model,...peers.map(p=>p.model)]
  const all=candidates.concat(phases)
  if(all.length>501)throw Error('size')
  const prepared=all.map((m,i)=>{
    try{return preparePhase(m,settings)}
    catch(e){throw Object.assign(e,{phase:m.id??'#'+(i+1)})}
  })
  const res=await fetch(wasmURL)
  if(!res.ok)throw Error('download')
  const wasm=await WebAssembly.compile(await res.arrayBuffer())
  const results=all.map((m,i)=>{
    const phase=m.id??'#'+(i+1)
    try{
      return runPhase(wasm,m,settings,prepared[i],step=>postMessage({stage:'progress',i,total:all.length,phase,...step}))
    }catch(e){throw Object.assign(e,{phase})}
  })
  const primary=results[0]
  const peersRelaxed=peers.flatMap((peer,i)=>keyFor(peer.model)===keyFor(model)?
    [{index:peer.index,model:results[i+1].model}]:[])
  const comparison=await match(primary.model,peersRelaxed)
  const hull=compareHull(primary,results.slice(1))
  const relaxedMatches=results.slice(candidates.length).filter(r=>keyFor(r.model)===keyFor(model)&&
    equivalent(primitiveCell(primary.model),primitiveCell(r.model))).map(r=>r.model.id)
  comparison.matches=[...new Set([...comparison.matches,...relaxedMatches])]
  return {...comparison,hull,settings,criteria,results}
}
self.onmessage=async({data})=>{
  try{
    await (ready??=init({module_or_path:url}))
    const value=data.verify?await verify(data):await match(data.model,data.peers)
    postMessage({id:data.id,value})
  }catch(e){postMessage({id:data.id,error:String(e.message||'structure'),phase:e.phase})}
}
