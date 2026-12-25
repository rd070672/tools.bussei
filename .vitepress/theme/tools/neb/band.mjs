import {cart,sub,add,scale,dot,norm,fraction} from '../../../../src/public/tools/crystal/cell.mjs'
import {tangent} from './path.mjs'
import {checkImage,parameters,connect,checkSegments} from './images.mjs'
import {kineticDefaults,isKinetic,kineticBudget,runKinetics,quench,constrained,equivalent} from './kinetics.mjs'
import {calculate,plan,cutoffRy,cutoffEV,maxCutoffEV} from '../dft/scf.mjs'

export const defaults={...kineticDefaults,method:'scan',preRelax:false,spring:2,tol:.05,steps:12,xc:'PBE',ev:200,mesh:1,
  smear:.08,bands:6,mix:.25,tolerance:1e-5,iterations:80,spin:false,moment:0}

export function setup(images,options){
  const {method,spring,tol,steps,xc,ev,mesh,smear,bands,mix,tolerance,iterations,spin,moment}=options
  const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
  const integer=(x,a,b)=>Number.isInteger(x)&&within(x,a,b)
  const moving=method!=='scan'
  if(!['scan','neb','ci'].includes(method)&&!isKinetic(method)||!['PBE','LDA'].includes(xc)||
    !within(ev,cutoffEV(8),maxCutoffEV)||!integer(mesh,1,8)||!within(smear,.005,1)||
    !integer(bands,2,12)||!within(mix,.05,.9)||!within(tolerance,1e-6,1e-3)||
    !integer(iterations,2,120)||moving&&(!within(spring,.01,20)||!within(tol,.001,1)||
      !integer(steps,method==='neb'?1:2,200)))throw Error('settings')
  const settings={xc,cut:cutoffRy(ev),mesh,smear,bands,mix,tolerance,iterations,spin,moment:spin?moment:0}
  if(options.mobile!=null)validateMask(images,options.mobile)
  const relax=moving&&!isKinetic(method)&&options.preRelax
  if(relax&&(!integer(options.relax,1,200)||!within(options.merge,.001,1)))throw Error('settings')
  let memory=0
  for(const image of images){
    if(moving&&norm(sub(image.base.flat(),images[0].base.flat()))>1e-7)throw Error('variable')
    const {c,n,mb,pw,nb}=plan(parameters(image,settings),moving)
    if(spin&&(!Number.isFinite(moment)||Math.abs(moment)>=c.ne))throw Error('moment')
    if(!n||mb>300)throw Error('memory')
    if(pw<nb*1.4)throw Error('basis')
    memory=Math.max(memory,mb)
  }
  const limit=images.length+(relax?2*(options.relax+1):0)+(moving?(images.length-2)*steps:0)
  return {settings,memory,limit:isKinetic(method)?kineticBudget(options,limit):limit}
}

export function validateMask(images,mobile){
  const first=images[0].atoms
  if(!Array.isArray(mobile)||mobile.length!==first.length||!mobile.some(Boolean)||
    mobile.some(x=>typeof x!=='boolean'))throw Error('mask')
  for(const image of images){
    if(image.atoms.length!==mobile.length||image.atoms.some(({p,s},j)=>
      s!==first[j].s||(!mobile[j]&&norm(cart(image.base,sub(p,first[j].p)))>1e-8)))throw Error('mask')
  }
}

// All vectors are Cartesian 3N-vectors in a common, unwrapped cell.
export function bandForces(images,rows,spring,climb,mobile){
  const project=vs=>(mobile?constrained(vs,mobile):vs).flat()
  const points=images.map(({base,atoms})=>project(atoms.map(a=>cart(base,a.p))))
  const energies=rows.map(r=>r.step.free)
  const peak=energies.indexOf(Math.max(...energies.slice(1,-1)),1)
  let residual=0
  const forces=points.map((v,i)=>{
    if(!i||i===points.length-1)return null
    const a=sub(v,points[i-1]),b=sub(points[i+1],v)
    const u=tangent(a,b,energies[i-1]-energies[i],energies[i+1]-energies[i])
    const f=project(rows[i].forces)
    const along=climb&&i===peak?-2*dot(u,f):spring*(norm(b)-norm(a))-dot(u,f)
    const total=add(f,scale(u,along))
    for(let j=0;j<total.length;j+=3)residual=Math.max(residual,norm(total.slice(j,j+3)))
    return total
  })
  if(!Number.isFinite(residual))throw Error('unstable')
  return {forces,residual,peak}
}
function advance(images,forces,dt){
  return images.map((image,i)=>{
    if(!forces[i])return image
    const {base,atoms}=image
    const next={base,atoms:atoms.map(({s,p},j)=>{
      const dx=scale(forces[i].slice(j*3,j*3+3),dt)
      return {s,p:add(p,fraction(base,dx))}
    })}
    checkImage(next)
    return next
  })
}

