import init from '@spglib/moyo-wasm'
import url from '@spglib/moyo-wasm/moyo_wasm_bg.wasm?url'
import {discover} from './discovery.mjs'
import {loadScreen} from '../../../../src/public/chemeleon2/screen.mjs'
import {createSearch} from '../../../../src/public/chemeleon2/search.mjs'
import {positions,allocate,compatibleZ,constrainFormula} from './joint.mjs'
import {prototypeFor} from './prototypes.mjs'
import {parseFormula} from './formula.mjs'

let ready
async function prepare({atom,group,formula,prototype,plans}){
  await (ready??=init({module_or_path:url}))
  const options=positions(group)
  if(plans)return (frame,seed,plan)=>{
    const guide=prototype?prototypeFor(group,plan.atom):null
    return {...constrainFormula(frame,group,options,guide,seed),units:plan.z}
  }
  const unit=parseFormula(formula).atom
  if(!allocate(atom,options)){
    postMessage({error:'multiplicity',choices:compatibleZ(unit,options)})
    return null
  }
  const guide=prototype?prototypeFor(group,atom):null
  return (frame,seed)=>({...constrainFormula(frame,group,options,guide,seed),units:atom.length/unit.length})
}

async function read(path){
  const r=await fetch('/chemeleon2/'+path)
  if(!r.ok)throw Error('download')
  return r.arrayBuffer()
}
const run=createSearch(read,message=>postMessage(message),prepare)
let screen
self.onmessage=async({data})=>{
  if(!data.scan)return run(data)
  try{
    await (ready??=init({module_or_path:url}))
    screen??=await loadScreen(read)
    postMessage(discover(screen,data.scan))
  }catch(e){postMessage({error:e.message||'scan'})}
}
