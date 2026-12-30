import {calculate,defaults,occupations,plan} from '../../dft/scf.mjs'
import {bohr,dimensions,materials} from '../../dft/crystal.mjs'
import {matrices,diagonalize} from '../../mae/force.mjs'
import {frame} from '../../mae/spinor.mjs'
import {response} from './exchange.mjs'

export function parameters(p){
 const {material,mesh,cut,a,smear,xc,tolerance,iterations,moment,bands,mix}=p
 const t=1+p.strain*.01,q=material==='Fe'?-.5:0
 const A=[[q,.5,.5],[.5,q,.5],[.5,.5,q]].map(v=>[v[0],v[1],v[2]*t])
 return {...defaults(material),a,mesh,cut,smear,xc,tolerance,iterations,moment,bands,mix,fullMesh:true,
   structure:{A,sites:[[material,[0,0,0]]]},spin:true}
}
export function electronic(wasm,p,report=()=>{}){
 const cfg=parameters(p)
 if(plan(cfg).mb>295)throw Error('memory')
 let result
 const history=[]
 const {step,converged}=calculate(wasm,cfg,e=>{
   if(e.stage==='iteration'){history.push([e.step.free,e.step.residual,e.step.moment]);report({stage:'scf',it:e.step.it,res:e.step.residual})}
 },null,Infinity,false,Infinity,data=>{
   report({stage:'jij'})
   const {c,levels}=data
   const volume=c.volume*bohr**3
   const {rows,jq,split}=response(data,cfg)
   const blocks=matrices(data,p.cut,1)
   const density=Float32Array.from(data.spinDensity())
   result={rows,jq,split,volume,blocks,grid:dimensions(data.n),density,ne:c.ne,history,
     levels:levels.map(l=>[l.e,l.s,l.w,l.occ]),basis:c.B}
 })
 if(!converged)throw Error('scf')
 if(Math.abs(step.moment)<.02)throw Error('moment')
 return {...result,step,ms:Math.abs(step.moment)*9.2740100783/result.volume}
}

export function socFunction(bank,p){
 const blocks=bank.blocks.map(b=>({...b,L:b.L.map(v=>v.map(t=>p.soc*t))}))
 return m=>{
   const o=occupations(blocks.flatMap(b=>diagonalize(b,frame(m))),bank.ne,p.smear)
   if(o.tail>=1e-4)throw Error('bands')
   return o.sum+o.entropy
 }
}
