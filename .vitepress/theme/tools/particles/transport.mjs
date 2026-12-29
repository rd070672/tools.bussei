// Unit macroscopic field along x. Write the voltage drop as the minimum
// image separation plus a periodic nodal correction. The Laplacian may have
// many null modes, but the right hand side sums to zero on every component.
export function conductivity(types,edges,r,L,diameterNm,resistance,decayNm){
 const n=types.length,A=[],diag=new Float64Array(n),b=new Float64Array(n)
 for(const [i,j,shift] of edges){
  if(!types[i]||!types[j])continue
  const dx=r[3*i]-r[3*j]-shift*L[0]
  let d2=dx*dx
  for(let k=1;k<3;k++){
   const y=r[3*i+k]-r[3*j+k]
   d2+=(y-L[k]*Math.round(y/L[k]))**2
  }
  const g=Math.exp(-Math.max(0,Math.sqrt(d2)-1)*diameterNm/decayNm)
  if(!g)continue
  A.push([i,j,g,dx])
  diag[i]+=g;diag[j]+=g;b[i]-=g*dx;b[j]+=g*dx
 }
 const u=new Float64Array(n),p=new Float64Array(n),ap=new Float64Array(n)
 let prev=0,norm=0,residual=0
 for(const f of b)norm+=f*f
 for(let step=0;step<=4*n;step++){
  let rz=0,rr=0
  for(let i=0;i<n;i++)if(diag[i]){
   rz+=b[i]*b[i]/diag[i];rr+=b[i]*b[i]
  }
  residual=norm?Math.sqrt(rr/norm):0
  if(residual<1e-10)break
  if(step===4*n)throw Error('抵抗網が収束しません。接触抵抗の範囲を確認してください。')
  for(let i=0;i<n;i++)if(diag[i])p[i]=b[i]/diag[i]+(step?rz/prev*p[i]:0)
  ap.fill(0)
  let pap=0
  for(const [i,j,g] of A){
   const du=p[i]-p[j],f=g*du
   pap+=f*du;ap[i]+=f;ap[j]-=f
  }
  if(!(pap>0))throw Error('抵抗網が収束しません。接触抵抗の範囲を確認してください。')
  for(let i=0;i<n;i++){u[i]+=rz/pap*p[i];b[i]-=rz/pap*ap[i]}
  prev=rz
 }
 let power=0
 for(const [i,j,g,dx] of A)power+=g*(dx+u[i]-u[j])**2
 return {sigmaX:power/(resistance*diameterNm*1e-9*L[0]*L[1]*L[2]),residual}
}

// Pokluda–Frenkel model, integrated in c=cos(theta), removing the singular
// derivative at first contact. The scaled time is gamma*t/(eta*R0).
export function coalescence(t){
 if(!(Number.isFinite(t)&&t>=0))throw Error('焼結時間を確認してください。')
 const rate=c=>-c*Math.cbrt((1+c)**2*(2-c)/32)
 let c=1
 const steps=Math.ceil(Math.min(100,t)*32),h=steps?Math.min(100,t)/steps:0
 for(let i=0;i<steps;i++){
  const a=rate(c),b=rate(c+h*a/2),d=rate(c+h*b/2),e=rate(c+h*d)
  c+=h*(a+2*b+2*d+e)/6
 }
 const radius=Math.cbrt(4/((2-c)*(1+c)**2))
 return {neck:radius*Math.sqrt((1-c)*(1+c)),distance:radius*c,radius}
}
