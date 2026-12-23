import {onMounted,onBeforeUnmount,ref,shallowReactive,toRaw,watch} from 'vue'

// Cache by final model identity, never by formula or an intermediate frame.
export function useSymmetry(rows){
  const tolerance=ref(.1),results=shallowReactive(new Map())
  const pending=new Map()
  let worker,serial=0
  function stop(){
    worker?.terminate()
    worker=null
    pending.clear()
  }
  function fail(){
    for(const model of pending.values())results.set(model,{error:'analysis'})
    stop()
  }
  function scan(){
    const visible=new Set(rows.value.map(r=>toRaw(r.model)))
    for(const model of results.keys())if(!visible.has(model))results.delete(model)
    for(const [id,model] of pending)if(!visible.has(model))pending.delete(id)
    for(const row of rows.value){
      const model=toRaw(row.model)
      if(results.has(model))continue
      if(model.atoms.length>512){results.set(model,{error:'size'});continue}
      results.set(model,null)
      pending.set(++serial,model)
      try{
        if(!worker){
          worker=new Worker(new URL('./symmetry.worker.mjs',import.meta.url),{type:'module'})
          worker.onerror=fail
          worker.onmessage=({data:{id,result}})=>{
            if(pending.has(id))results.set(pending.get(id),result)
            pending.delete(id)
          }
        }
        worker.postMessage({model,id:serial,tolerance:tolerance.value})
      }catch{fail()}
    }
  }
  onMounted(()=>{
    watch(rows,scan,{immediate:true})
    watch(tolerance,()=>{
      stop()
      results.clear()
      scan()
    })
  })
  onBeforeUnmount(stop)
  return {tolerance,lookup:model=>results.get(toRaw(model))}
}
