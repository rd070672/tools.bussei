import {computed,shallowReactive,watch,onMounted} from 'vue'
import {referencePart,keyFor,signature,assess} from './sun.mjs'
export function useReference(rows,lookup,estimate,batch){
  const parts=shallowReactive(new Map()),signatures=new WeakMap()
  async function load(key){
    const part=referencePart(key)
    parts.set(part,null)
    try{
      const r=await fetch('/chemeleon2/reference-v1/'+part+'.json')
      if(!r.ok)throw Error('missing')
      const entries=await r.json()
      if(!entries||Array.isArray(entries)||typeof entries!=='object'||!Object.keys(entries).length)throw Error('empty')
      parts.set(part,entries)
    }catch{parts.set(part,false)}
  }
  onMounted(()=>watch(rows,items=>{
    for(const {model} of items){
      const key=keyFor(model)
      if(key&&!parts.has(referencePart(key)))load(key)
    }
  },{immediate:true}))
  const checks=computed(()=>{
    const inputs=rows.value.map(({model,stats})=>{
      const key=keyFor(model),db=key&&parts.get(referencePart(key)),symmetry=lookup(model)
      if(key&&symmetry?.number&&!signatures.has(symmetry))signatures.set(symmetry,signature(model,symmetry))
      return {key,valid:stats.distance>=1,records:db?(db[key]??[]):null,failed:db===false,
        signature:signatures.get(symmetry),above:key?estimate(model,stats)?.above:null}
    })
    return assess(inputs,batch.value).map((result,i)=>({...result,...inputs[i]}))
  })
  const loading=computed(()=>checks.value.some(x=>x.key&&!x.records&&!x.failed))
  return {checks,loading,load}
}
