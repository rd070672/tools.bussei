import index from './strict-index.json' with {type:'json'}
import {basis,symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import {keyFor} from './sun.mjs'

const cache=new Map()
async function load(part){
  const response=await fetch('/chemeleon2/strict-mp20/'+part+'.json')
  if(!response.ok)throw Error('dataset')
  const bytes=new TextEncoder().encode((await response.text()).trimEnd()+'\n')
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==index.parts[part])throw Error('dataset')
  return JSON.parse(new TextDecoder().decode(bytes))
}
async function system(name){
  if(!Object.hasOwn(index.systems,name))return {}
  const part=index.systems[name]
  if(!cache.has(part))cache.set(part,load(part))
  try{
    const entries=(await cache.get(part))[name]
    if(!entries)throw Error('dataset')
    return entries
  }catch(e){cache.delete(part);throw e}
}
export function unpack([id,params,nums,coords]){
  return {id,base:basis(params),atoms:nums.map((z,i)=>({s:symbols[z-1],p:coords.slice(i*3,i*3+3)}))}
}
const elements=m=>[...new Set(m.atoms.map(a=>symbols.indexOf(a.s)+1))].sort((a,b)=>a-b)
export async function sameComposition(model){
  return ((await system(elements(model).join('-')))[keyFor(model)]??[]).map(unpack)
}
export async function competitors(model){
  const ids=elements(model)
  if(ids.length>4)throw Error('size')
  const entries=[]
  for(let mask=1;mask<(1<<ids.length);mask++){
    const subset=ids.filter((_,i)=>mask&(1<<i))
    const data=await system(subset.join('-'))
    if(subset.length===1&&!Object.keys(data).length)throw Error('pure')
    for(const phases of Object.values(data))entries.push(...phases.map(unpack))
  }
  return entries
}
