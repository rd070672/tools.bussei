import {system} from './mesh.mjs'

// Plane stress J2 return in the principal modes of the in-plane compliance.
// State = [plastic ex, plastic ey, plastic engineering shear, accumulated p].
// The out-of-plane plastic strain follows from plastic incompressibility.
export function update(p,[ex,ey,gamma],old){
 const E=p.young*1000,H=p.hardening||0,Y=p.yieldStress+H*old[3]
 const mean=(ex+ey-old[0]-old[1])/2,diff=(ex-ey-old[0]+old[1])/2,shear=(gamma-old[2])/2
 const a=(1-p.nu)/E,b=(1+p.nu)/E
 let lambda=0,A,B,v,w,t,q
 for(let it=0;it<40;it++){
  A=1/(a+lambda/2);B=1/(b+1.5*lambda)
  v=A*mean;w=B*diff;t=B*shear
  q=Math.sqrt(v*v+3*(w*w+t*t))
  if(p.mode!=='plastic')break
  // lambda = increment in equivalent plastic strain / equivalent stress.
  const f=q*(1-H*lambda)-Y
  if(f<=1e-11*Y)break
  if(it===39)throw Error('塑性ひずみの更新が収束しません。負荷を小さくしてください。')
  const slope=(A*v*v+9*B*(w*w+t*t))/(2*q)
  lambda+=f/(H*q+(1-H*lambda)*slope)
 }
 const C=[(A+B)/2,(A-B)/2,0,(A-B)/2,(A+B)/2,0,0,0,B/2]
 let state=old
 if(lambda>0){
  const n=[(v+3*w)/(2*q),(v-3*w)/(2*q),3*t/q]
  state=[...n.map((d,i)=>old[i]+lambda*q*d),old[3]+lambda*q]
  // Consistent tangent after local elimination of the plastic multiplier.
  const r=[C[0]*n[0]+C[1]*n[1],C[1]*n[0]+C[4]*n[1],C[8]*n[2]]
  const den=H/(1-H*lambda)+n.reduce((s,x,i)=>s+x*r[i],0)
  for(let i=0;i<9;i++)C[i]-=r[Math.floor(i/3)]*r[i%3]/den
 }
 return {stress:[v+w,v-w,t],q,C,state}
}

function prepare(g){
 return g.cells.map(({ids,area,dx,dy})=>({
  area,dof:ids.flatMap(k=>[2*k,2*k+1]),
  B:dx.flatMap((x,k)=>[[x,0,dy[k]],[0,dy[k],x]])
 }))
}
function equilibrium(p,g,elements,fixed,start,old){
 const u=start.slice(),zero=new Map()
 for(const [i,value] of fixed){u[i]=value;zero.set(i,0)}
 let last=Infinity,delta
 for(let it=0;it<60;it++){
  const K=system(u.length,g.band??2*(g.step+2),zero),force=new Float64Array(u.length)
  const responses=elements.map(({area,dof,B},e)=>{
   const strain=[0,0,0]
   for(let i=0;i<6;i++)for(let k=0;k<3;k++)strain[k]+=B[i][k]*u[dof[i]]
   const response=update(p,strain,old[e])
   const {C,stress:s}=response
   for(let i=0;i<6;i++){
    const [x,y,z]=B[i]
    force[dof[i]]+=area*(x*s[0]+y*s[1]+z*s[2])
    const a=x*C[0]+y*C[3]+z*C[6],b=x*C[1]+y*C[4]+z*C[7],c=x*C[2]+y*C[5]+z*C[8]
    for(let j=0;j<6;j++)if(dof[j]>=dof[i])K.add(dof[i],dof[j],area*(a*B[j][0]+b*B[j][1]+c*B[j][2]))
   }
   return response
  })
  let residual=0,reaction=0
  for(let i=0;i<u.length;i++){
   if(fixed.has(i))reaction+=Math.abs(force[i])
   else residual+=force[i]**2
  }
  const norm=Math.sqrt(residual)
  if(norm<=1e-8*Math.max(1,reaction))return {u,force,responses}
  if(norm>last&&delta){
   for(let i=0;i<u.length;i++){delta[i]*=.5;u[i]-=delta[i]}
   continue
  }
  last=norm
  delta=K.factor()(force.map(x=>-x))
  for(let i=0;i<u.length;i++)u[i]+=delta[i]
 }
 throw Error('力のつり合いが収束しません。増分数を増やすか、負荷を小さくしてください。')
}

