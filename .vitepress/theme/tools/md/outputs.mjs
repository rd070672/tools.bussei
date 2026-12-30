import {downloadResult} from '../../measure.mjs'
import {materials,cycle,adjustable} from './presets.mjs'
import {pairParameters} from './forces.mjs'
import {tables} from './eam.mjs'

export function inspection(p,meta,frames,pos){
 const {species}=materials[p.material]
 const span=Math.min(...frames.flatMap(f=>Array.from(f.L).slice(0,p.dim)))
 const firstShell=(p.structure==='bcc'?1.075:1.2)*meta.spacing
 const cut=meta.periodic?Math.min(firstShell,span*.48):firstShell
 return {source:'MD · '+p.material+' · '+p.ensemble,dim:p.dim,cut,position:pos,fromMD:true,frames:frames.map(({step,time,L,r})=>({
  step,time,L:meta.periodic?Array.from(L):null,unwrapped:true,
  atoms:Array.from(meta.types,(t,i)=>({key:i+1,el:species[t],mass:meta.masses[i],fixed:[1,2].includes(meta.groups[i]),r:Array.from(r.slice(3*i,3*i+3))}))
 }))}
}
export function xyz(p,meta,frames){
 const {species}=materials[p.material]
 return frames.map(({step,L,r})=>{
  const [x,y,z]=L
  const cell=meta.periodic?'Lattice="'+[x,0,0,0,y,0,0,0,z].join(' ')+'" ':''
  const lines=[meta.types.length,cell+'Properties=species:S:1:pos:R:3:mass:R:1:bussei_fixed:I:1 step='+step+' time_ps='+step*p.dt/1000+' unwrapped=1 dim='+p.dim+' periodic='+Number(meta.periodic)]
  meta.types.forEach((t,i)=>lines.push([species[t],...r.slice(3*i,3*i+3),meta.masses[i],Number([1,2].includes(meta.groups[i]))].join(' ')))
  return lines.join('\n')
 }).join('\n')+'\n'
}
export function beadDump(p,meta,frames){
 return frames.map(({step,L,r})=>{
  const lines=['ITEM: TIMESTEP',step,'ITEM: NUMBER OF ATOMS',meta.types.length,'ITEM: BOX BOUNDS pp pp pp',...L.map(x=>'0 '+x),'ITEM: ATOMS id mol type xu yu zu']
  meta.types.forEach((t,i)=>lines.push([i+1,p.architecture==='composite'&&t?0:1+Math.floor(i/p.length),t+1,...r.slice(3*i,3*i+3)].join(' ')))
  return lines.join('\n')
 }).join('\n')+'\n'
}
export function dump(meta,frames,material=meta.material){
 const species=materials[material]?.species
 const real=species&&!materials[material].frac
 return frames.map(({step,L,r})=>{
  const lines=['ITEM: TIMESTEP',step,'ITEM: NUMBER OF ATOMS',meta.types.length,'ITEM: BOX BOUNDS pp pp pp',...L.map(x=>'0 '+x),'ITEM: ATOMS id type xu yu zu'+(real?' element':'')+(meta.masses?' mass':'')]
  meta.types.forEach((t,i)=>lines.push([i+1,t+1,...r.slice(3*i,3*i+3),...(real?[species[t]]:[]),...(meta.masses?[meta.masses[i]]:[])].join(' ')))
  return lines.join('\n')
 }).join('\n')+'\n'
}
export function eamFile(p){
 if(p.potential==='eam')return tables[p.material][0]
 if(p.potential==='customEam')return 'potential'+p.eamInput.name.match(/\.eam(?:\.fs|\.alloy)?$/i)[0].toLowerCase()
}
export function canExportInput(p,meta){
 return p.dim===3&&meta.periodic&&!!(adjustable(p.potential)||eamFile(p))&&p.ensemble!=='NPT'&&!cycle(p)
}
export function lammps(p,meta,first){
 if(!canExportInput(p,meta))throw Error('Incompatible settings')
 const pairs=pairParameters(p),m=materials[p.material],morse=p.potential==='morse'
 const table=eamFile(p),mass=m.species.map((el,i)=>(i+1)+' '+(i?(m.massB??m.mass*p.massRatio):m.mass)+' # '+el)
 const data=['Bussei MD: initial state in metal units','',meta.types.length+' atoms',m.species.length+' atom types','',
  ...first.L.map((v,k)=>'0 '+v+' '+['xlo xhi','ylo yhi','zlo zhi'][k]),'','Masses','',
  ...mass,'','Atoms # atomic','']
 meta.types.forEach((t,i)=>data.push([i+1,t+1,...first.r.slice(i*3,i*3+3)].join(' ')))
 data.push('','Velocities','')
 meta.types.forEach((_,i)=>data.push([i+1,...first.velocities.slice(i*3,i*3+3).map(v=>1000*v)].join(' ')))
 const style=table?.endsWith('.fs')?'eam/fs':table?.endsWith('.alloy')?'eam/alloy':'eam'
 const input=['# Bussei MD. Requires '+(table?'MANYBODY':'EXTRA-PAIR')+'.','units metal','atom_style atomic','boundary p p p','read_data structure.data',
  ...(table?['pair_style '+style,'pair_coeff * * '+table+(style==='eam'?'':' '+m.species.join(' ')),...mass.map(s=>'mass '+s)]:
  ['pair_style '+(morse?'morse':'lj')+'/smooth/linear '+meta.cutoff,
  ...pairs.map(({eps,sigma,alpha,r0,cut},i)=>['pair_coeff',i===2?2:1,i?2:1,eps,...(morse?[alpha,r0]:[sigma]),cut].join(' '))]),
  'timestep '+p.dt/1000,'fix integrate all nve']
 if(p.ensemble==='NVT')input.push('fix bath all langevin '+[p.target,p.target,p.tau/1000,1+p.seed%899999999].join(' '))
 input.push('thermo 10','dump traj all custom '+Math.ceil(p.steps/100)+' trajectory.dump id type xu yu zu','run '+p.steps)
 return {input:input.join('\n')+'\n',data:data.join('\n')+'\n'}
}

export function download(name,text){
 const a=document.createElement('a')
 a.download=name
 a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
 downloadResult(a)
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
