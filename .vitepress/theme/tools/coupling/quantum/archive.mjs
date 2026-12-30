import {issue,signature} from './settings.mjs'
import {conversion} from './solve.mjs'

// Keep spinor matrices in float64. Tiny anisotropies depend on the
// difference between two large band sums.
export function pack(p,rows,bank){
 const chunks=[]
 const info=new TextEncoder().encode(JSON.stringify({format:'DFT-LLG/1',p,rows,bank},(_,x)=>{
   if(!ArrayBuffer.isView(x))return x
   chunks.push(x)
   return {precision:x.BYTES_PER_ELEMENT,count:x.length}
 }))
 const bytes=n=>Math.ceil(n/8)*8
 const buf=new ArrayBuffer(chunks.reduce((s,v)=>s+bytes(v.byteLength),bytes(info.length+4)))
 new DataView(buf).setUint32(0,info.length,true)
 new Uint8Array(buf,4,info.length).set(info)
 let offset=bytes(info.length+4)
 for(const v of chunks){
   new Uint8Array(buf,offset,v.byteLength).set(new Uint8Array(v.buffer,v.byteOffset,v.byteLength))
   offset+=bytes(v.byteLength)
 }
 return buf
}
export function unpack(buf){
 const n=new DataView(buf).getUint32(0,true)
 let offset=Math.ceil((4+n)/8)*8
 const {format,p,rows,bank:b}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)),(_,v)=>{
   if(!v?.precision)return v
   if(![4,8].includes(v.precision)||!Number.isSafeInteger(v.count)||v.count<1)throw Error('input')
   const t=new (v.precision===4?Float32Array:Float64Array)(buf,offset,v.count)
   if(!t.every(Number.isFinite))throw Error('input')
   offset+=Math.ceil(t.byteLength/8)*8
   return t
 })
 const vec=(v,n)=>v.length===n&&v.every(Number.isFinite)
 if(offset!==buf.byteLength||issue(p)||format!=='DFT-LLG/1'||signature(p)!==b.key||!(b.ms>0)||
   Math.abs(b.volume-conversion(p,b).volume)>1e-6||conversion(p,b).warning||
   !vec(b.grid,3)||b.grid.some(v=>v<1||!Number.isInteger(v))||!vec(b.density,2*b.grid.reduce((a,x)=>a*x))||
   !Array.isArray(rows)||!rows.length||rows.length>p.steps+1||b.blocks.length!==p.mesh**3||
   b.blocks.some(r=>!Array.isArray(r.es)||r.es.length>100||r.L.length!==3||!r.L.every(t=>t instanceof Float64Array&&t.length===2*r.es.length**2))||
   !b.check.length||!b.train.length||!b.history.length||!b.levels.length||
   rows.some(({stats:s,m,k},i)=>s.step!==i||!Object.values(s).every(Number.isFinite)||!vec(k,5)||!(m instanceof Float32Array)||m.length!==3*p.n**2||
     m.some((v,j)=>j%3===0&&Math.abs(Math.hypot(v,m[j+1],m[j+2])-1)>1e-5)))throw Error('input')
 return {p,rows,bank:b}
}
export function csv(fields,p){
 const keys=Object.keys(fields)
 const lines=['x_nm,y_nm,'+keys.join(',')],dx=p.length/p.n
 for(let i=0;i<p.n*p.n;i++)lines.push([(i%p.n+.5)*dx,(Math.floor(i/p.n)+.5)*dx,...keys.map(k=>fields[k][i])].join(','))
 return lines.join('\n')
}
