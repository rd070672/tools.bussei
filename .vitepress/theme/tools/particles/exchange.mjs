import {polymer,modeOf,models} from './particles.mjs'
import {beadDefaults,beadFields,validateBeads,architectures,lengths,chainCounts} from '../md/coarse.mjs'

// Version 2 of the old MD page stored selected option indices and numeric
// strings. Decode the complete chain configuration before changing the UI.
export function chainSettings(hash){
 if(!hash.startsWith('#settings='))return
 const invalid=()=>{throw Error('高分子鎖の設定を確認してください。')}
 if(hash.length>7900)invalid()
 let state
 try{state=JSON.parse(decodeURIComponent(hash.slice(10)))}catch{invalid()}
 const cells=state?.[1]
 if(state?.[0]!==2||!Array.isArray(cells))invalid()
 let i=0
 function next(kind){
  const entry=cells[i++]
  if(!Array.isArray(entry)||entry[0]!==kind)invalid()
  const v=entry[1]
  if(kind==='s'?!Number.isInteger(v):typeof v!=='string'||!v.trim())invalid()
  return Number(v)
 }
 if(![7,0].includes(next('s')))invalid()
 const p=beadDefaults()
 p.architecture=Object.keys(architectures)[next('s')]
 p.length=lengths[next('s')]
 p.chains=chainCounts[next('s')]
 p.ensemble=['NVT','NVE'][next('s')]
 for(const key of beadFields(p))p[key]=next('n')
 if(i!==cells.length)invalid()
 validateBeads(p)
 return p
}

// Positions in the analysis tool are in angstrom. Reduced time has no fixed
// conversion to ps and is deliberately not sent as a physical timestamp.
export function trajectory(p,meta,rows,position,nm){
 if(!Number.isFinite(nm)||nm<=0||nm>1e4)throw Error('換算長を確認してください。')
 const mode=modeOf(p),scale=nm*10
 const labels=meta.species??(mode==='composite'?['Bead','Filler']:['A','B'])
 const cut=Math.min(meta.threshold??1.35,...rows.map(f=>Math.min(...f.L)*.49))
 return {source:models[mode][0]+' · '+(polymer(mode)?'σ':'d')+' = '+nm+' nm',dim:3,position,fromMD:true,particles:true,cut:cut*scale,
  frames:rows.map(({step,r,L})=>({step,unwrapped:true,L:L.map(x=>x*scale),
   atoms:Array.from(meta.types,(t,i)=>({key:i+1,el:labels[t],r:Array.from(r.slice(3*i,3*i+3),v=>v*scale)}))}))}
}
