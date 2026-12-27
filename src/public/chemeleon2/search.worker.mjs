import {createSearch} from './search.mjs'

async function read(path){
  const response=await fetch(new URL(path,import.meta.url))
  if(!response.ok)throw Error('download')
  return response.arrayBuffer()
}
const run=createSearch(read,message=>postMessage(message))
self.onmessage=({data})=>run(data)
