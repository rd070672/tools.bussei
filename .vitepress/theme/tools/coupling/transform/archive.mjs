import {issue} from './settings.mjs'
import {stride,loading,savedSteps} from './transform.mjs'
export function pack(p,rows){
 const steps=savedSteps(p)
 // A legacy recording can lack the turning point. Preserve its sampling on export.
 const format=rows.every((r,i)=>r.stats.step===steps[i])?'PF-FEM/2':'PF-FEM/1'
 const info=new TextEncoder().encode(JSON.stringify({format,p,stats:rows.map(r=>r.stats)}))
 const data=new ArrayBuffer(4+Math.ceil(info.length/4)*4+rows.length*(4*p.n*p.n+3)*4)
 new DataView(data).setUint32(0,info.length,true)
 new Uint8Array(data,4,info.length).set(info)
 let index=1+Math.ceil(info.length/4)
 for(const {a,b,u} of rows)for(const v of [a,b,u]){
   new Float32Array(data,4*index,v.length).set(v);index+=v.length
 }
 return data
}
export function unpack(buf){
 const len=new DataView(buf).getUint32(0,true)
 const {format,p,stats}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)))
 if(issue(p)||!['PF-FEM/1','PF-FEM/2'].includes(format)||!Array.isArray(stats)||!stats.length)throw Error('input')
 const steps=format==='PF-FEM/2'?savedSteps(p):Array.from({length:1+Math.ceil(p.steps/stride(p))},(_,i)=>Math.min(i*stride(p),p.steps))
 if(stats.length>steps.length)throw Error('input')
 const N=p.n*p.n
 let offset=4+Math.ceil(len/4)*4
 if(buf.byteLength!==offset+4*stats.length*(4*N+3))throw Error('input')
 function read(n){
   const a=new Float32Array(buf,offset,n)
   offset+=a.byteLength
   if(!a.every(Number.isFinite))throw Error('input')
   return a
 }
 const rows=stats.map((s,i)=>{
   if(s.step!==steps[i]||s.time!==s.step*p.dt||s.temp!==loading(p,s.step).temp||s.load!==loading(p,s.step).load||!Object.values(s).every(Number.isFinite)||
      !['hot','fast'].every(k=>Number.isInteger(s[k])&&s[k]>=0&&s[k]<N)||
      !['time','temp','phaseA','phaseB','phase','sx','sy','tau','xx','yy','xy','total','elastic','chemical','gradient','peak','residual','iterations','loss','work','thermal','balance','sub','backs','change'].every(k=>Number.isFinite(s[k])))throw Error('input')
   const a=read(N),b=read(N),u=read(2*N+3)
   if(a.some((v,k)=>v<0||b[k]<0||v+b[k]>1.000001))throw Error('input')
   return {a,b,u,stats:s}
 })
 return {p,rows}
}
export function csv(fields,p){
 const keys=Object.keys(fields)
 const lines=['x_nm,y_nm,'+keys.join(',')],dx=p.length/p.n
 for(let i=0;i<p.n*p.n;i++)lines.push([(i%p.n+.5)*dx,(Math.floor(i/p.n)+.5)*dx,...keys.map(k=>fields[k][i])].join(','))
 return lines.join('\n')
}
