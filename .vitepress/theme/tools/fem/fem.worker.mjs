import {solve} from './solve.mjs'
import {predict,compareElastic} from './elastic-fit.mjs'

const models=new Map()
async function loadModel(url){
 if(!models.has(url)){
  const response=await fetch(url)
  if(!response.ok)throw Error('サロゲートモデルを読み込めません。')
  models.set(url,new Float32Array(await response.arrayBuffer()))
 }
 return models.get(url)
}

self.onmessage=async({data:{params,method,url}})=>{
 try{
  const progress=progress=>self.postMessage({progress})
  const model=method==='fem'?null:await loadModel(url)
  const start=performance.now()
  const frames=model?predict(params,model):solve(params,progress)
  const report={method,ms:performance.now()-start}
  if(method==='compare'){
   const t=performance.now()
   const reference=solve(params,progress)
   report.femMs=performance.now()-t
   report.errors=compareElastic(frames,reference)
  }
  self.postMessage({frames,report})
 }catch(error){self.postMessage({error:error.message})}
}
