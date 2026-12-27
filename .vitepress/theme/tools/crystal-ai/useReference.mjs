import {computed,shallowReactive,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import {referencePart,keyFor,assess} from './sun.mjs'

const copy=m=>({base:m.base.map(v=>[...v]),atoms:m.atoms.map(a=>({s:a.s,p:[...a.p]}))})
export function useReference(rows,batch,busy){
  const parts=shallowReactive(new Map()),comparisons=shallowReactive(new Map()),errors=shallowReactive(new Map())
  const pending=shallowRef(null)
  let worker,solver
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
  function stop(){
    solver?.terminate()
    solver=null
    pending.value=null
  }
  function clear(){
    stop()
    worker?.terminate()
    worker=null
    comparisons.clear()
    errors.clear()
  }
  function request(id,verify=false,mesh=2){
    const {model}=rows.value[id],key=keyFor(model)
    const elements=new Set(model.atoms.map(a=>a.s))
    const peers=batch.value?rows.value.flatMap(({model:m},i)=>{
      if(i===id||!keyFor(m))return []
      const include=verify?m.atoms.every(a=>elements.has(a.s)):keyFor(m)===key
      return include?[{index:i+1,model:copy(m)}]:[]
    }):[]
    return {id,model:copy(model),peers,verify,mesh}
  }
  function scan(){
    clear()
    if(busy.value)return
    try{
      rows.value.forEach(({model,stats},i)=>{
        const key=keyFor(model)
        if(!key)return
        if(!parts.has(referencePart(key)))load(key)
        if(!(stats.distance>=1)){comparisons.set(i,{error:'geometry'});return}
        if(!worker){
          worker=new Worker(new URL('./strict.worker.mjs',import.meta.url),{type:'module'})
          worker.onerror=()=>{
            rows.value.forEach((_,k)=>{if(!comparisons.has(k))comparisons.set(k,{error:'worker'})})
          }
          worker.onmessage=({data})=>comparisons.set(data.id,data.value??{error:data.error})
        }
        worker.postMessage(request(i))
      })
    }catch{
      rows.value.forEach((_,k)=>comparisons.set(k,{error:'worker'}))
    }
  }
  function verify(id,mesh){
    if(busy.value||solver||!checks.value[id]?.comparison?.matches)return
    errors.delete(id)
    if(comparisons.get(id)?.hull){
      // Never show an earlier mesh's successful S after a failed rerun.
      comparisons.set(id,comparisons.get(id).original)
    }
    const fail=(error,phase)=>{errors.set(id,{error,phase});stop()}
    try{
      pending.value={id}
      solver=new Worker(new URL('./strict.worker.mjs',import.meta.url),{type:'module'})
      solver.onerror=()=>fail('worker')
      solver.onmessage=({data})=>{
        if(data.stage==='progress'){pending.value={id,...data};return}
        if(!data.value)return fail(data.error,data.phase)
        comparisons.set(id,{...data.value,original:comparisons.get(id)})
        stop()
      }
      solver.postMessage(request(id,true,mesh))
    }catch{fail('worker')}
  }
  onMounted(()=>watch([rows,busy],scan,{immediate:true}))
  onBeforeUnmount(clear)
  const checks=computed(()=>rows.value.map(({model},i)=>{
    const key=keyFor(model),db=key&&parts.get(referencePart(key))
    const records=db?(db[key]??[]):null,comparison=comparisons.get(i)
    return {key,records,failed:db===false,comparison,failure:errors.get(i),
      ...assess(comparison,records,batch.value)}
  }))
  const loading=computed(()=>checks.value.some(x=>x.key&&(!x.comparison||(!x.records&&!x.failed))))
  return {checks,loading,load,scan,verify,pending,stop}
}