function fields({u,responses},scale){
 const ux=new Float64Array(u.length/2),uy=ux.slice()
 for(let i=0;i<ux.length;i++){ux[i]=u[2*i]*scale;uy[i]=u[2*i+1]*scale}
 const cell=fn=>Float64Array.from(responses,r=>fn(r)*scale)
 return {ux,uy,mises:cell(r=>r.q),sx:cell(r=>r.stress[0]),sy:cell(r=>r.stress[1]),tau:cell(r=>r.stress[2])}
}

export function mechanics(p,g,progress,schedule){
 const elements=prepare(g),empty=elements.map(()=>[0,0,0,0]),start=new Float64Array(g.nodes.length*2)
 const right=2*g.nx*g.step,frames=[]
 if(p.mode==='crack'){
  // Upper half of a symmetric double cantilever. Unit full opening in mm.
  // Constraining the left end vertically applies the loading along its edge.
  function unit(tip){
   const fix=new Map([[right,0]])
   for(let j=0;j<g.step;j++)fix.set(2*j+1,.5)
   for(let i=tip;i<=g.nx;i++)fix.set(2*i*g.step+1,0)
   const sol=equilibrium(p,g,elements,fix,start,empty)
   sol.stiffness=0
   for(let j=0;j<g.step;j++)sol.stiffness+=sol.force[2*j+1]
   return sol
  }
  const dx=p.length/g.nx
  let tip=Math.round(p.initial/dx),cur=unit(tip),next=unit(tip+1)
  for(let i=0;i<=p.steps;i++){
   const opening=p.opening*i/p.steps
   // Total strain energy per thickness of BOTH arms is F * opening / 2.
   const release=()=>.5*(cur.stiffness-next.stiffness)*opening**2/dx
   while(next&&release()>=p.gc){
    cur=next;tip++
    next=tip<g.nx-1?unit(tip+1):null
   }
   const values=fields(cur,opening)
   frames.push({values,metrics:{opening,crack:tip*dx,load:cur.stiffness*opening*p.thickness,release:next?release():null,peak:Math.max(...values.mises)}})
   progress(i/p.steps)
  }
  return frames
 }
 const plastic=p.mode==='plastic'
 const leftNodes=g.left??Array.from({length:g.step},(_,j)=>j)
 const rightNodes=g.right??leftNodes.map(j=>right/2+j)
 let old=empty,u=start,sol
 for(let i=0;i<=p.steps;i++){
  const strain=schedule?schedule[i]:p.strain*i/p.steps,scale=plastic?1:i/p.steps
  if(plastic||!sol){
   const fix=new Map([[2*leftNodes[0]+1,0]])
   // Two single-point grips leave a free rigid rotation.
   if(leftNodes.length===1&&rightNodes.length===1)fix.set(2*rightNodes[0]+1,0)
   const elongation=p.length*(plastic?strain:p.strain)/100
   for(const j of leftNodes)fix.set(2*j,0)
   for(const j of rightNodes)fix.set(2*j,elongation)
   // Start each increment with an affine extension of the previous solution.
   const increment=elongation-u[2*rightNodes[0]]
   g.nodes.forEach(([x,y],k)=>{u[2*k]+=increment*x/p.length;u[2*k+1]-=increment*y*p.nu/p.length})
   sol=equilibrium(p,g,elements,fix,u,old)
   u=sol.u;old=sol.responses.map(r=>r.state)
  }
  const values=fields(sol,scale)
  let force=0
  for(const j of rightNodes)force+=sol.force[2*j]*scale
  const metrics={strain,nominal:force/p.height,load:force*p.thickness,peak:Math.max(...values.mises)}
  if(plastic){
   values.plastic=Float64Array.from(old,r=>100*r[3])
   metrics.maxPlastic=Math.max(...values.plastic)
  }
  frames.push({values,metrics})
  progress(i/p.steps)
 }
 return frames
}
