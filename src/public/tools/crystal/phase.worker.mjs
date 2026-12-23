import {searchPhases} from './phase-search.mjs'
self.onmessage=({data})=>{
  try{
    const result=searchPhases(data,count=>postMessage({count}))
    postMessage({result})
  }catch(e){postMessage({error:e.message})}
}
