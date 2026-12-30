import {geometry,beamResponse,elements,fields,assemble} from './plate.mjs'
import {slab} from './opening.mjs'
import {clean} from './settings.mjs'
export function pack(p,bank,rows,direct={}){
 const arrays=[]
 const meta=new TextEncoder().encode(JSON.stringify({format:'Mechanical-1',p,bank,rows,direct},(_,v)=>{
   if(v instanceof Float64Array){
     arrays.push(new Float32Array(v.buffer,v.byteOffset,2*v.length))
     return {doubles:v.length}
   }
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
 const {format,p:raw,bank,rows,direct}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,length)),(_,v)=>{
   if(v?.doubles){
     const n=v.doubles
     if(!Number.isSafeInteger(n)||n<1||offset+8*n>buf.byteLength)throw Error('input')
     const a=new Float64Array(buf.slice(offset,offset+8*n))
     offset+=8*n
     if(!a.every(Number.isFinite))throw Error('input')
     return a
   }
   if(!v?.floatCount)return v
   const a=new Float32Array(buf,offset,v.floatCount)
   offset+=a.byteLength
   if(!a.every(Number.isFinite))throw Error('input')
   return a
 })
 const p=clean(raw)
 if(format!=='Mechanical-1'||offset!==buf.byteLength||!Array.isArray(rows)||!rows.length||rows.length>p.steps+1)throw Error('input')
 const g=geometry(p),d=p.kind==='dft',N=d?0:slab(p).N
 const check=(v,n)=>{if(!(v instanceof Float32Array)||v.length!==n)throw Error('input')}
 const count=Object.keys(bank).length
 function crystal(t){
   if(![t.energy,t.volume,...t.strain].every(Number.isFinite)||t.strain.length!==4)throw Error('input')
   if(p.method==='nep')return
   if(!t.grid.every(n=>Number.isInteger(n)&&n>0)||t.grid.length!==3||!t.history.length||!t.history.every(a=>a.length===2&&a.every(Number.isFinite)))throw Error('input')
   check(t.rho,t.grid.reduce((a,b)=>a*b))
 }
 if(d){
   for(const key of ['h0','h1','h-1','d1','d-1','s1','s-1'])if(!bank[key])throw Error('input')
   for(const [k,c] of Object.entries(bank)){if(!/^[hds]-?[0-7]$/.test(k)||c.key!==k)throw Error('input');crystal(c)}
   for(const c of Object.values(direct))crystal(c)
 }else for(let j=0;j<count;j++){
   const t=bank[j]
   if(t.k!==j||t.delta!==j*p.bin||![t.traction,t.work,t.raw,t.net,t.temperature,t.bridges].every(Number.isFinite))throw Error('input')
   check(t.r,3*N);for(const k of ['U','cn','disp'])check(t[k],N)
 }
 // A packaged DCB example may carry only the full precision displacement.
 // Recover exactly the same element fields as a live run, without redownloading
 // eight dependent stress and strain maps at every load increment.
 if(!d&&rows[0].fields.displacement){
   const el=elements(g),response=beamResponse(p.autoElastic?{...p,young:rows[0].stats.beamE,nu:rows[0].stats.beamNu}:p),fixed=new Map()
   for(const row of rows){
     const u=row.fields.displacement
     if(!(u instanceof Float64Array)||u.length!==2*g.nodes.length)throw Error('input')
     row.fields=fields(u,assemble(g,el,fixed,u,response,false).results)
   }
 }
 rows.forEach(({fields:f,stats:s,joint},i)=>{
   if(s.step!==i||!Object.values(s).every(Number.isFinite)||!Number.isInteger(s.tip)||s.tip<0||s.tip>=(d?g.cells.length:p.columns+1-Math.round(p.columns*p.crack/100)))throw Error('input')
   for(const k of ['u','sx','sy','tau','energy','vm','ex','ey','gamma',...d?['ez','b','d','s','rss','plane','pressure','hydro','ortho','shear','stiff']:[]])check(f[k],k==='u'?g.nodes.length*2:g.cells.length)
   if(!d){
     if(p.autoElastic&&!(s.beamE>0&&s.beamNu>=0&&s.beamNu<.5&&s.elasticSpread<.15))throw Error('input')
     if(!Number.isInteger(s.calls)||s.calls>count||s.calls<2)throw Error('input')
     for(const k of ['opening','traction','damage','loss','maximum'])check(joint[k],p.columns+1-Math.round(p.columns*p.crack/100))
   }
 })
 return {p,bank,rows,direct}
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
