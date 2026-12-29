import {standard,timing,waveform,isCycle} from './magnetics.mjs'
import {seriesFor,sweepRows} from './magnet-sweep.mjs'
import {keys} from './magnetoelastic.mjs'
import {csvLines} from './simulation-files.mjs'
export {csvLines,download,csvBlob,canvasPng,chartPng} from './simulation-files.mjs'

const strainColumns=['strain_ppm','stress_MPa','free_strain_ppm'].flatMap(label=>keys.map(k=>k.slice(1)+'_'+label))
const strainValues=m=>[...m.strain.map(v=>v*1e6),...m.stress.map(v=>v/1e6),...m.spontaneous.map(v=>v*1e6)]
const coordinates=['time_ps','x_nm','y_nm','mx','my','mz','applied_Bx_mT']
const fields=['applied_Bx_mT','applied_By_mT','applied_Bz_mT']
const averages=['mx','my','mz']
// Export the current frame and all samples received up to the click.
export function exportData(p,frames,index,cells){
 const current=frames[index],last=frames.at(-1),swept=isCycle(p)
 const series=seriesFor(p),terms=series.slice(1).map(s=>s.key)
 const rows=sweepRows(frames,series)
 const settings={...p,...timing(p),waveform:p.zeeman?waveform(p):'off',
  frequencyGHz:swept?p.frequencyGHz??1:'',last_saved_step:last.step,complete:last.step===timing(p).steps}
 const conditions=[...Object.keys(standard),'waveform','last_saved_step','complete']
 const params=conditions.map(k=>settings[k])
 if(p.demag!==false&&p.demagInterval>1){
  conditions.push('demag_max_interval')
  params.push(p.demagInterval)
  if(last.report)settings.demag_report=last.report
 }
 const field=r=>[r.hx,p.zeeman?p.hy:0,p.zeeman?p.hz:0]
 const energyCols=['energy_J_m3',...terms.map(k=>k+'_J_m3')]
 const energy=r=>[r.E,...terms.map(k=>r.energies[k])]
 const slopeCols=series.map(s=>'d_'+s.key+'_dBx_J_m3_T')
 const slope=i=>series.map(s=>rows[i].slope[s.key])
 const heterogeneous=p.mode&&p.mode!=='single'
 const groupCols=heterogeneous?current.groups.flatMap((_,i)=>averages.map(k=>'region'+(i+1)+'_'+k)):[]
 const diagnostics=['max_torque_T','max_exchange_angle_deg','work_J_m3','dissipation_J_m3',...groupCols]
 const valuesFor=r=>[r.maxTorque,p.exchange?r.angle:null,r.work,r.loss,...(heterogeneous?r.groups.flat():[])]
 const geometry=['layer','region','grain','z_nm','thickness_nm','Ms_kA_m']
 const region=c=>c.group?p.others[c.group-1]:p
 const position=c=>[c.layer+1,c.group+1,c.grain,c.z,c.t,region(c).ms]
 if(heterogeneous){
  conditions.push('mode',...['structureSeed','texture','grainCount','diameter','fraction','coupling','interlayer'].filter(k=>k in p))
  params.push(...conditions.slice(params.length).map(k=>p[k]))
  if(p.mode==='nano'){
   settings.actual_fraction_pct=100*cells.filter(c=>c.group===1).length/cells.length
   conditions.push('actual_fraction_pct')
   params.push(settings.actual_fraction_pct)
  }
  for(const [i,q] of p.others?.entries()??[])for(const [k,v] of Object.entries(q)){
   conditions.push('region'+(i+2)+'_'+k);params.push(v)
  }
 }
 if(p.start==='angles'){conditions.push('theta','phi');params.push(p.theta,p.phi)}
 const spatial=(r,i)=>[r.time,cells[i].x,cells[i].y,...r.m.subarray(3*i,3*i+3),r.hx]
 const specs={
  regions:[['time_ps',...groupCols,...fields],r=>[r.time,...r.groups.flat(),...field(r)]],
  'magnetization-time':[['time_ps',...averages,...fields],r=>[r.time,...r.avg,...field(r)]],
  'energy-time':[['time_ps',...energyCols,...fields],r=>[r.time,...energy(r),...field(r)]],
  'mx-field':[[fields[0],'mx','time_ps','my','mz'],r=>[r.hx,r.avg[0],r.time,r.avg[1],r.avg[2]]],
  'energy-field':[[fields[0],'time_ps',...energyCols],r=>[r.hx,r.time,...energy(r)]],
  'energy-derivative':[[fields[0],'time_ps',...slopeCols],(r,i)=>[r.hx,r.time,...slope(i)]],
  mechanics:[['time_ps',...fields,...strainColumns],r=>[r.time,...field(r),...strainValues(r.mechanical)]]
 }
 function* table(id){
  if(id==='domains'||id==='magnetization'){
   const one=id==='magnetization'
   yield [...coordinates,...(heterogeneous?geometry:[]),...(one?conditions:[])]
   for(const r of one?[current]:frames)for(let i=0;i<cells.length;i++){
    const row=spatial(r,i)
    if(heterogeneous)row.push(...position(cells[i]))
    yield one?[...row,...params]:row
   }
  }else if(id==='structure'){
   yield ['x_nm','y_nm',...geometry,...['a','b','c'].flatMap(k=>['x','y','z'].map(d=>k+'_'+d))]
   for(const c of cells)yield [c.x,c.y,...position(c),...c.rotation]
  }else if(id==='trajectory'){
   // Preserve the original leading columns and the common settings on each row.
   yield ['time_ps',...averages,'energy_J_m3',fields[0],...(current.mechanical?strainColumns:[]),
    ...energyCols.slice(1),...(swept?slopeCols:[]),...fields.slice(1),...diagnostics,...conditions,
    ...(current.reference?['reference_mx','reference_my','reference_mz']:[])]
   for(const [i,r] of frames.entries())yield [r.time,...r.avg,r.E,r.hx,...(r.mechanical?strainValues(r.mechanical):[]),
    ...terms.map(k=>r.energies[k]),...(swept?slope(i):[]),...field(r).slice(1),...valuesFor(r),...params,...(r.reference??[])]
  }else{
   const [header,values]=specs[id]
   yield header
   for(const [i,r] of frames.entries())yield values(r,i)
  }
 }
 const charts=['magnetization-time','energy-time']
 if(current.groups.length>1)charts.push('regions')
 if(swept)charts.push('mx-field','energy-field','energy-derivative')
 if(current.mechanical)charts.push('mechanics')
 return {table,charts,settings,stamp:current.time}
}

export async function archive(data,images,signal,progress){
 const {buildZip}=await import('./dft/archive.mjs')
 return buildZip(async({add,skipped})=>{
  await add('settings.json',JSON.stringify({...data.settings,display_time_ps:data.stamp},null,2))
  if(data.settings.mode&&data.settings.mode!=='single')await add('structure.csv',csvLines(data.table('structure')))
  if(images.structure)await add('structure.png',new Uint8Array(await images.structure.arrayBuffer()))
  for(const id of ['trajectory','magnetization',...data.charts]){
   await add(id+'.csv',csvLines(data.table(id)))
   if(images[id])await add(id+'.png',new Uint8Array(await images[id].arrayBuffer()))
   else if(id!=='trajectory')skipped.push(id+'.png')
  }
  // Stream the full space-time data without constructing a multi-million-row array.
  await add('domains.csv',csvLines(data.table('domains')))
 },signal,progress)
}
