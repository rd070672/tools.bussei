import init from '@spglib/moyo-wasm'
import url from '@spglib/moyo-wasm/moyo_wasm_bg.wasm?url'
import {createSearch} from '../../../../src/public/chemeleon2/search.mjs'
import {positions,allocate,compatibleZ,constrainFormula} from './joint.mjs'
import {prototypeFor} from './prototypes.mjs'
import {parseFormula} from './formula.mjs'

let ready
async function prepare({atom,group,formula,prototype}){
  await (ready??=init({module_or_path:url}))
  const options=positions(group),unit=parseFormula(formula).atom
  if(!allocate(atom,options)){
    postMessage({error:'multiplicity',choices:compatibleZ(unit,options)})
    return null
  }
  const guide=prototype?prototypeFor(group,atom):null
  return (frame,seed)=>({...constrainFormula(frame,group,options,guide,seed),units:atom.length/unit.length})
}

const run=createSearch(async path=>{
  const r=await fetch('/chemeleon2/'+path)
  if(!r.ok)throw Error('download')
  return r.arrayBuffer()
},message=>postMessage(message),prepare)
self.onmessage=({data})=>run(data)
