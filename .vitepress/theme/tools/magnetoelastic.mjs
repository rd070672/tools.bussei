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
