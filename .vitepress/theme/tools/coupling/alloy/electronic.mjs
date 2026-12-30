import {calculate,defaults} from '../../dft/scf.mjs'
import {dimensions} from '../../dft/crystal.mjs'

export const tags=['Si₂','SiGe','Ge₂']
export const lattice=(p,x)=>(p.si+(p.ge-p.si)*x)*(1+p.strain/100)
export const fractions=x=>[(1-x)**2,2*x*(1-x),x*x]
const sites=[['Si',[.125,.125,.125]],['Ge',[-.125,-.125,-.125]]]
const A=[[0,.5,.5],[.5,0,.5],[.5,.5,0]]
export function input(p,x,j){
  const material=['Si','Custom','Ge'][j]
  return {...defaults('Si'),material,structure:j===1?{A,sites}:undefined,a:lattice(p,x),
    cut:p.cut,mesh:p.mesh,xc:p.xc,bands:p.bands,smear:p.smear,mix:p.mix,
    iterations:p.iterations,tolerance:p.tolerance}
}
export function sample(wasm,p,key,notify=()=>{}){
  const x=key/p.parts
  const cells=fractions(x).map((weight,j)=>{
    if(!weight)return null
    const r=calculate(wasm,input(p,x,j),event=>{
      if(event.stage==='iteration')notify({key,j,it:event.step.it,residual:event.step.residual})
    })
    if(!r.converged)throw Error('scf')
    const {step,levels,density,volume}=r
    const ev=Math.max(...levels.filter(t=>t.band===4).map(t=>t.e))
    const ec=Math.min(...levels.filter(t=>t.band===5).map(t=>t.e))
    const ne=density.reduce((s,v)=>s+v,0)*volume/density.length
    if(Math.abs(ne-8)>1e-4)throw Error('charge')
    return {j,F:step.free/2,ef:step.mu,ne,gap:ec-ev,volume,grid:dimensions(r.n),nk:r.kCount,
      residual:step.residual,it:step.it,history:r.history.map(t=>[t.free/2,t.residual]),
      levels:levels.map(t=>[t.e-step.mu,t.w,t.occ,t.band,...t.k]),rho:Float32Array.from(density)}
  })
  const F=cells.reduce((s,r,i)=>s+(r?.F??0)*fractions(x)[i],0)
  return {x,key,a:lattice(p,x),F,cells}
}

// A common FCC primitive basis for all three cells. Cartesian coordinates
// are expressed in units of the conventional lattice parameter.
export function densityAt({grid:[a,b,c],rho},x,y,z){
  const u=(-x+y+z)*a,v=(x-y+z)*b,w=(x+y-z)*c
  const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w),du=u-i,dv=v-j,dw=w-k
  let value=0
  for(let l=0;l<2;l++)for(let m=0;m<2;m++)for(let o=0;o<2;o++){
    const h=(((i+l)%a+a)%a*b+((j+m)%b+b)%b)*c+((k+o)%c+c)%c
    value+=rho[h]*(l?du:1-du)*(m?dv:1-dv)*(o?dw:1-dw)
  }
  return value
}
export function bracket(x,parts){
  const v=Math.min(parts,Math.max(0,x*parts))
  return [Math.floor(v),Math.ceil(v)]
}
export function blend(bank,x,p){
  const [l,r]=bracket(x,p.parts),out=[]
  for(const key of new Set([l,r])){
    const s=bank[key],f=l===r?1:1-Math.abs(x*p.parts-key)
    s.cells.forEach((cell,i)=>{
      if(cell&&f>0)out.push({cell,w:f*fractions(s.x)[i],sample:s})
    })
  }
  return out
}
export const at=(mix,x,y,z)=>mix.reduce((s,t)=>s+t.w*densityAt(t.cell,x,y,z),0)
export function dos(mix,sigma,occupied=false){
  const y=new Float64Array(481),x=Array.from(y,(_,i)=>-12+i/24)
  for(const {cell,w} of mix)for(const [e,weight,occ] of cell.levels){
    const peak=w*weight*(occupied?occ:1)/(sigma*Math.sqrt(2*Math.PI))
    for(let i=0;i<y.length;i++)y[i]+=peak*Math.exp(-.5*((x[i]-e)/sigma)**2)
  }
  return {x,y}
}
