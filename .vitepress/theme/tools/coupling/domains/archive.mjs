import {issue} from './settings.mjs'
import {stride} from './solve.mjs'
export function pack(p,rows){
 const info=new TextEncoder().encode(JSON.stringify({format:'PF-LLG/1',p,stats:rows.map(r=>r.stats)}))
 const data=new ArrayBuffer(4+Math.ceil(info.length/4)*4+rows.length*(4*p.n*p.n)*4)
 new DataView(data).setUint32(0,info.length,true)
 new Uint8Array(data,4,info.length).set(info)
 let index=1+Math.ceil(info.length/4)
 for(const {c,m} of rows)for(const v of [c,m]){
   new Float32Array(data,4*index,v.length).set(v);index+=v.length
 }
 return data
}
export function unpack(buf){
 const len=new DataView(buf).getUint32(0,true)
 const {format,p,stats}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)))
 if(issue(p)||format!=='PF-LLG/1'||!Array.isArray(stats)||!stats.length||stats.length>1+Math.ceil(p.steps/stride(p)))throw Error('input')
 const N=p.n*p.n
 let offset=4+Math.ceil(len/4)*4
 if(buf.byteLength!==offset+4*stats.length*(4*N))throw Error('input')
 function read(n){
   const a=new Float32Array(buf,offset,n)
   offset+=a.byteLength
   if(!a.every(Number.isFinite))throw Error('input')
   return a
 }
 const rows=stats.map((s,i)=>{
   if(s.step!==Math.min(i*stride(p),p.steps)||!Object.values(s).every(Number.isFinite)||
      !['time','spinTime','mean','min','max','deviation','mx','my','mz','Ms','projection','length','magnetic','chemical','boundary','exchange','anis','demag','zeeman','total','torque','overlap','alignment','muRms','rate','dPF','dMag','subs','it','cuts','backs','norm'].every(k=>Number.isFinite(s[k])))throw Error('input')
   const c=read(N),m=read(3*N)
   if(c.some((v,k)=>v<0||v>1||Math.abs(Math.hypot(m[k*3],m[k*3+1],m[k*3+2])-1)>.00001))throw Error('input')
   return {c,m,stats:s}
 })
 return {p,rows}
}
export function csv(fields,p){
 const keys=Object.keys(fields)
 const lines=['x_nm,y_nm,'+keys.join(',')],dx=p.length/p.n
 for(let i=0;i<p.n*p.n;i++)lines.push([(i%p.n+.5)*dx,(Math.floor(i/p.n)+.5)*dx,...keys.map(k=>fields[k][i])].join(','))
 return lines.join('\n')
}
