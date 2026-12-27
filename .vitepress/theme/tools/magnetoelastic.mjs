// Uniform strain, cubic axes aligned with the film. Voigt order xx yy zz xy yz zx.
// Off-diagonal entries are tensor components, not engineering shear strains.
export const keys=['exx','eyy','ezz','exy','eyz','ezx']
export function elasticity(p){
 const {C11,C12,C44,B1,B2}=p
 if(![C11,C12,C44].every(Number.isFinite)||C11<=Math.abs(C12)||C11+2*C12<=0||C44<=0)
  throw Error('弾性定数は C₁₁ > |C₁₂|、C₁₁ + 2C₁₂ > 0、C₄₄ > 0 を満たすように入力してください。')
 const free=p.boundary==='free',fixed=p.boundary==='fixed'
 const prescribed=fixed?keys.map(k=>p[k]/100):null
 const a=C11*1e9,b=C12*1e9,c=C44*1e9,u=B1*1e6,v=B2*1e6
 const normal=-u/(a-b), shear=-v/(2*c)
 const x=free?0:p.exx/100,y=free?0:p.eyy/100,xy=free?0:p.exy/100
 const zBound=(Math.abs(b*(x+y))+Math.abs(u))/a
 const maxNormal=fixed?Math.max(...prescribed.slice(0,3).map(Math.abs)):free?Math.abs(normal):Math.max(Math.abs(x),Math.abs(y),zBound)
 const maxShear=fixed?Math.max(...prescribed.slice(3).map(Math.abs)):Math.max(Math.abs(xy),Math.abs(shear)/2)
 if(!Number.isFinite(maxNormal+maxShear)||maxNormal>.1||maxShear>.1)
  throw Error('小ひずみ近似の範囲を超えます。弾性定数と磁気弾性係数を確認してください。')
 const bound=6*(Math.abs(u)*maxNormal+Math.abs(v)*maxShear)/(p.ms*1e3)
 function solve(m){
  // Mean second moments preserve magnetostriction in antiparallel domains.
  const q=[0,0,0,0,0,0]
  for(let i=0;i<m.length;i+=3){
   const X=m[i],Y=m[i+1],Z=m[i+2]
   q[0]+=X*X;q[1]+=Y*Y;q[2]+=Z*Z
   q[3]+=X*Y;q[4]+=Y*Z;q[5]+=Z*X
  }
  for(let i=0;i<6;i++)q[i]=q[i]*3/m.length-(i<3?1/3:0)
  const spontaneous=q.map((k,i)=>k*(i<3?normal:shear))
  const strain=fixed?prescribed:free?spontaneous:[x,y,-(b*(x+y)+u*q[2])/a,xy,spontaneous[4],spontaneous[5]]
  const trace=strain[0]+strain[1]+strain[2]
  const stress=strain.map((e,i)=>i<3?(a-b)*e+b*trace+u*q[i]:2*c*e+v*q[i])
  // Only the magnetoelastic term has an explicit m derivative at fixed strain.
  let elastic=.5*b*trace*trace,magnetoelastic=0
  for(let i=0;i<6;i++){
   elastic+=(i<3?(a-b)/2:2*c)*strain[i]**2
   magnetoelastic+=(i<3?u:2*v)*strain[i]*q[i]
  }
  const field=strain.map((e,i)=>-2*e*(i<3?u:v)/(p.ms*1e3))
  return {field,elastic,magnetoelastic,strain,stress,spontaneous}
 }
 return {bound,solve}
}

// Uniform lab strain (Voigt approximation). Use tensor shear coordinates,
// so the work-conjugate shear entries of the gradient are twice the stress.
const pairs=[[0,0],[1,1],[2,2],[0,1],[1,2],[2,0]]
function rotation(R){
 return pairs.map(([i,j])=>pairs.map(([k,l])=>
  R[3*i+k]*R[3*j+l]+(k===l?0:R[3*i+l]*R[3*j+k])))
}
const matrix=()=>pairs.map(()=>new Float64Array(6))
function inverse(C,indices){
 const A=indices.map(i=>[...indices.map(j=>C[i][j]),...indices.map(j=>+(i===j))])
 const n=A.length
 for(let i=0;i<n;i++){
  const pivot=A[i][i]
  if(!(pivot>0))throw Error('弾性定数を確認してください。')
  A[i]=A[i].map(v=>v/pivot)
  for(let j=0;j<n;j++)if(i!==j){
   const k=A[j][i]
   A[j]=A[j].map((v,l)=>v-k*A[i][l])
  }
 }
 return A.map(r=>r.slice(n))
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]+a[4]*b[4]+a[5]*b[5]
export function compositeElasticity(p,{cells,media,volume}){
 const C=matrix(),parts=[],total=volume.reduce((a,b)=>a+b)
 const bound=Math.max(...media.map(q=>elasticity({...p,...q}).bound))
 const cache=media.map(()=>new Map())
 const local=cells.map(c=>{
  const q=media[c.group],map=cache[c.group]
  if(!map.has(c.rotation)){
   const R=rotation(c.rotation),H=matrix(),L=matrix()
   // Rotate stiffness and magnetoelastic coupling into the film frame.
   for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<6;k++){
    L[i][j]+=R[k][i]*R[k][j]*(k<3?q.B1:2*q.B2)*1e6
    H[i][j]+=R[k][i]*(k<3?(q.C11-q.C12)*R[k][j]+q.C12*(R[0][j]+R[1][j]+R[2][j]):4*q.C44*R[k][j])*1e9
   }
   const part={H,L,field:new Float64Array(6),factor:-2/(q.ms*1000)}
   map.set(c.rotation,part);parts.push(part)
  }
  const part=map.get(c.rotation)
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)C[i][j]+=part.H[i][j]*c.t/total
  return part
 })
 const all=[0,1,2,3,4,5],open=p.boundary==='free'?all:p.boundary==='film'?[2,4,5]:[]
 const compliance=inverse(C,all),relax=inverse(C,open)
 const prescribed=keys.map((k,i)=>open.includes(i)?0:p[k]/100)
 const fixed=C.map(r=>dot(r,prescribed))
 const moment=new Float64Array(6),load=new Float64Array(6)
 const fields=local.map(v=>v.field)
 function solve(m){
  load.fill(0)
  for(let a=0;a<cells.length;a++){
   const x=m[3*a],y=m[3*a+1],z=m[3*a+2],w=cells[a].t/total
   moment[0]=x*x-1/3;moment[1]=y*y-1/3;moment[2]=z*z-1/3
   moment[3]=x*y;moment[4]=y*z;moment[5]=z*x
   for(let i=0;i<6;i++)load[i]+=w*dot(local[a].L[i],moment)
  }
  const spontaneous=compliance.map(r=>-dot(r,load))
  const strain=prescribed.slice()
  open.forEach((i,k)=>{strain[i]=-relax[k].reduce((s,v,j)=>s+v*(load[open[j]]+fixed[open[j]]),0)})
  if(strain.some(x=>Math.abs(x)>.1))throw Error('小ひずみ近似の範囲を超えます。')
  const elastic=.5*C.reduce((s,r,i)=>s+strain[i]*dot(r,strain),0)
  const stress=C.map((r,i)=>(dot(r,strain)+load[i])/(i<3?1:2))
  for(const {field,L,factor} of parts)
   for(let i=0;i<6;i++)field[i]=factor*dot(L[i],strain)/(i<3?1:2)
  return {strain,stress,spontaneous,elastic,magnetoelastic:dot(load,strain)}
 }
 return {bound,solve,fields}
}
