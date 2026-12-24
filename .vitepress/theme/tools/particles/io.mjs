import {file,jsonFile,canvasPng} from '../simulation-files.mjs'
import {gridContent} from '../em/export.mjs'
import {bases,sites} from './grid.mjs'
import {mc,mcDefaults,mcControls} from './models.mjs'
import {checkMC} from './mc.mjs'
import {plasma as plasmaMenu,plasmaDefaults,plasmaControls,checkPlasma} from './plasma-models.mjs'
function crystal(p,data,poscar){
 const basis=bases[p.lattice]||[[0,0,0]],depth=bases[p.lattice]?p.nz:1
 const coords=Array.from(data,(a,i)=>{
  const s=Math.floor(i/(p.n*p.h)),[u,v,w]=basis[s%basis.length]
  const y=i/p.n|0
  return {a,x:i%p.n+u,y:y%p.h+v,z:Math.floor(s/basis.length)+w}
 })
 const tri=p.lattice==='tri'
 const names=['A','B','C']
 if(!poscar)return [data.length,'Reduced lattice units; A B C are model species',...coords.map(t=>[names[t.a],t.x+(tri?.5*t.y:0),t.y*(tri?Math.sqrt(.75):1),t.z].join(' '))].join('\n')
 const counts=names.map((_,j)=>coords.filter(t=>t.a===j).length)
 return ['Model alloy; assign species and lattice constant before DFT','1.0',p.n+' 0 0','0 '+p.h+' 0','0 0 '+depth,names.filter((_,i)=>counts[i]).join(' '),counts.filter(Boolean).join(' '),'Direct',
  ...coords.sort((a,b)=>a.a-b.a).map(q=>[q.x/p.n,q.y/p.h,q.z/depth].join(' '))].join('\n')+'\n'
}
export function resultFiles(p,r,f,canvas,plasma,restart,poscar){
 const items=[
  file(p.model+'.png','PNG',()=>canvasPng(canvas)),
  jsonFile(p.model+'-json.json','条件 JSON',()=>({version:1,p,metrics:r.metrics,step:f?.step}))
 ]
 if(restart&&r.checkpoint)items.push(jsonFile(p.model+'-restart.json','再開 JSON',()=>({version:1,p,metrics:r.metrics,checkpoint:r.checkpoint})))
 if(r.frames.length){
  const keys=Object.keys(f.stats)
  items.push(file(p.model+'.csv','時系列 CSV',()=>[['step',...keys],...r.frames.map(v=>[v.step,...keys.map(k=>v.stats[k])])]))
 }
 if(r.path)items.push(file('orbit.csv','軌道 CSV',()=>[['x_mm','y_mm','z_mm','t_ns'],...r.path]))
 if(f?.points)items.push(file('phase.csv','位相空間 CSV',()=>[['x_lambdaD','v_thermal'],...Array.from({length:f.points.length/2},(_,i)=>[f.points[2*i],f.points[2*i+1]])]))
 if(r.ions)items.push(file('impacts.csv','入射粒子 CSV',()=>[['energy_eV','angle_deg'],...r.ions]))
 if(r.profile&&plasma)items.push(file('sheath.csv','シース CSV',()=>[Object.keys(r.profile[0]),...r.profile.map(Object.values)]))
 if(!plasma){
  for(const ext of ['npy','vtk'])items.push(file(p.mode+'.'+ext,ext.toUpperCase(),()=>gridContent(ext,{n:p.n,h:f.data.length/p.n,dx:1000},f.data,p.mode)))
  if(p.mode==='alloy'&&p.lattice!=='honey')items.push(file('alloy.xyz','XYZ',()=>crystal(p,f.data,false)))
  if(poscar)items.push(file('POSCAR','POSCAR',()=>crystal(p,f.data,true)))
 }
 return items
}
// Accept the same fields as the form, never arbitrary extra state.
export function restore(text,plasma){
 const source=JSON.parse(text)
 if(source.version!==1)throw Error()
 const {p:input,checkpoint:s}=source,menu=plasma?plasmaMenu:mc
 if(typeof input.mode!=='string'||typeof input.model!=='string'||!Object.hasOwn(menu,input.mode)||!Object.hasOwn(menu[input.mode][1],input.model))throw Error()
 const p=(plasma?plasmaDefaults:mcDefaults)(input.mode,input.model),raw={...p}
 // Resolve dependent options from the file, but keep inactive parameters at their defaults.
 for(const k of (plasma?plasmaControls:mcControls)(input).flat()){
  if(typeof input[k]!==typeof p[k]||typeof p[k]==='number'&&!Number.isFinite(input[k]))throw Error()
  raw[k]=input[k]
 }
 if(p.mode==='grain'&&input.imported!=null)raw.imported=input.imported
 if(plasma){checkPlasma(raw);return {p:raw}}
 if(raw.imported&&(!Array.isArray(raw.imported)||raw.imported.some(x=>!Number.isInteger(x)||x< -1||x>raw.grains)))throw Error()
 checkMC(raw)
 const N=sites(raw)
 if(!Number.isSafeInteger(N)||N>65536||N<=0)throw Error()
 if(!s)return {p:raw}
 if(!Number.isSafeInteger(s.step+raw.steps)||!Number.isSafeInteger(s.step)||s.step<0||!Number.isInteger(s.rng))throw Error()
 const state=s.state
 const expect={spin:['a','x','y'],alloy:['a'],grain:['a'],kinetic:['a','dx','dy','ids','walkAt'],perc:[]}
 for(const k of expect[p.mode]){
  const v=state[k]
  if(!Array.isArray(v)||v.length!==(k==='walkAt'?(p.model==='couple'?Math.floor(raw.n/2)*raw.h:raw.atoms):N)||!v.every(Number.isFinite))throw Error()
  if(k==='walkAt'&&v.some(i=>!Number.isInteger(i)||i<0||i>=N))throw Error()
 }
 if(p.mode==='spin'&&raw.method==='wolff'&&state.a.some(v=>Math.abs(v)!==1))throw Error()
 if(p.mode==='alloy'&&state.a.some(v=>!Number.isInteger(v)||v<0||v>(p.model==='ternary'?2:1)))throw Error()
 if(p.mode==='grain'&&state.a.some(v=>!Number.isInteger(v)||v< -1||v>raw.grains+raw.nuclei))throw Error()
 if(p.mode==='kinetic'&&(state.ids.some(v=>!Number.isInteger(v)||v< -1||v>=N)||state.a.some(v=>!Number.isInteger(v)||v<0||v>2147483647)))throw Error()
 if(p.mode==='kinetic'&&!['time','sum','events'].every(k=>Number.isFinite(state[k])))throw Error()
 if(p.mode==='perc'&&!['trials','lr','tb','G'].every(k=>Number.isFinite(state[k])))throw Error()
 return {p:raw,checkpoint:s}
}
