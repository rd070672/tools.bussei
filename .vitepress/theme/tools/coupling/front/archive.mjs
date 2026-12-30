// Length-prefixed JSON manifest followed by aligned, little-endian arrays.
// The archive can be imported after a run without executing any solver code.
import {all,plan,issue} from './settings.mjs'
const keys=['metal','boundary','shape',...all.map(a=>a[0])]
export function clean(source){
  const p=Object.fromEntries(keys.map(k=>[k,source[k]]))
  p.autoHeat=source.autoHeat===true
  if(source.outer!=null)p.outer=source.outer
  if(source.nep===true)p.nep=true
  if(source.eam&&!p.nep) {
    if(typeof source.eam.text!=='string'||typeof source.eam.name!=='string')throw Error('file')
    p.eam={name:source.eam.name,text:source.eam.text}
  }
  if(issue(p,p.eam?0:undefined))throw Error('file')
  return p
}

export function pack(p,rows) {
  const segments=[]
  const json=JSON.stringify({format:'md-pf-1',p,rows},(_,v)=>{
    if(!ArrayBuffer.isView(v))return v
    segments.push(v)
    return {array:v.BYTES_PER_ELEMENT,length:v.length}
  })
  const header=new TextEncoder().encode(json)
  const size=n=>Math.ceil(n/4)*4
  const buffer=new Uint8Array(4+size(header.length)+segments.reduce((s,v)=>s+size(v.byteLength),0))
  new DataView(buffer.buffer).setUint32(0,header.length,true)
  buffer.set(header,4)
  let offset=4+size(header.length)
  for(const a of segments){
    buffer.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),offset)
    offset+=size(a.byteLength)
  }
  return buffer
}

export function unpack(buffer){
  const length=new DataView(buffer).getUint32(0,true)
  let offset=4+4*Math.ceil(length/4)
  const text=new TextDecoder().decode(new Uint8Array(buffer,4,length))
  const {format,p:input,rows}=JSON.parse(text,(_,v)=>{
    if(!v?.array)return v
    const a=v.array===2?new Uint16Array(buffer,offset,v.length):new Float32Array(buffer,offset,v.length)
    offset+=4*Math.ceil(a.byteLength/4)
    return a
  })
  if(format!=='md-pf-1'||offset!==buffer.byteLength)throw Error('file')
  const p=clean(input),{N}=plan(p)
  if(!Array.isArray(rows)||!rows[0]?.snapshot||rows.length>p.steps+1)throw Error('file')
  for(const [i,row] of rows.entries()){
    if(row.stats.index!==i||!Object.values(row.stats).every(Number.isFinite)||!Array.isArray(row.trials))throw Error('file')
    if(p.autoHeat&&!(row.stats.thermalK>0&&row.stats.thermalK===rows[0].stats.thermalK&&row.stats.qCrystal-row.stats.qMelt>.25))throw Error('file')
    const s=row.snapshot
    if(!s)continue
    function check(a,n){
      if(!ArrayBuffer.isView(a)||a.length!==n||!a.every(Number.isFinite))throw Error('file')
    }
    for(const key of ['r','v','q','cn','U','F','speed','disp']) check(s.atoms[key],key==='r'||key==='v'?3*N:N)
    for(const a of [s.phi,s.T,s.change])check(a,p.n**2)
    if(s.profile.length!==5)throw Error('file')
    for(const a of s.profile)check(a,p.bins)
    check(s.rdf,p.rdfBins)
  }
  return {p,rows}
}
