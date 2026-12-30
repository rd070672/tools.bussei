import {clean} from './settings.mjs'
export function pack(p,bank,rows){
 const arrays=[]
 const meta=new TextEncoder().encode(JSON.stringify({format:'Optic-1',p,bank,rows},(_,v)=>{
   if(!(v instanceof Float32Array))return v
   arrays.push(v)
   return {floatCount:v.length}
 }))
 const start=1+Math.ceil(meta.length/4)
 const buf=new ArrayBuffer((start+arrays.reduce((s,a)=>s+a.length,0))*4)
 new DataView(buf).setUint32(0,meta.length,true)
 new Uint8Array(buf,4,meta.length).set(meta)
 let offset=start
 for(const a of arrays){new Float32Array(buf,4*offset,a.length).set(a);offset+=a.length}
 return buf
}
export function unpack(buf){
 const length=new DataView(buf).getUint32(0,true)
 let offset=4+4*Math.ceil(length/4)
 const {format,p:raw,bank,rows}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,length)),(_,v)=>{
   if(!v?.floatCount)return v
   const a=new Float32Array(buf,offset,v.floatCount)
   offset+=a.byteLength
   if(!a.every(Number.isFinite))throw Error('input')
   return a
 })
 const p=clean(raw)
 if(format!=='Optic-1'||offset!==buf.byteLength||!Array.isArray(rows)||!rows.length||rows.length>p.steps+1)throw Error('input')
 for(const [k,pair] of Object.entries(bank)){
   if(!Number.isInteger(+k)||pair.length!==2)throw Error('input')
   for(const [j,t] of pair.entries()){
     if(t.q!==k*p.spacing||t.smear!==(j?p.hot:p.cold)||!(t.rho instanceof Float32Array)||t.grid.length!==3||
      !t.grid.every(v=>Number.isInteger(v)&&v>0)||t.grid.reduce((a,b)=>a*b)!==t.rho.length||
      ![t.energy,t.force,t.ef,t.volume,t.ne,t.excited,t.residual,t.it].every(Number.isFinite)||
      !t.history.every(a=>a.length===2&&a.every(Number.isFinite))||
      !t.levels.every(a=>a.length===7&&a.every(Number.isFinite)))throw Error('input')
   }
 }
 rows.forEach(({frame,stats},i)=>{
   const k=Math.floor(stats.q/p.spacing)
   if(stats.step!==i||stats.time!==p.dt*i||!bank[k]||!bank[k+1]||!bank[0]||
     ![...Object.values(stats),stats.w,stats.q].every(Number.isFinite))throw Error('input')
   if(i%p.stride===0||i===p.steps||frame){
     for(const a of [frame.r,frame.v,frame.f])if(!(a instanceof Float32Array)||a.length!==24*p.cells**3)throw Error('input')
   }
 })
 return {p,bank,rows}
}
export async function restore(file){
 const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
 const out=[]
 let size=0
 for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if((size+=value.byteLength)>350e6){await reader.cancel();throw Error('input')}
   out.push(value)
 }
 return unpack(await new Blob(out).arrayBuffer())
}
