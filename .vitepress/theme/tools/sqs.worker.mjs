import {targetOne} from './binary-sqs.mjs'
self.onmessage=({data:{input,target}})=>{
 try{self.postMessage(targetOne(input,target))}
 catch(e){self.postMessage({failure:e.message})}
}
