import {alloys} from './composition.mjs'
// Ga q3 from the same CP2K GTH_POTENTIALS revision as gth.json, with the 3d shell frozen like Ge q4.
import gallium from './ga-q3.json' with { type: 'json' }
import gth from './gth.json' with { type: 'json' }

export const bohr = .529177210903, ha = 27.211386246
const {PI:pi, sqrt, exp, cos, sin} = Math
const tau=2*pi
export const elements=Object.keys(gth.PBE).sort()
// Lattice, lattice constant in Å, and initial spin moment in μB/cell.
export const materials = {
  Si: ['fcc',5.431,0], C: ['hex',2.46,0], PdCoO2:['rhombo',2.83,0], FeCo:['bcc',2.866,2.2], Ge: ['fcc',5.658,0],
  Al: ['fcc',4.05,0], Cu:['fcc',3.615,0], Na: ['bcc',4.23,0],
  NaCl: ['fcc',5.64,0], MgO: ['fcc',4.212,0],
  Fe: ['bcc',2.866,2.2], Ni: ['fcc',3.524,.6], Co: ['fcc',3.544,1.6],
  Fe4N: ['sc',3.795,9],
  Co2MnGeGa:['fcc',5.77,5],Co2MnGa:['fcc',5.77,4],Co2MnSi:['fcc',5.65,5],Fe3GeTe2:['hex',4.0129,10]
}
const lattices = {
  fcc: [[0,.5,.5],[-1,1,1],4],
  bcc: [[-.5,.5,.5],[0,1,1],2],
  sc: [[1,0,0],[1,0,0],1]
}
const zero=[0,0,0], half=[.5,.5,.5]
const heusler=z=>[['Mn',zero],[z,half],['Co',[.25,.25,.25]],['Co',[-.25,-.25,-.25]]]
const bases={
  Co2MnGeGa:heusler('Ge/Ga'),Co2MnGa:heusler('Ga'),Co2MnSi:heusler('Si'),
  NaCl:[['Na',zero],['Cl',half]], MgO:[['Mg',zero],['O',half]],
  Fe4N:[['Fe',zero],['Fe',[0,.5,.5]],['Fe',[.5,0,.5]],['Fe',[.5,.5,0]],['N',half]]
}
function general(type,A,sites){
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
  const normals=A.map((_,i)=>cross(A[(i+1)%3],A[(i+2)%3]))
  const volume=dot(A[0],normals[0])
  return {type,A,B:normals.map(v=>v.map(t=>t/volume)),m:1/Math.abs(volume),sites}
}
export function lattice(material,structure){
  if(structure){
    const type=material==='PdCoO2'?'rhombo':['Fe3GeTe2','C'].includes(material)?'hex':'custom'
    return general(type,structure.A,structure.sites)
  }
  if(material==='C')return general('hex',[[1,0,0],[-.5,Math.sqrt(.75),0],[0,0,12/2.46]],
    [['C',[1/6,-1/6,0]],['C',[-1/6,1/6,0]]])
  if(material==='PdCoO2'){
    // R-3m. Sum of the primitive translations is the hexagonal c axis.
    const z=17.743/(3*2.83),s=Math.sqrt(3)/6,u=.1112
    return general('rhombo',[[.5,s,z],[-.5,s,z],[0,-2*s,z]],
      [['Pd',zero],['Co',half],['O',[u,u,u]],['O',[-u,-u,-u]]])
  }
  if(material==='Fe3GeTe2'){
    // Mayoh et al., Table 2. Idealize the partially occupied 2c site to Fe3GeTe2.
    const sites=[]
    function pair(s,x,y,z){sites.push([s,[x,y,z]],[s,[-x,-y,-z]])}
    pair('Fe',0,0,.6703);pair('Fe',0,0,.1703)
    pair('Fe',-1/3,1/3,-.25);pair('Ge',1/3,-1/3,-.25)
    pair('Te',-1/3,1/3,.58992);pair('Te',1/3,-1/3,.08992)
    return general('hex',[[1,0,0],[-.5,Math.sqrt(.75),0],[0,0,16.3428/4.0129]],sites)
  }
  const [type]=materials[material], [A,B,m]=lattices[type]
  const diamond=['Si','Ge'].includes(material)
  const sites=diamond ? [1,-1].map(s=>[material,half.map(t=>t*s/4)]) : bases[material]||[[material,zero]]
  return {type,A,B,m,sites}
}
const moduloZero=x=>Math.abs(x-Math.round(x))<1e-9
export function cell(settings){
  const {material,xc,a,structure}=settings
  const {type,A,B,m,sites}=lattice(material,structure)
  const atoms=sites.map(([symbol,p])=>({symbol,p,...(settings.gaQ3&&symbol==='Ga'?gallium[xc]:gth[xc][symbol])}))
  const spec=alloys[material]
  if(spec){
    const {site,key,from,to,symbol}=spec,p=sites[site][1],x=(settings[key]??0)/100
    const parts=[[gth[xc][from],1-x],[to==='Ga'?gallium[xc]:gth[xc][to],x]]
      .filter(([,w])=>w>0).map(([pot,w])=>({...pot,w,p}))
    const q=parts.reduce((sum,t)=>sum+t.w*t.q,0)
    // Mix operators on the actual substitution site. Ewald sees a single ion.
    atoms[site]={symbol,p,q,parts,name:parts.map(t=>t.name).join(' + '),
      channels:parts.flatMap(t=>t.channels.map(([r,h],l)=>[r,h.map(row=>row.map(v=>v*t.w)),l]))}
  }
  const length=a/bohr
  const pairs=atoms.map(a=>atoms.findIndex(b=>a.symbol===b.symbol&&a.p.every((t,i)=>moduloZero(t+b.p[i]))))
  const complex=pairs.includes(-1)
  return {type,A,B,length,pairs,complex,volume:length**3/m,atoms,ne:atoms.reduce((s,x)=>s+x.q,0)}
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm2=a=>dot(a,a)
export function transform(matrix,v,f=1){
  const [d,b]=matrix
  if(Array.isArray(d))return [0,1,2].map(i=>f*(v[0]*d[i]+v[1]*b[i]+v[2]*matrix[2][i]))
  const off=b*(v[0]+v[1]+v[2])
  return v.map(x=>f*((d-b)*x+off))
}
const wrap=(x,n)=>(x%n+n)%n
const signed=(x,n)=>x>=n/2?x-n:x
export const dimensions=n=>Array.isArray(n)?n:[n,n,n]
export const gridCount=n=>dimensions(n).reduce((a,b)=>a*b,1)
function index([x,y,z],n){
  const [a,b,c]=dimensions(n)
  return (wrap(x,a)*b+wrap(y,b))*c+wrap(z,c)
}
export function waveIndex(i,n){
  const [x,y,z]=dimensions(n)
  return [signed(Math.floor(i/y/z),x),signed(Math.floor(i/z)%y,y),signed(i%z,z)]
}
const axes=[[1,0,0],[0,1,0],[0,0,1]]
// Real-space operations may exchange diamond sublattices. Translations
// affect the density, but drop out of the star of a k point.
export function symmetry({A,B,atoms,type}){
  if(type==='rhombo'){
    const ops=[]
    for(const p of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]])for(const s of [1,-1]){
      const rotate=v=>p.map(j=>s*v[j])
      ops.push({rows:axes.map(rotate),shift:zero,reciprocal:rotate,permutation:p})
    }
    return ops
  }
  if(Array.isArray(A[0]))return [{rows:axes,shift:zero,reciprocal:v=>v,permutation:[0,1,2]}]
  const group=[]
  for(const p of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,1,0],[2,0,1]]){
    for(let signs=0;signs<8;signs++){
      const rotate=v=>p.map((j,i)=>v[j]*(signs>>i&1?-1:1))
      const direct=v=>transform(B,rotate(transform(A,v)))
      const reciprocal=v=>transform(A,rotate(transform(B,v)))
      const origin=direct(atoms[0].p)
      for(const candidate of atoms){
        if(candidate.symbol!==atoms[0].symbol) continue
        const shift=candidate.p.map((x,i)=>x-origin[i])
        if(atoms.every(atom=>{
          const v=direct(atom.p)
          return atoms.some(t=>atom.symbol===t.symbol && t.p.every((x,i)=>Number.isInteger(x-v[i]-shift[i])))
        })){
          group.push({rows:axes.map(direct),shift,reciprocal,permutation:p})
          break
        }
      }
    }
  }
  return group
}
// A real scalar potential in each spin channel relates k to -k even
// without spatial inversion. This conjugation does not rotate real space.
export function reciprocalOps(ops){
  return ops.length===1?[...ops,{...ops[0],reciprocal:k=>k.map(t=>-t)}]:ops
}
function orbits(n,ops,real,offset=0){
  const seen=new Uint8Array(n**3), groups=[]
  for(let i=0;i<seen.length;i++){
    if(seen[i])continue
    const x=Math.floor(i/(n*n)),y=Math.floor(i/n)%n,z=i%n, ids=[]
    for(const {rows:[u,v,w],shift,reciprocal} of ops){
      const j=index(real?shift.map((t,k)=>t*n+x*u[k]+y*v[k]+z*w[k]):reciprocal([x+offset,y+offset,z+offset]).map(t=>t-offset),n)
      if(!seen[j]){seen[j]=1;ids.push(j)}
    }
    groups.push(ids)
  }
  return groups
}
// A half step in all three primitive directions preserves the full cubic
// group for the simple cubic cell. Do not assume this for fcc/bcc bases.
export function mesh(n,ops,shifted=false){
  const offset=shifted ? .5 : 0
  return orbits(n,ops,false,offset).map(ids=>{
    const i=ids[0]
    return {k:[Math.floor(i/n/n),Math.floor(i/n)%n,i%n].map(t=>signed(t+offset,n)/n),weight:ids.length/n**3}
  })
}
export function symmetrizer(n,ops){
  if(ops.length===1)return ()=>{}
  const groups=orbits(dimensions(n)[0],ops,true)
  return rho=>{
    for(const ids of groups){
      let t=0
      for(const j of ids)t+=rho[j]
      for(const j of ids)rho[j]=t/ids.length
    }
  }
}
export function path({type,A,B},segments){
  if(Array.isArray(A[0])){
    const hex=type==='hex'
    const rhombo=type==='rhombo'
    const v=rhombo?[zero,[0,.5,.5],half,zero,[.5,0,0],half]:hex?[zero,[.5,0,0],[1/3,1/3,0],zero,[0,0,.5],[.5,0,.5],[1/3,1/3,.5],[0,0,.5]]:
      [zero,[.5,0,0],zero,[0,.5,0],zero,[0,0,.5]]
    const labels=rhombo?'ΓFZΓLZ':hex?'ΓMKΓALHA':'Γ1Γ2Γ3'
    const points=[]
    let distance=0
    for(let i=0;i<v.length-1;i++){
      const step=v[i+1].map((t,j)=>(t-v[i][j])/segments)
      for(let u=0;u<segments;u++){
        points.push({k:v[i].map((t,j)=>t+u*step[j]),label:u?'':labels[i],distance})
        distance+=sqrt(norm2(transform(B,step)))
      }
    }
    return [...points,{k:v.at(-1),label:labels.at(-1),distance}]
  }
  const vertices={
    fcc:{Γ:zero,X:[0,1,0],W:[.5,1,0],K:[.75,.75,0],L:half},
    bcc:{Γ:zero,H:[0,1,0],N:[.5,.5,0],P:half},
    sc:{Γ:zero,X:[.5,0,0],M:[.5,.5,0],R:half}
  }[type]
  const names={fcc:'ΓXWKΓL',bcc:'ΓHNΓPH',sc:'ΓXMΓRX'}[type]
  const points=[]
  let distance=0
  for(let i=0;i<names.length-1;i++){
    const p=vertices[names[i]], delta=vertices[names[i+1]].map((t,j)=>t-p[j])
    for(let l=0;l<segments;l++){
      points.push({k:transform(A,p.map((v,j)=>v+delta[j]*l/segments)),label:l?'':names[i],distance})
      distance+=sqrt(norm2(delta))/segments
    }
  }
  points.push({k:transform(A,vertices[names.at(-1)]),label:names.at(-1),distance})
  return points
}
// erfc by the positive lower gamma series near zero, continued fraction at large x.
function erfc(x){
  const t=x*x, factor=exp(-t)*x/sqrt(pi)
  if(t<2){
    let sum=2,term=2
    for(let i=1;i<=32;i++){term*=t/(i+.5);sum+=term}
    return 1-factor*sum
  }
  let f=0
  for(let i=64;i>0;i--)f=i*(.5-i)/(t+2*i+.5+f)
  return factor/(t+.5+f)
}
export function ewald({A,B,length,volume,atoms,ne},forces){
  const eta=3/Math.cbrt(volume)
  let e=-pi*ne**2/(2*eta**2*volume)
  for(const a of atoms)e-=a.q*a.q*eta/sqrt(pi)
  // Include all terms up to eta*r=6 and |G|/(2 eta)=6 for skew cells.
  const bounds=Array.isArray(A[0])?A.map((v,i)=>Math.ceil(Math.max(
    6*sqrt(norm2(B[i]))/(eta*length)+2,12*eta*length*sqrt(norm2(v))/tau))):[7,7,7]
  const [u,v,w]=bounds
  for(let i=-u;i<=u;i++)for(let j=-v;j<=v;j++)for(let k=-w;k<=w;k++){
    const h=[i,j,k],g=transform(B,h,tau/length),g2=norm2(g)
    let re=0,im=0
    for(const a of atoms){
      const phase=tau*dot(a.p,h)
      re+=a.q*cos(phase); im+=a.q*sin(phase)
      for(const b of atoms){
        const dr=transform(A,h.map((v,d)=>v+a.p[d]-b.p[d]),length),r=sqrt(norm2(dr))
        if(r && eta*r<6){
          const screened=erfc(eta*r)/r
          e+=.5*a.q*b.q*screened
          if(forces){
            const f=a.q*b.q*(screened+2*eta/sqrt(pi)*exp(-eta*eta*r*r))/(r*r)
            const row=forces[atoms.indexOf(a)]
            for(let d=0;d<3;d++)row[d]+=f*dr[d]
          }
        }
      }
    }
    if(g2){
      const factor=tau/volume*exp(-g2/(4*eta*eta))/g2
      e+=factor*(re*re+im*im)
      if(forces)atoms.forEach(({q,p},i)=>{
        const t=tau*dot(p,h),f=2*factor*q*(re*sin(t)-im*cos(t))
        for(let d=0;d<3;d++)forces[i][d]+=f*g[d]
      })
    }
  }
  return e
}
export function gridSize({length,A},cut){
  // The largest reduced component of a product G-G' is bounded by 2|a_i| K / 2π.
  if(Array.isArray(A[0])){
    const dims=A.map(a=>[8,12,16,18,24,32,36,48,54,64,72,96,108,128,144,162,192,216,256].find(n=>n>4*length*sqrt(norm2(a)*cut)/tau))
    return dims.every(Boolean)?dims:undefined
  }
  return [8,12,16,24,32,36,48,64,72,96].find(n=>n>4*length*sqrt(norm2(A)*cut)/tau)
}
export function localPotential({q,r,c:[a=0,b=0,c=0,d=0]},g2){
  const t=g2*r*r
  const poly=a+b*(3-t)+c*(15-10*t+t*t)+d*(105-105*t+21*t*t-t**3)
  return exp(-t/2)*((g2?-2*tau*q/g2:tau*q*r*r)+tau**1.5*r**3*poly)
}
export function fields({atoms,volume,B,length,complex},n){
  const m=gridCount(n),xyz=new Float64Array(m*3),ionic=new Float64Array(m),initial=new Float64Array(m)
  const ionIm=complex?new Float64Array(m):null,initIm=complex?new Float64Array(m):null
  const ions=atoms.flatMap(a=>a.parts||[a])
  for(let i=0;i<m;i++){
    const h=waveIndex(i,n)
    const g=transform(B,h,tau/length),g2=norm2(g)
    for(let j=0;j<3;j++)xyz[m*j+i]=g[j]
    for(const ion of ions){
      const {q,p,w=1}=ion
      const s=w*cos(tau*dot(h,p))/volume,local=localPotential(ion,g2)
      const core=q>=16?8:0
      const seed=core*exp(-.08*g2)+(q-core)*exp(-.45*g2)
      ionic[i]+=s*local;initial[i]+=s*seed
      if(complex){
        const im=-w*sin(tau*dot(h,p))/volume
        ionIm[i]+=im*local;initIm[i]+=im*seed
      }
    }
  }
  return {xyz,ionic,initial,ionIm,initIm}
}
function solid(l,[x,y,z]){
  if(l===0)return [1/sqrt(4*pi)]
  if(l===1)return [x,y,z].map(t=>t*sqrt(3/(4*pi)))
  if(l===3){
    // Real solid harmonics in the order m = 0, ±1, ±2, ±3. Keep q=0 regular.
    const a=x*x,b=y*y,c=z*z,f=sqrt(7/(16*pi))
    const m1=f*sqrt(3/2)*(4*c-a-b),m2=f*sqrt(15)*z,m3=f*sqrt(5/2)
    return [f*z*(2*c-3*(a+b)),m1*x,m1*y,m2*(a-b),2*m2*x*y,
      m3*x*(a-3*b),m3*y*(3*a-b)]
  }
  return [x*y,x*z,y*z,(x*x-y*y)/2,(2*z*z-x*x-y*y)/sqrt(12)].map(t=>t*sqrt(15/(4*pi)))
}
function gammaHalf(i){
  let f=sqrt(pi)
  for(let j=0;j<i;j++)f*=j+.5
  return f
}
export function basis({A,B,length,volume,atoms,pairs,complex},k,cut,n){
  const bound=[0,1,2].map(i=>Math.ceil(length*sqrt(norm2(Array.isArray(A[0])?A[i]:A)*cut)/tau+Math.abs(k[i])))
  const waves=[]
  for(let i=-bound[0];i<=bound[0];i++)for(let j=-bound[1];j<=bound[1];j++)for(let l=-bound[2];l<=bound[2];l++){
    const h=[i,j,l],q=transform(B,h.map((v,d)=>v+k[d]),tau/length)
    const g2=norm2(q)
    if(g2<=cut+1e-10)waves.push({h,q,kin:g2/2,id:index(h,n)})
  }
  waves.sort((a,b)=>a.kin-b.kin)
  return {waves,...projectors({volume,atoms,complex,pairs},waves),indices:waves.map(w=>w.id),kin:waves.map(w=>w.kin)}
}
export function projectors({volume,atoms,complex,pairs},waves,onlyBeta=false){
  const size=waves.length
  // Inversion-paired sites contribute cos(G·r)cos(G'·r)+sin(G·r)sin(G'·r).
  const count=atoms.reduce((s,a)=>s+a.channels.reduce((v,[,h,order],l)=>v+(2*(order??l)+1)*h.length,0),0)
  const size2=complex?2*size:size
  const beta=new Float64Array(count*size2),betaH=onlyBeta?null:new Float64Array(count*size2)
  let col=0
  for(const [site,{p,channels}] of atoms.entries()){
    const paired=!complex&&pairs[site]!==site
    const factors=waves.map(w=>{
      const t=tau*dot(w.h,p)
      return complex?[cos(t),-sin(t)]:[paired?sqrt(2)*(site<pairs[site]?cos(t):sin(t)):cos(t)]
    })
    channels.forEach(([r,h,order],index)=>{
      const l=order??index
      if(!h.length)return
      const norm=h.map((_,j)=>(tau*r)**1.5*sqrt(2/(volume*gammaHalf(l+2*j+1))))
      waves.forEach(({q,kin},i)=>{
        const t=2*kin*r*r, f=exp(-t/2)
        const poly=[1,2*l+3-t,(2*l+3)*(2*l+5)-2*(2*l+5)*t+t*t]
        solid(l,q.map(x=>x*r)).forEach((y,m)=>{
          for(let part=0;part<factors[i].length;part++)for(let j=0;j<h.length;j++){
            const start=i+size*part+size2*(col+m*h.length)
            const v=factors[i][part]*f*y*norm[j]*poly[j]
            beta[start+j*size2]=v
            if(betaH)for(let u=0;u<h.length;u++)betaH[start+u*size2]+=v*h[j][u]
          }
        })
      })
      col+=(2*l+1)*h.length
    })
  }
  return {size,count,beta,betaH}
}
