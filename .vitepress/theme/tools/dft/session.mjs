import {cell,gridCount} from './crystal.mjs'
import {relaxationPlan} from './relaxation.mjs'
import {plan,series,trialPlan} from './scf.mjs'

// Keep the SCF density, chemical potential, iteration history and band path intact.
// Only k-space quadratures consume the alternate spectrum.
export function spectrum(row){
  const mesh=row?.analysis?.active&&row.analysis.mesh
  if(!mesh)return row
  return {...row,scf:row,p:{...row.p,mesh:mesh.n,shift:false},levels:mesh.levels,
    transitions:mesh.transitions,kCount:mesh.count}
}
export function settings(row){
  const {active,mesh,plane,view}=row.analysis||{}
  return {mesh:active&&mesh?'NSCF':'SCF',scf:{n:row.p.mesh,count:row.kCount,shift:row.p.shift},
    fixedDensity:mesh&&{n:mesh.n,count:mesh.count,residual_eV:mesh.error,mu_eV:row.step.mu},
    plane:plane&&{kz:plane.kz,division:plane.div,residual_eV:plane.result.pathError},view}
}
export function viewDefaults(){
 return {density:{axis:2,position:0,magnetic:false,primitive:false,atoms:true,atoms3D:false,zoom:1,mode:'2D',percent:15,az:-.62,el:.44},
  fermi:{kz:0,offset:0,spin:-1,div:6},surface:{offset:0,band:-1,first:true,rainbow:false,az:.68,el:.52},
  transport:{kg:false,column:0,temperature:300,tau:10,width:.05,pick:0,warp:.0107},
  pdos:{site:0,spin:-1,total:true,orbital:'split'},fat:{site:0,spin:-1,total:true,orbital:'split'},
  structure:{primitive:false,links:true,labels:false,az:-.62,el:.44}}
}
export function deviceHints(nav={}){
 const ram=Number(nav.deviceMemory)||null,threads=Number(nav.hardwareConcurrency)||null
 return {ram,threads,mb:ram?Math.min(250,Math.max(60,ram*48)):150,
   work:threads&&threads<=4||ram&&ram<=2?45000:threads>=8&&ram>=8?180000:95000}
}
export function loadEstimate(p,device,count=0){
 const batch=count?[p]:series(p)
 let mb=0,retained=0,work=0
 for(const x of batch){
  const q=plan(x),nk=count||q.points.length
  const samples=nk*q.spin
  const m=gridCount(q.n)
  // NSCF solves one point at a time but retains transitions and orbital weights.
  const extra=count?samples*q.nb*(q.nb*96+cell(x).atoms.length*9*8+240)/1e6:0
  mb=Math.max(mb,q.mb+retained+extra)
  retained+=8*m*q.spin/1e6
  work+=q.pw*q.nb*samples
 }
 if(!count&&p.task==='volume'&&batch.length===1){
   work*=relaxationPlan(p).limit
   mb=Math.max(mb,trialPlan(p).mb)
 }
 return {mb:Math.ceil(mb),work,highMemory:mb>=device.mb,highWork:work>=device.work}
}
