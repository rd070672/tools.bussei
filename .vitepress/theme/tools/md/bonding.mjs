// Cleri–Rosato parameters (Sahara et al., Mater. Trans. 46, Table 1, set 2).
// The smooth taper is specific to this simulator.
export const gupta={
 Cu:{A:.0855,xi:1.224,p:10.96,q:2.278,r0:3.615/Math.SQRT2},
 Ni:{A:.0376,xi:1.070,p:16.999,q:1.189,r0:3.523/Math.SQRT2}
}

// Tosi–Fumi: C in 10^-60 erg cm^6, D in 10^-76 erg cm^8.
// Both conversion factors to eV Å^n are 1e-19 / e.
const unit=1/1.602176634,coulomb=14.39964548,alpha=.33
const rc=7.8
function tosi(rho,rows){
 return rows.map(([sum,C,D],i)=>[[1.25,1,.75][i]*.338*unit*Math.exp(sum/rho),rho,C*unit,D*unit])
}
const salts={
 NaCl:tosi(.317,[[2.34,1.68,.8],[2.755,11.2,13.9],[3.17,116,233]]),
 KCl:tosi(.337,[[2.926,24.3,24],[3.048,48,73],[3.17,124.5,250]])
}
// Ball–Grimes rigid-ion parameters (Henkelman et al., PRB 72, Table I).
// Mg-Mg is purely electrostatic. The short-range fits depend on the charge.
const oxides={
 bks:[[0,1,0],[18003.7572,1/4.87318,133.5381],[1388.773,1/2.76,175]],
 buck:[[0,1,0],[1279.69,.29969,0],[9547.96,.21916,32]],
 buck17:[[0,1,0],[929.69,.29909,0],[4870,.267,77]]
}
export function saltPairs(p,sigma){
 const z=p.potential==='tf'?1:p.potential==='buck'?2:1.7
 const q=p.potential==='bks'?[2.4,-1.2]:[z,-z]
 const rows=oxides[p.potential]??salts[p.material]
 return rows.map(([A,rho,C,D=0],i)=>({A,rho,C,D,cut:rc,sigma,
  charge:coulomb*q[i===2?1:0]*q[i===0?0:1],self:saltSelf*q[i===2?1:0]**2,
  min:p.potential==='bks'?[0,1.1,1.55][i]:0}))
}

// erfc(x) for x >= 0. Differentiate the same approximation for the force.
function screened(r,out){
 const x=alpha*r,t=1/(1+.3275911*x)
 const a=.254829592,b=-.284496736,c=1.421413741,d=-1.453152027,e=1.061405429
 const poly=t*(a+t*(b+t*(c+t*(d+t*e))))
 const dp=a+t*(2*b+t*(3*c+t*(4*d+t*5*e)))
 const f=Math.exp(-x*x)/r
 out[0]=poly*f
 out[1]=-(alpha*(.3275911*t*t*dp+2*x*poly)+poly/r)*f
}
export function saltRadial(r,pair,out){
 screened(r,out)
 const inv=1/(r*r),rep=pair.A*Math.exp(-r/pair.rho),six=inv*inv*inv
 const u=pair.C*six,v=pair.D*six*inv
 out[0]=pair.charge*out[0]+rep-u-v
 out[1]=pair.charge*out[1]-rep/pair.rho+(6*u+8*v)/r
 return out
}
// DSF self term per singly charged ion, including the linear shift.
const tail=[0,0]
screened(rc,tail)
const saltSelf=-coulomb*(alpha/Math.sqrt(Math.PI)+(tail[0]-rc*tail[1])/2)

// Original Finnis–Sinclair BCC Fe. The pair and density cutoffs differ.
export const iron={cut:3.569745,sigma:2.48,embedding:1.828905}
export function ironBond(r,out){
 const a=Math.min(0,r-3.4),b=r-iron.cut
 const poly=1.2371147-r*(.3592185+.0385607*r)
 const w=1.8*b/iron.cut
 out[0]=a*a*poly
 out[1]=b*b*(1+w)
 out[2]=2*a*poly-a*a*(.3592185+.0771214*r)
 out[3]=b*(2+3*w)
}

// Stillinger–Weber (1985), Si.sw, metal units. Record directed unit
// vectors from each centre to its neighbours for the angular term.
const sigma=2.0951,eps=2.1683
export const silicon={sigma,cut:1.8*sigma}
export function siliconBond(neighbors,i,j,x,y,z,r,out){
 const h=sigma/(r-silicon.cut),dh=-h*h/sigma
 const w=Math.exp(1.2*h),dx=x/r,dy=y/r,dz=z/r
 neighbors[i].push({j,x:-dx,y:-dy,z:-dz,r,w,dw:1.2*dh*w})
 neighbors[j].push({j:i,x:dx,y:dy,z:dz,r,w,dw:1.2*dh*w})
 const coeff=7.049556277*eps*Math.exp(h),b=.6022245584*(sigma/r)**4
 out[0]=coeff*(b-1)
 out[1]=coeff*((b-1)*dh-4*b/r)
}
export function siliconAngles(neighbors,atomEnergy,add){
 for(let i=0;i<neighbors.length;i++){
  const bonds=neighbors[i]
  for(let j=0;j<bonds.length;j++)for(let k=0;k<j;k++){
   const a=bonds[j],b=bonds[k],cos=a.x*b.x+a.y*b.y+a.z*b.z
   const t=cos+1/3,c=21*eps*t*t,angular=42*eps*a.w*b.w*t
   atomEnergy[i]+=c*a.w*b.w
   // Force on the centre is the sum of the two bond-vector gradients.
   const u=angular/a.r,v=angular/b.r
   const g=c*a.dw*b.w-cos*u,h=c*b.dw*a.w-cos*v
   add(i,a.j,-a.r*a.x,-a.r*a.y,-a.r*a.z,g*a.x+u*b.x,g*a.y+u*b.y,g*a.z+u*b.z)
   add(i,b.j,-b.r*b.x,-b.r*b.y,-b.r*b.z,h*b.x+v*a.x,h*b.y+v*a.y,h*b.z+v*a.z)
  }
 }
}
