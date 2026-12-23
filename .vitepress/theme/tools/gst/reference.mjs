import {analyze,parse} from '../trajectory.mjs'
import {rings} from '../trajectory-local.mjs'

export const runs=['glass','liquid'].flatMap(phase=>[1,2,3,4,5].map(i=>phase+'GAP00'+i))
export async function reference(name){
 if(!runs.includes(name))throw Error('GAP')
 const r=await fetch('/tools/gst/'+name+'.xyz')
 if(!r.ok)throw Error('GAP')
 const frames=parse(await r.text())
 if(frames.length!==21||frames.some(f=>f.L?.[0]!==21.651||f.atoms.length!==315))throw Error('GAP')
 return frames
}
export function countRings({atoms,L},cut,periodic){
 const cell=periodic?L:null
 const g=rings(atoms,cell,analyze(atoms,cell,cut).adj,6,true)
 return [g[4].length,g[6].length]
}
export const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
export function stats(traces){
 const centers=traces.map(mean),avg=mean(centers)
 return [avg,Math.sqrt(centers.reduce((s,x)=>s+(x-avg)**2,0)/(centers.length-1))]
}
