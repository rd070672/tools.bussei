import {solve} from './solve.mjs'
import {predict,compareElastic} from './elastic-fit.mjs'
import {shaped} from './model.mjs'
import {buildResponse,covers,predictResponse,historyErrors} from './response.mjs'
import {comparisonData} from './comparison.mjs'

const models=new Map()
let response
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
  const local=method!=='fem'&&(params.mode==='plastic'||shaped(params))
  const train=local&&!covers(response,params)
  const compare=method==='compare'
  const progress=progress=>self.postMessage({progress:train&&compare?(1+progress)/2:progress})
  const model=method==='fem'||local?null:await loadModel(url)
  const report={method}
  if(local){
   if(train){
    const t=performance.now()
    response=buildResponse(params,x=>self.postMessage({progress:compare?x/2:x}))
    report.trainingMs=performance.now()-t
   }
   const {base,frames}=response
   report.model={base,points:frames.length,reused:!train}
  }
  const start=performance.now()
  const frames=local?predictResponse(params,response):model?predict(params,model):solve(params,progress)
  report.ms=performance.now()-start
  let comparison
  if(compare){
   const t=performance.now()
   const reference=solve(params,progress)
   report.femMs=performance.now()-t
   comparison=comparisonData(reference,frames)
   report.errors=compareElastic(frames,reference)
   if(params.mode==='plastic')Object.assign(report.errors,historyErrors(frames,reference))
  }
  self.postMessage({frames,report,comparison})
 }catch(error){self.postMessage({error:error.message})}
}
