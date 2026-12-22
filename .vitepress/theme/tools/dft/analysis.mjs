import {materials,cell,dimensions,gridCount,ha} from './crystal.mjs'
import {relaxationPlan} from './relaxation.mjs'
import {comparisonCSV} from './alloy.mjs'
import {validComposition} from './composition.mjs'
import {plan,trialPlan,series,spinSeedSteps,maxCutoffEV} from './scf.mjs'

// Solver inputs are in Ry. Preserve exact integer-Ry inputs on a UI round trip.
export const cutoffEV=ry=>Number.isFinite(ry)?Number((ry*ha/2).toFixed(3)):''
export function cutoffRy(ev){
  if(!Number.isFinite(ev))return NaN
  const ry=2*ev/ha,nearest=Math.round(ry)
  return cutoffEV(nearest)===ev?nearest:ry
}

export function problem(p){
  const a=p.structure?.a??materials[p.material]?.[1]
  const integer=(v,l,h)=>Number.isInteger(v)&&v>=l&&v<=h
  if(!(p.a>=a*.75&&p.a<=a*1.25))return 'a'
  if(!(Number.isFinite(p.cut)&&p.cut>=8&&p.cut<=2*maxCutoffEV/ha&&integer(p.mesh,1,8)&&integer(p.bands,2,12)&&
    integer(p.segments,2,16)&&integer(p.iterations,2,120)&&
    p.smear>=.005&&p.smear<=1&&p.mix>=.05&&p.mix<=.9&&
    [1e-3,1e-4,1e-5,1e-6].includes(p.tolerance)))return 'input'
  if(!validComposition(p))return 'input'
  if(p.spin&&!(Number.isFinite(p.moment)&&Math.abs(p.moment)<cell(p).ne))return 'moment'
  if(p.task==='volume'){
    const {variables,mode}=relaxationPlan(p)
    if(!['full','ions','volume'].includes(mode)||![5,7,9].includes(p.points))return 'input'
    if(!variables.length)return 'noPositions'
    if(mode!=='ions'&&!(p.range>=1&&p.range<=12))return 'range'
    if(variables.length>1&&!integer(p.cycles??1,1,3))return 'input'
    if(variables.some(v=>!v.unit)&&!(p.positionRange>=.001&&p.positionRange<=.05))return 'input'
    if(p.material==='Custom'&&mode==='full'&&!(p.angleRange>=.1&&p.angleRange<=5))return 'input'
  }
  if(p.iterations<spinSeedSteps(p)+2)return 'iterations'
  const batch=series(p)
  let retained=0
  for(const v of batch){
    const {mb,n,pw,nb,c}=plan(v)
    if(v.spin&&Math.abs(v.moment)>=c.ne)return 'moment'
    if(n&&p.task==='alloy')retained+=8*gridCount(n)*(p.spin?2:1)/1e6
    if(!n||mb+retained>300)return 'memory'
    if(p.task==='volume'&&batch.length===1&&trialPlan(v).mb>300)return 'memory'
    if(pw<nb*1.4)return 'basis'
  }
  return ''
}
export function dos(r,sigma){
  const lo=Math.floor(Math.min(...r.levels.map(x=>x.e))-r.step.mu-4*sigma)
  const hi=Math.ceil(Math.max(...r.levels.map(x=>x.e))-r.step.mu+4*sigma)
  const n=Math.min(4000,Math.ceil((hi-lo)*5/sigma))
  return Array.from({length:n+1},(_,i)=>{
    const e=lo+i*(hi-lo)/n,t=r.p.spin?[e,0,0]:[e,0]
    for(const {s,w,e:energy} of r.levels){
      const u=(e+r.step.mu-energy)/sigma
      if(Math.abs(u)<7)t[s+1]+=w*Math.exp(-u*u/2)/(sigma*Math.sqrt(2*Math.PI))
    }
    return t
  })
}
// Density is stored on a primitive fractional grid. Rows in the plot have
// increasing fractional coordinate from the bottom upwards.
export function slice(r,axis,fraction,spin){
  const {density}=r,m=gridCount(r.n),dims=dimensions(r.n),n=dims[axis],plane=Math.round(fraction*n)%n
  const [nx,ny]=dims.filter((_,i)=>i!==axis)
  const px=new Float64Array(nx*ny)
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++){
    const pos=[x,y]
    pos.splice(axis,0,plane)
    const [a,b,c]=pos,i=(a*dims[1]+b)*dims[2]+c
    px[y*nx+x]=density[i]+(spin?-1:1)*(density[m+i]??0)
  }
  return {px,plane,n,nx,ny,axes:'uvw'.replace('uvw'[axis],'')}
}
export function edges(r){
  if(r.p.spin||r.ne%2)return null
  const valence=r.levels.filter(x=>x.band===r.ne/2), conduction=r.levels.filter(x=>x.band===r.ne/2+1)
  const v=Math.max(...valence.map(x=>x.e)),c=Math.min(...conduction.map(x=>x.e))
  return {gap:Math.max(0,c-v),direct:Math.min(...conduction.map((x,i)=>x.e-valence[i].e))}
}
export function csv(kind,r,rows,sigma){
  const h=r.history
  switch(kind){
    case 'scf':return [['iteration','E_eV','F_eV','abs_dF_eV','density_residual','mu_eV','moment_muB','occupied_residual_eV','last_occupation','seed_mu_up_eV','seed_mu_down_eV'],...h.map(t=>[t.it,t.energy,t.free,t.delta,t.residual,t.mu,t.moment,t.err,t.tail,t.muUp,t.muDown])]
    case 'levels':return [['k1','k2','k3','spin','band','weight_incl_spin','E_eV','E_minus_mu_eV','occupation','residual_eV'],...r.levels.map(x=>[...x.k,r.p.spin?(x.s?'down':'up'):'both',x.band,x.w,x.e,x.e-r.step.mu,x.occ,x.err])]
    case 'band':return [['distance_2pi_over_a','label','k1','k2','k3','spin','band','E_minus_mu_eV'],...r.dispersion.flatMap(x=>x.energies.flatMap((es,s)=>es.map((e,i)=>[x.distance,x.label,...x.k,r.p.spin?(s?'down':'up'):'both',i+1,e-r.step.mu])))]
    case 'dos':return [r.p.spin?['E_minus_mu_eV','up_per_eV','down_per_eV']:['E_minus_mu_eV','DOS_per_eV'],...dos(r,sigma)]
    case 'series':return r.p.task==='alloy'?comparisonCSV(rows,sigma):[['material','Co_at_percent','xc','a_A','volume_A3','E_eV','F_eV','moment_muB','converged'],...rows.map(x=>[x.p.material,x.p.co??'',x.p.xc,x.p.a,x.volume,x.step.energy,x.step.free,x.step.moment,x.converged])]
  }
}
export function* densityLines(r){
  const {n,density:d}=r,m=gridCount(n),[x,y,z]=dimensions(n)
  yield 'u,v,w,density_per_A3,spin_per_A3'
  for(let i=0;i<m;i++){
    const down=d[i+m]??0
    yield [Math.floor(i/y/z)/x,Math.floor(i/z)%y/y,(i%z)/z,d[i]+down,r.p.spin?d[i]-down:0].join(',')
  }
}
export function densityText(r){
  return Array.from(densityLines(r)).join('\n')
}
