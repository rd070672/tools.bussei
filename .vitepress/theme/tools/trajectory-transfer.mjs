// Same-origin, one-time handoff. Large trajectories exceed sessionStorage quotas.
function exchange(key,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('bussei-trajectories',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('data')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data')
   tx.onabort=()=>{db.close();reject(tx.error)}
   const read=value?null:store.get(key)
   if(value){
    store.delete(IDBKeyRange.upperBound(String(Date.now()-86400000)))
    store.put(value,key)
   }else store.delete(key)
   tx.oncomplete=()=>{db.close();resolve(read?.result)}
  }
 })
}
export async function openTrajectory(data){
 const key=Date.now()+'-'+crypto.randomUUID()
 await exchange(key,data)
 location.assign((location.pathname.startsWith('/en/')?'/en':'')+'/tools/trajectory#md-'+key)
}
export async function receiveTrajectory(){
 const key=location.hash.slice(4)
 if(!/^\d{13}-[\da-f-]{36}$/.test(key))return
 const data=await exchange(key)
 history.replaceState(history.state,'',location.pathname)
 return data
}
