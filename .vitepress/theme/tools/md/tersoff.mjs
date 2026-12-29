// Tersoff (1989 + erratum), Si(D), C and Ge from LAMMPS SiCGe.tersoff.
// These entries all use gamma=1, lambda3=0. No C-Ge cross term is defined.
const centers={
 Si:{c:100390,d:16.217,h:-.59825,n:.78734,beta:1.1e-6},
 C:{c:38049,d:4.3484,h:-.57058,n:.72751,beta:1.5724e-7},
 Ge:{c:106430,d:15.652,h:-.43884,n:.75627,beta:9.0166e-7}
}
function bond(A,B,l1,l2,R,D){
 return {A,B,l1,l2,R,D,cut:R+D,sigma:R*.8}
}
const radial={
 Si:bond(1830.8,471.18,2.4799,1.7322,2.85,.15),
 C:bond(1393.6,346.74,3.4879,2.2119,1.95,.15),
 Ge:bond(1769,419.23,2.4451,1.7047,2.95,.15),
 SiC:bond(1597.3111,395.1451,2.9839,1.97205,2.3573,.1527),
 SiGe:bond(1799.6347,444.7177,2.4625,1.71845,2.8996,.15)
}
export function tersoffPairs({species:[a,b]}){
 return b?[radial[a],radial[a+b],radial[b]]:[radial[a]]
}

// Unit vectors point from the centre to its neighbors, including image shifts.
export function tersoffBond(list,i,j,x,y,z,r,pair){
 const {A,B,l1,l2,R,D}=pair
 const t=Math.max(0,r-R+D)*Math.PI/(4*D)
 const f=Math.cos(t)**2,df=-Math.PI/(4*D)*Math.sin(2*t)
 const rep=A*Math.exp(-l1*r),att=-B*Math.exp(-l2*r)
 const v={r,f,df,rep,att,l1,l2}
 list[i].push({...v,j,x:-x/r,y:-y/r,z:-z/r})
 list[j].push({...v,j:i,x:x/r,y:y/r,z:z/r})
}
export function tersoffEnergy(list,types,species,atomEnergy,add){
 for(let i=0;i<list.length;i++){
  const {c,d,h,n,beta}=centers[species[types[i]]],c2=c*c,d2=d*d
  const bonds=list[i]
  for(const a of bonds){
   // zeta_ij depends on all other directed bonds i->k. Cache g and
   // dg/dcos for the force pass at this same i,j.
   let zeta=0
   for(const b of bonds)if(a!==b){
    b.cos=a.x*b.x+a.y*b.y+a.z*b.z
    const u=b.cos-h,den=d2+u*u
    b.g=1+c2/d2*u*u/den
    b.dg=2*c2*u/(den*den)
    zeta+=b.f*b.g
   }
   const power=(beta*zeta)**n,order=(1+power)**(-.5/n)
   const db=zeta ? -.5*order*power/((1+power)*zeta) : 0
   const energy=a.rep+order*a.att
   atomEnergy[i]+=.5*a.f*energy
   const dr=.5*(a.df*energy-a.f*(a.l1*a.rep+a.l2*order*a.att))
   const dz=.5*a.f*a.att*db
   let gx=dr*a.x,gy=dr*a.y,gz=dr*a.z
   for(const b of bonds)if(a!==b){
    const dc=dz*b.f*b.dg,rad=dz*b.df*b.g-dc*b.cos/b.r
    gx+=dc*(b.x-b.cos*a.x)/a.r
    gy+=dc*(b.y-b.cos*a.y)/a.r
    gz+=dc*(b.z-b.cos*a.z)/a.r
    add(i,b.j,-b.r*b.x,-b.r*b.y,-b.r*b.z,
     rad*b.x+dc*a.x/b.r,rad*b.y+dc*a.y/b.r,rad*b.z+dc*a.z/b.r)
   }
   add(i,a.j,-a.r*a.x,-a.r*a.y,-a.r*a.z,gx,gy,gz)
  }
 }
}
