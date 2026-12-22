import gth from './gth.json' with { type: 'json' }

export const bohr = .529177210903, ha = 27.211386246
const {PI:pi, sqrt, exp, cos, sin} = Math
const tau=2*pi
export const materials = {
  Si: ['fcc',5.431,16,0], C: ['fcc',3.567,36,0], Ge: ['fcc',5.658,20,0],
  Al: ['fcc',4.05,16,0], Na: ['bcc',4.23,12,0],
  NaCl: ['fcc',5.64,24,0], MgO: ['fcc',4.212,40,0],
  Fe: ['bcc',2.866,100,2.2], Ni: ['fcc',3.524,100,.6], Co: ['fcc',3.544,100,1.6],
  Fe4N: ['sc',3.795,60,9]
}
const lattices = {
  fcc: [[0,.5,.5],[-1,1,1],4],
  bcc: [[-.5,.5,.5],[0,1,1],2],
  sc: [[1,0,0],[1,0,0],1]
}
const zero=[0,0,0], half=[.5,.5,.5]
const bases={
  NaCl:[['Na',zero],['Cl',half]], MgO:[['Mg',zero],['O',half]],
  Fe4N:[['Fe',zero],['Fe',[0,.5,.5]],['Fe',[.5,0,.5]],['Fe',[.5,.5,0]],['N',half]]
}
export function lattice(material){
  const [type]=materials[material], [A,B,m]=lattices[type]
  const diamond=['Si','C','Ge'].includes(material)
  const sites=diamond ? [1,-1].map(s=>[material,half.map(t=>t*s/4)]) : bases[material]||[[material,zero]]
  return {type,A,B,m,sites}
}
export function cell({material,xc,a}){
  const {type,A,B,m,sites}=lattice(material)
  const atoms=sites.map(([symbol,p])=>({symbol,p,...gth[xc][symbol]}))
  const length=a/bohr
  return {type,A,B,length,volume:length**3/m,atoms,ne:atoms.reduce((s,x)=>s+x.q,0)}
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm2=a=>dot(a,a)
export function transform([d,b],v,f=1){
  const off=b*(v[0]+v[1]+v[2])
  return v.map(x=>f*((d-b)*x+off))
}
const wrap=(x,n)=>(x%n+n)%n
const signed=(x,n)=>x>=n/2?x-n:x
const index=([x,y,z],n)=>(wrap(x,n)*n+wrap(y,n))*n+wrap(z,n)
const axes=[[1,0,0],[0,1,0],[0,0,1]]
// Real-space operations may exchange diamond sublattices. Translations
// affect the density, but drop out of the star of a k point.
export function symmetry({A,B,atoms}){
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
  const groups=orbits(n,ops,true)
  return rho=>{
    for(const ids of groups){
      let t=0
      for(const j of ids)t+=rho[j]
      for(const j of ids)rho[j]=t/ids.length
    }
  }
}
export function path({type,A},segments){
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
export function ewald({A,B,length,volume,atoms,ne}){
  const eta=3/Math.cbrt(volume)
  let e=-pi*ne**2/(2*eta**2*volume)
  for(const a of atoms)e-=a.q*a.q*eta/sqrt(pi)
  for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++)for(let k=-7;k<=7;k++){
    const h=[i,j,k], g2=norm2(transform(B,h,tau/length))
    let re=0,im=0
    for(const a of atoms){
      const phase=tau*dot(a.p,h)
      re+=a.q*cos(phase); im+=a.q*sin(phase)
      for(const b of atoms){
        const r=sqrt(norm2(transform(A,h.map((v,d)=>v+a.p[d]-b.p[d]),length)))
        if(r && eta*r<6)e+=.5*a.q*b.q*erfc(eta*r)/r
      }
    }
    if(g2)e+=tau/volume*(re*re+im*im)*exp(-g2/(4*eta*eta))/g2
  }
  return e
}
export function gridSize({length,A},cut){
  // The largest reduced component of a product G-G' is bounded by 2|a_i| K / 2π.
  return [8,12,16,24,32,36,48,64,72,96].find(n=>n>4*length*sqrt(norm2(A)*cut)/tau)
}
export function fields({atoms,volume,B,length},n){
  const m=n**3,xyz=new Float64Array(m*3),ionic=new Float64Array(m),initial=new Float64Array(m)
  for(let i=0;i<m;i++){
    const h=[Math.floor(i/n/n),Math.floor(i/n)%n,i%n].map(t=>signed(t,n))
    const g=transform(B,h,tau/length),g2=norm2(g)
    for(let j=0;j<3;j++)xyz[m*j+i]=g[j]
    for(const {q,r,c:[a=0,b=0,c=0,d=0],p} of atoms){
      const s=cos(tau*dot(h,p))/volume,t=g2*r*r
      const poly=a+b*(3-t)+c*(15-10*t+t*t)+d*(105-105*t+21*t*t-t**3)
      ionic[i]+=s*exp(-t/2)*((g2?-2*tau*q/g2:tau*q*r*r)+tau**1.5*r**3*poly)
      const core=q>=16?8:0
      initial[i]+=s*(core*exp(-.08*g2)+(q-core)*exp(-.45*g2))
    }
  }
  return {xyz,ionic,initial}
}
function solid(l,[x,y,z]){
  if(l===0)return [1/sqrt(4*pi)]
  if(l===1)return [x,y,z].map(t=>t*sqrt(3/(4*pi)))
  return [x*y,x*z,y*z,(x*x-y*y)/2,(2*z*z-x*x-y*y)/sqrt(12)].map(t=>t*sqrt(15/(4*pi)))
}
function gammaHalf(i){
  let f=sqrt(pi)
  for(let j=0;j<i;j++)f*=j+.5
  return f
}
export function basis({A,B,length,volume,atoms},k,cut,n){
  const waves=[], bound=Math.ceil(length*sqrt(norm2(A)*cut)/tau+Math.max(...k.map(Math.abs)))
  for(let i=-bound;i<=bound;i++)for(let j=-bound;j<=bound;j++)for(let l=-bound;l<=bound;l++){
    const h=[i,j,l],q=transform(B,h.map((v,d)=>v+k[d]),tau/length)
    const g2=norm2(q)
    if(g2<=cut+1e-10)waves.push({h,q,kin:g2/2,id:index(h,n)})
  }
  waves.sort((a,b)=>a.kin-b.kin)
  const size=waves.length
  // Inversion-paired sites contribute cos(G·r)cos(G'·r)+sin(G·r)sin(G'·r).
  const paired=atoms[0].p[0]!==0
  const centers=paired?[atoms[0]]:atoms
  const count=centers.reduce((s,a)=>s+a.channels.reduce((v,[,h],l)=>v+(2*l+1)*h.length,0),0)*(paired?2:1)
  const beta=new Float64Array(count*size), betaH=new Float64Array(count*size)
  let col=0
  for(const {p,channels} of centers)for(const phase of paired?[cos,sin]:[cos]){
    const factors=waves.map(w=>phase(tau*dot(w.h,p))*sqrt(paired?2:1))
    channels.forEach(([r,h],l)=>{
      if(!h.length)return
      const norm=h.map((_,j)=>(tau*r)**1.5*sqrt(2/(volume*gammaHalf(l+2*j+1))))
      waves.forEach(({q,kin},i)=>{
        const t=2*kin*r*r, f=factors[i]*exp(-t/2)
        const poly=[1,2*l+3-t,(2*l+3)*(2*l+5)-2*(2*l+5)*t+t*t]
        solid(l,q.map(x=>x*r)).forEach((y,m)=>{
          const start=i+size*(col+m*h.length)
          for(let j=0;j<h.length;j++){
            const v=f*y*norm[j]*poly[j]
            beta[start+j*size]=v
            for(let u=0;u<h.length;u++)betaH[start+u*size]+=v*h[j][u]
          }
        })
      })
      col+=(2*l+1)*h.length
    })
  }
  return {size,count,beta,betaH,indices:waves.map(w=>w.id),kin:waves.map(w=>w.kin)}
}
