import {clean} from './settings.mjs'
import {bracket} from './electronic.mjs'
export function pack(p,bank,rows){
 const arrays=[]
 const meta=new TextEncoder().encode(JSON.stringify({format:'SiGe-1',p,bank,rows},(_,v)=>{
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
 const p=clean({method:'dft',...raw})
 if(format!=='SiGe-1'||offset!==buf.byteLength||!Array.isArray(rows)||!rows.length||rows.length>p.steps+1)throw Error('input')
 for(const [k,s] of Object.entries(bank)){
   if(!Number.isInteger(s.key)||String(s.key)!==k||s.key<0||s.key>p.parts||s.x!==s.key/p.parts||
     !Number.isFinite(s.F)||s.cells.length!==3)throw Error('input')
   for(const [j,t] of s.cells.entries()){
     if((!s.key&&j!==0)||(s.key===p.parts&&j!==2)){if(t)throw Error('input');continue}
     if(p.method==='nep'){
       if(t.j!==j||t.site.length!==2||![t.F,t.pressure,t.maxForce,...t.site].every(Number.isFinite))throw Error('input')
       continue
     }
     if(t.j!==j||!(t.rho instanceof Float32Array)||t.grid.length!==3||
       !t.grid.every(v=>Number.isInteger(v)&&v>0)||t.grid.reduce((a,b)=>a*b)!==t.rho.length||
       ![t.F,t.ef,t.volume,t.ne,t.gap,t.residual].every(Number.isFinite)||
       !t.history.every(a=>a.length===2&&a.every(Number.isFinite))||
       !t.levels.every(a=>a.length===7&&a.every(Number.isFinite)))throw Error('input')
   }
 }
 rows.forEach(({c,model,stats},i)=>{
   if(p.autoGradient&&!(stats.gradientK>0))throw Error('input')
   if(p.renorm&&(!Number.isFinite(model.thermal?.shift)||model.thermal.sites.length!==3||
     !model.thermal.sites.every(t=>[t.minus,t.plus,t.probability,t.F].every(Number.isFinite))))throw Error('input')
   if(stats.index!==i||!(c instanceof Float32Array)||c.length!==p.n**2||!c.every(x=>x>0&&x<1)||
     ![...Object.values(stats),model.L0,model.L1,stats.rich,stats.poor].every(Number.isFinite)||
     !model.keys.every(k=>bank[k])||![stats.poor,stats.rich].every(x=>bracket(x,p.parts).every(k=>model.keys.includes(k))))throw Error('input')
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
