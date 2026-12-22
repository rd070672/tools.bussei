import {Zip,ZipDeflate,ZipPassThrough,strToU8} from 'fflate'
import {h,render,nextTick,unref} from 'vue'

// Render a single view at a time. No tab changes or electronic structure runs.
async function capture(component,props,table){
 const host=document.createElement('div')
 host.style.cssText='position:fixed;left:-2000px;top:0;width:840px;pointer-events:none'
 host.setAttribute('aria-hidden','true')
 host.inert=true
 document.body.append(host)
 try{
  const v=h(component,props)
  render(v,host)
  await nextTick()
  const api=v.component.exposed||{}
  if(['ready','hasGrid','hasSurface'].some(k=>unref(api[k])===false))return null
  const canvas=api.imageCanvas?.()||host.querySelector('canvas')
  if(!canvas?.width)throw Error('Missing canvas')
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  return {png:new Uint8Array(await blob.arrayBuffer()),rows:table?api.table():null}
 }finally{render(null,host);host.remove()}
}

const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
export async function buildZip(collect,signal,progress){
 const chunks=[],files=[],skipped=[]
 const zip=new Zip((error,chunk)=>{if(error)throw error;chunks.push(chunk)})
 async function add(name,data){
  progress(name)
  await pause()
  signal.throwIfAborted()
  const binary=data instanceof Uint8Array
  const stream=binary?new ZipPassThrough(name):new ZipDeflate(name,{level:1})
  zip.add(stream)
  if(binary)stream.push(data,true)
  else if(typeof data==='string')stream.push(strToU8(data),true)
  else{
   let block=''
   for(const row of data){
    block+=(Array.isArray(row)?row.join(','):row)+'\n'
    if(block.length>=262144){
     stream.push(strToU8(block),false)
     block=''
     await pause()
     signal.throwIfAborted()
    }
   }
   stream.push(strToU8(block),true)
  }
  files.push(name)
 }
 async function figure(name,component,props,table=false){
  signal.throwIfAborted()
  progress(name+'.png')
  const image=await capture(component,props,table)
  if(!image){skipped.push(name);return}
  await add(name+'.png',image.png)
  if(table)await add(name+'.csv',image.rows)
 }
 try{
  await collect({add,figure,skipped})
  await add('manifest.json',JSON.stringify({files,unavailable:skipped},null,2))
  zip.end()
  return new Blob(chunks,{type:'application/zip'})
 }finally{zip.terminate()}
}
