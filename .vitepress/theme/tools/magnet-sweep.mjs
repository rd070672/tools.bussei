// Energies are spatial averages in J/m³. Columns use the same keys in the UI and CSV.
export function seriesFor(p){
 return [
  ['total','合計','#65748b',true],
  ['exchange','交換','#2475cf',p.exchange],
  ['interlayer','層間交換','#bc4758',p.mode==='layers'&&p.interlayer],
  ['demag','反磁場','#b25312',p.demag],
  ['crystal','磁気異方性','#9265c6',p.crystal],
  ['zeeman','ゼーマン','#79881a',p.zeeman],
  ['magnetoelastic','磁気弾性','#008778',p.elastic],
  ['elastic','弾性','#d34d64',p.elastic&&(p.boundary!=='fixed'||p.includeElastic)],
  ['dmi','界面DMI','#bb509f',p.dmi],
  ['surface','界面垂直異方性','#1a98b7',p.surface]
 ].filter(t=>t[3]).map(([key,label,color])=>({key,label,color}))
}

export function sweepRows(frames,series){
 const rows=frames.map(r=>({time:r.time,hx:r.hx,energy:{...r.energies,total:r.E},slope:{},mx:{mx:r.avg[0]},
  before:r.jump?{total:r.E-r.jump,zeeman:r.energies.zeeman-r.jump}:null}))
 // Three-point derivative on a nonuniform B grid, only within a monotone branch.
 for(let i=1;i<rows.length-1;i++){
  const a=rows[i-1],b=rows[i],c=rows[i+1]
  const left=(b.hx-a.hx)/1000,right=(c.hx-b.hx)/1000
  if(left*right<=0)continue
  for(const {key} of series){
   const before=(b.energy[key]-a.energy[key])/left,after=(c.energy[key]-b.energy[key])/right
   b.slope[key]=(right*before+left*after)/(left+right)
  }
 }
 return rows
}
