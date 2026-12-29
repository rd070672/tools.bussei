// Permanent dipoles fixed to spherical Brownian rotors. Reduced translational
// diffusion is one, D_rot*d²/D_trans = 3 for stick boundary conditions.
export function rotors(n,random){
 const u=new Float64Array(n*3)
 for(let j=0;j<u.length;j+=3){
  const z=2*random()-1,phi=2*Math.PI*random(),s=Math.sqrt(1-z*z)
  u[j]=s*Math.cos(phi);u[j+1]=s*Math.sin(phi);u[j+2]=z
 }
 return u
}
export function rotate(u,H,field,dt,normal){
 const noise=Math.sqrt(6*dt)
 for(let j=0;j<u.length;j+=3){
  const x=u[j],y=u[j+1],z=u[j+2]
  const a=3*dt*H[j]+noise*normal(),b=3*dt*H[j+1]+noise*normal(),c=3*dt*(H[j+2]+field)+noise*normal()
  const keep=1-a*x-b*y-c*z
  const norm=Math.hypot(keep*x+a,keep*y+b,keep*z+c)
  u[j]=(keep*x+a)/norm;u[j+1]=(keep*y+b)/norm;u[j+2]=(keep*z+c)/norm
 }
}
// Force and negative orientation derivatives come from the same tapered energy.
export function dipole(u,H,i,j,x,y,z,cut,lambda,out){
 const r=Math.hypot(x,y,z)
 if(!(r>.4))throw Error('粒子の重なりが大きすぎます。相互作用を弱めてください。')
 x/=r;y/=r;z/=r
 const a=u[i]*x+u[i+1]*y+u[i+2]*z,b=u[j]*x+u[j+1]*y+u[j+2]*z
 const c=u[i]*u[j]+u[i+1]*u[j+1]+u[i+2]*u[j+2]
 const t=Math.min(1,Math.max(0,1+4*(r-cut))),v=lambda/(r*r*r),w=v*(1-t*t*(3-2*t))
 const overlap=Math.max(0,1-r),rad=3*w/r*(c-5*a*b)+24*t*(1-t)*v*(c-3*a*b)+4000*overlap
 for(let k=0;k<3;k++){
  const d=k===0?x:k===1?y:z
  out[k]=rad*d+3*w/r*(a*u[j+k]+b*u[i+k])
  H[i+k]+=w*(3*b*d-u[j+k]);H[j+k]+=w*(3*a*d-u[i+k])
 }
 return w*(c-3*a*b)+2000*overlap**2
}
