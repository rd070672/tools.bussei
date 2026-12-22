// Te sublattice only. Do not reconstruct a periodic cell from this excerpt.
export const teCut=5.2
export const structures=['BCC','FCC','HCP','Other']
export const teColors={BCC:'#60a5fa',FCC:'#34d399',HCP:'#ff8567',Other:'#a0a0a0',Excluded:'#a0a0a0'}

function near(a,b){
 const x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2]
 return x*x+y*y+z*z<teCut*teCut
}

// Sparse template matches for the supplied trajectory. Array indices refer to
// the original atom order, including the Ge and Sb sites.
export function matchTe(atoms,ptm){
 const sites=atoms.flatMap((a,i)=>a.el==='Te'?[i]:[])
 const out=[]
 for(const i of sites){
  const r=atoms[i].r,v=[]
  for(const j of sites)if(j!==i&&near(r,atoms[j].r))v.push(atoms[j].r.map((x,k)=>x-r[k]))
  if(v.length<12)continue
  const {label,rms}=ptm(v,.20,false)
  if(label!=='Other')out.push([i,label,+rms.toFixed(8)])
 }
 return out
}

export function teFrame(atoms,matches,limit){
 const labels=atoms.map(a=>a.el==='Te'?'Other':'Excluded')
 const counts={BCC:0,FCC:0,HCP:0,Other:labels.filter(k=>k==='Other').length}
 const active=new Set()
 for(const [i,type,rms] of matches){
  if(rms>limit)continue
  labels[i]=type
  counts[type]++
  counts.Other--
  active.add(i)
 }
 // Same local structure and within the first Te–Te shell. No grain
 // orientation or identity is assumed across successive frames.
 let largest=0
 const size=new Uint16Array(atoms.length)
 for(const i of active){
  const group=new Set([i])
  active.delete(i)
  for(const j of group)for(const k of active){
   if(labels[j]===labels[k]&&near(atoms[j].r,atoms[k].r)){
    group.add(k)
    active.delete(k)
   }
  }
  for(const j of group)size[j]=group.size
  largest=Math.max(largest,group.size)
 }
 return {labels,counts,size,largest,classified:counts.BCC+counts.FCC+counts.HCP}
}

export function growth(frames,rows,limit){
 const data=frames.map(({atoms},i)=>teFrame(atoms,rows[i],limit))
 const peak=Math.max(...data.map(r=>r.largest))
 const first=data.findIndex(r=>r.largest>=3)
 return {data,first,peak:data.findIndex(r=>r.largest===peak)}
}