export function runBand(images,options,evaluate,emit){
  const {method,spring,tol,steps}=options
  const moving=method!=='scan'
  if(options.mobile)validateMask(images,options.mobile)
  let rows=[],climb=false,previous=null,rate=.012
  for(let iter=0;;iter++){
    if(method==='ci'&&!climb&&iter>=Math.min(4,Math.floor(steps/2))){
      climb=true
      previous=null
    }
    rows=images.map((_,i)=>iter&&(!i||i===images.length-1)?rows[i]:null)
    emit({stage:'round',iter,images,rows,climb})
    for(const [i,image] of images.entries()){
      if(rows[i])continue
      emit({stage:'start',i})
      const row=evaluate(image,moving&&i>0&&i<images.length-1)
      rows[i]=row
      emit({stage:'row',i,row})
      if(!row.converged&&moving)return 'scf'
    }
    if(!moving)return rows.every(r=>r.converged)?'scan':'scf'
    let {forces,residual,peak}=bandForces(images,rows,spring,climb,options.mobile)
    if(method==='ci'&&!climb&&residual<=tol){
      climb=true
      previous=null
      const ci=bandForces(images,rows,spring,true,options.mobile)
      forces=ci.forces
      residual=ci.residual
    }
    emit({stage:'residual',iter,climb,peak,residual})
    if(residual<=tol&&(method!=='ci'||climb))return 'converged'
    if(iter===steps)return 'limit'
    if(previous){
      const alignment=forces.slice(1,-1).reduce((s,f,j)=>s+dot(f,previous[j+1]),0)
      rate=alignment<0?Math.max(.0001,rate*.5):Math.min(.025,rate*1.1)
    }
    images=advance(images,forces,Math.min(rate,.04/residual))
    checkSegments(images)
    previous=forces
  }
}

export function runPath(images,options,evaluate,emit,extra=[]){
  if(options.mobile)validateMask([...images,...extra],options.mobile)
  if(isKinetic(options.method))return runKinetics(images,options,extra,evaluate,runBand,emit)
  if(options.method!=='scan'&&options.preRelax){
    const ends=[]
    for(const i of [0,images.length-1]){
      const trial=quench(images[i],options,evaluate,
        (iteration,image)=>emit({stage:'endpoint',i,iteration,image}),emit,
        values=>emit({stage:'measure',i,...values}))
      if(trial.reason)return trial.reason
      ends.push(trial.image)
    }
    if(equivalent(...ends,options.merge,options.mobile))return 'merged'
    images=connect(...ends,images.length,'linear',!options.mobile?.includes(false)).images
    if(options.endsOnly){
      emit({stage:'relaxed',images})
      return 'relaxed'
    }
  }
  return runBand(images,options,evaluate,emit)
}

export function memoize(evaluate,settings,entries,emit){
  const cache=new Map(entries)
  return (image,forces,report=emit)=>{
    const key=JSON.stringify([settings,image.base,image.atoms.map(a=>[a.s,a.p])])
    const hit=cache.get(key)
    if(hit?.row?.converged&&(!forces||hit.row.forces)){
      emit({stage:'reuse'})
      for(const step of hit.history)report({stage:'iteration',step})
      return hit.row
    }
    const history=[]
    const row=evaluate(image,forces,d=>{
      if(d.stage==='iteration')history.push(d.step)
      report(d)
    })
    if(row.converged){
      const entry={row,history}
      cache.set(key,entry)
      emit({stage:'save',key,entry})
    }
    return row
  }
}
export function runDFT(wasm,images,options,emit,extra=[],entries=null){
  const {settings}=setup(images,options)
  const evaluate=(image,forces,report=emit)=>{
    const p=parameters(image,settings)
    const {step,converged,forces:f}=calculate(wasm,p,report,null,-Infinity,forces)
    return {step,converged,forces:f}
  }
  const fn=entries&&!isKinetic(options.method)?memoize(evaluate,settings,entries,emit):evaluate
  return runPath(images,options,fn,emit,extra)
}
