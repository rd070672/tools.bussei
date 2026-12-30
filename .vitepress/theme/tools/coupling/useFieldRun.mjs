import {ref,shallowRef,watch,computed,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase} from 'vitepress'
import {save} from './front/io.mjs'

export function useFieldRun({defaults,issue,inputs,errors,pack,unpack,example,filename,createWorker,payload,receive,restore,limit=48000000}){
const p=ref(defaults()),config=ref(-1),origin=ref(''),error=ref(''),loading=ref(false)
const busy=ref(false),paused=ref(false),elapsed=ref(0),rows=shallowRef([]),index=ref(0),playing=ref(false),instance=ref(0)
const problem=computed(()=>issue(p.value)),bad=computed(()=>inputs.find(f=>f[0]===problem.value))
const row=computed(()=>rows.value[index.value])
let worker,timer,clock,start,version=0
function pick(i){
 clearInterval(timer);playing.value=false;index.value=i
}
function play(){
 if(playing.value){pick(index.value);return}
 playing.value=true
 if(index.value===rows.value.length-1)index.value=0
 timer=setInterval(()=>{
   if(index.value===rows.value.length-1)pick(index.value)
   else index.value++
 },90)
}
function stop(){
 worker?.terminate();worker=null
 clearInterval(clock);busy.value=false;paused.value=false
}
function clear(){
 version++;instance.value++;stop();pick(0);rows.value=[];origin.value='';error.value='';loading.value=false
}
watch(p,clear,{deep:true,flush:'sync'})
onUnmounted(clear)
async function open(file,source=example){
 const key=++version
 loading.value=true;error.value=''
 try{
   if(file?.name.endsWith('.json')){
     if(file.size>120000)throw Error('input')
     const data=JSON.parse(await file.text())
     if(issue(data))throw Error('input')
     if(key===version)p.value=data
     return
   }
   const stream=file?file.stream():(await fetch(withBase(source))).body
   const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader()
   const chunks=[]
   let n=0
   for(;;){
     const {value,done}=await reader.read()
     if(done)break
     if((n+=value.length)>limit||version!==key){await reader.cancel();throw Error('input')}
     chunks.push(value)
   }
   const data=unpack(await new Blob(chunks).arrayBuffer())
   if(key!==version)return
   p.value=data.p
   restore?.(data)
   rows.value=data.rows;index.value=data.rows.length-1
   origin.value=file?'file':'sample'
 }catch{if(key===version)error.value=errors.input}
 finally{if(key===version)loading.value=false}
}
onMounted(()=>open())
async function download(){
 const stream=new Blob([pack(toRaw(p.value),rows.value)]).stream().pipeThrough(new CompressionStream('gzip'))
 save(filename,await new Response(stream).blob())
}
function run(){
 clear()
 busy.value=true;start=performance.now();elapsed.value=0
 const key=version
 clock=setInterval(()=>elapsed.value=(performance.now()-start)/1000,200)
 try{
 const job=worker=createWorker()
 worker.onerror=()=>{if(version===key&&worker===job){stop();error.value=errors.step}}
 worker.onmessage=({data})=>{
   if(key!==version||worker!==job)return
   if(receive?.(data))return
   if(data.row){
     const last=index.value>=rows.value.length-1
     rows.value=[...rows.value,data.row]
     if(last)index.value=rows.value.length-1
   }else{
     elapsed.value=(performance.now()-start)/1000;stop()
     if(data.error)error.value=errors[data.error]||errors.step
     else origin.value='done'
   }
 }
 job.postMessage(payload?payload(toRaw(p.value)):toRaw(p.value))
 }catch{stop();error.value=errors.step}
}
function pause(){
 paused.value=!paused.value
 worker.postMessage(paused.value?'pause':'resume')
}
 return {p,config,origin,error,loading,busy,paused,elapsed,rows,index,playing,instance,problem,bad,row,pick,play,stop,open,download,run,pause}
}
