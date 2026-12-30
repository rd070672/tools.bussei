import {mesh,system} from '../../fem/mesh.mjs'
export function geometry(p){
 if(p.kind==='dft')return mesh({...p,cx:p.length*p.xcHole/100,cy:p.height*p.ycHole/100,radius:p.height*p.holeSize/200})
 const nx=p.columns,ny=p.layersFE,nodes=[],cells=[],step=ny+1
 const w=p.length/nx,h=p.height/ny
 for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++)nodes.push([i*w,j*h])
 const triangle=(a,b,c,i)=>{
   const ids=[a,b,c],[[x,y],[u,v],[s,t]]=ids.map(id=>nodes[id])
   const det=(u-x)*(t-y)-(s-x)*(v-y)
   cells.push({ids,i,x:(x+u+s)/3,y:(y+v+t)/3,area:det/2,dx:[v-t,t-y,y-v].map(z=>z/det),dy:[s-u,x-s,u-x].map(z=>z/det)})
 }
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const a=i*step+j,b=a+step
   if((i+j)%2){triangle(a,b,a+1,i);triangle(b,b+1,a+1,i)}
   else{triangle(a,b,b+1,i);triangle(a,b+1,a+1,i)}
 }
 return {nodes,cells,step,nx,ny}
}
export function elements(g){
 return g.cells.map(({ids,dx,dy,area})=>({area,dofs:ids.flatMap(k=>[2*k,2*k+1]),B:dx.flatMap((x,k)=>[[x,0,dy[k]],[0,dy[k],x]])}))
}
export const prod=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2]
export const apply=(C,[x,y,t])=>[C[0]*x+C[1]*y+C[2]*t,C[3]*x+C[4]*y+C[5]*t,C[6]*x+C[7]*y+C[8]*t]
export const mises=([x,y,t])=>Math.sqrt(x*x+y*y-x*y+3*t*t)
export function assemble(g,el,fixed,u,material,tangent=true){
 const forces=new Float64Array(u.length),K=tangent?system(u.length,g.band??2*(g.step+2),fixed):null
 let energy=0
 const results=el.map(({dofs,area,B},index)=>{
   const e=[0,0,0]
   for(let j=0;j<6;j++)for(let k=0;k<3;k++)e[k]+=u[dofs[j]]*B[j][k]
   const r=material(e,index),{s,C}=r
   energy+=area*r.energy
   for(let a=0;a<6;a++){
     const i=dofs[a]
     forces[i]+=area*prod(B[a],s)
     if(!K)continue
     const w=apply(C,B[a])
     for(let b=0;b<6;b++)if(i<=dofs[b])K.add(i,dofs[b],area*prod(w,B[b]))
   }
   return {...r,e}
 })
 let residual=0
 for(let i=0;i<forces.length;i++)if(!fixed.has(i))residual=Math.max(residual,Math.abs(forces[i]))
 return {results,energy,forces,residual,K}
}
export function fields(u,results,extra={}){
 const f={sx:r=>r.s[0],sy:r=>r.s[1],tau:r=>r.s[2],vm:r=>mises(r.s),energy:r=>1000*r.energy,
   ex:r=>100*r.e[0],ey:r=>100*r.e[1],gamma:r=>100*r.e[2],...extra}
 const out={u:Float32Array.from(u)}
 for(const [k,fn] of Object.entries(f))out[k]=Float32Array.from(results,fn)
 return out
}
export function beamResponse(p){
 const E=p.young/(1-p.nu**2),b=E*p.nu
 const C=[E,b,0,b,E,0,0,0,E*(1-p.nu)/2]
 return e=>{const s=apply(C,e);return {s,C,energy:.5*prod(e,s)}}
}

// Exact static condensation of one symmetric DCB arm. Unit displacements
// on intact interface DOFs only; reflection doubles the local opening.
export function arm(p,g){
 const el=elements(g),n=g.nodes.length*2,w=p.length/g.nx
 const front=Math.round(p.crack*g.nx/100)
 const joints=Array.from({length:g.nx-front+1},(_,j)=>2*(front+j)*g.step+1)
 const fixed=new Map(joints.map(i=>[i,0]))
 fixed.set(0,0)
 for(let j=0;j<g.step;j++)fixed.set(2*j+1,0)
 const response=beamResponse(p)
 const evaluate=(u,t=false)=>assemble(g,el,fixed,u,response,t)
 const zero=new Float64Array(n),solve=evaluate(zero,true).K.factor()
 const H=[]
 const modes=joints.map(dof=>{
   const u=zero.slice();u[dof]=1
   const f=evaluate(u).forces
   const du=solve(f.map(x=>-x));du[dof]=1
   const r=evaluate(du).forces
   H.push(Float64Array.from(joints,j=>r[j]))
   return du
 })
 const areas=Float64Array.from(joints,(_,i)=>i===0||i===joints.length-1?w/2:w)
 function recover(y,load){
   const u=zero.map((_,i)=>i%2?load*.5:0)
   for(let i=0;i<y.length;i++){
     const d=(y[i]-load)*.5
     for(let j=0;j<u.length;j++)u[j]+=modes[i][j]*d
   }
   const r=evaluate(u)
   let reaction=0
   for(let j=0;j<g.step;j++)reaction+=r.forces[2*j+1]
   return {...r,u,reaction}
 }
 return {H,areas,front,w,recover}
}
