import {unit} from './wannier.mjs'
const kb=8.617333262145e-5
export const iron=[[25,1,554.6437],[25,5,574.295],[125,5,729.8276]]
export function wpout(s){
  const rows=[]
  const pattern=/AHC\s*\(S\/cm\)\s+x\s+y\s+z\s*=+\s+([-+.0-9eEdD]+)\s+([-+.0-9eEdD]+)\s+([-+.0-9eEdD]+)/gi
  for(const [,x,y,z] of s.matchAll(pattern)){
    const v=[x,y,z].map(x=>Number(x.replace(/[dD]/,'e')))
    if(v.every(Number.isFinite))rows.push(v)
  }
  if(!rows.length)throw Error('format')
  return rows
}
// Section 5: a single avoided crossing, repeated at spacing d along z.
// This is a local contribution, limited to the square |q_i| < Q.
export function dirac({gap,mesh,spacing,reverse}){
  const a=2,Q=.25,delta=(reverse?-1:1)*gap/1000,h=2*Q/mesh,rows=[]
  for(let i=0;i<mesh;i++)for(let j=0;j<mesh;j++){
    const e=Math.hypot(delta,a*((i+.5)*h-Q),a*((j+.5)*h-Q))
    const omega=a*a*delta/(2*e**3),weight=-unit*h*h*omega/((2*Math.PI)**2*spacing)
    rows.push([-e,weight],[e,-weight])
  }
  return rows
}
export function distribution(rows){
  rows.sort((a,b)=>a[0]-b[0])
  const total=new Float64Array(rows.length+1)
  rows.forEach((r,i)=>{total[i+1]=total[i]+r[1]})
  return e=>{
    let i=0,j=rows.length
    while(i<j){
      const k=(i+j)>>1
      if(rows[k][0]<=e)i=k+1
      else j=k
    }
    return total[i]
  }
}
export function gaussian(x){return 500*Math.exp(-.5*(x/.05)**2)}
// Fermi derivative and entropy. Energy in eV, sigma in S/cm, alpha in A/(m K).
export function scan({temperature:T,mode,ef=0},rows){
  const at=mode==='model'?gaussian:distribution(rows)
  const center=mode==='tb'?ef:0
  const out=[]
  // Sum steps analytically for discrete spectra on a bounded thermal window.
  const bins=Array.from({length:201},(_,i)=>(i-100)/400)
  if(mode==='model'){
    for(const mu of bins){
      let s=0,a=0
      if(T>0)for(let i=-1200;i<=1200;i++){
        const x=i*.025,v=.025*at(mu+kb*T*x)/(4*Math.cosh(x/2)**2)
        s+=v;a-=100*kb*x*v
      }
      const y=at(mu)
      out.push([mu,y,T?s:y,a,100*Math.PI**2*kb**2*T*mu*y/(3*.05**2)])
    }
  }else{
    for(const m of bins){
      const mu=center+m,zero=at(mu)
      let s=zero,a=0
      if(T>0){
        const width=kb*T
        for(const [e,w] of rows){
          const x=(e-mu)/width
          if(x<-32)continue
          if(x>32)break
          const b=Math.abs(x),t=Math.exp(-b),f=t/(1+t)
          s+=w*(x>0?f:-f)
          a-=100*kb*w*(Math.log1p(t)+b*f)
        }
      }
      out.push([m,zero,s,a])
    }
  }
  return out
}
