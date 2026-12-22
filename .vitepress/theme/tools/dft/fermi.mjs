import {cell,symmetry,transform,reciprocalOps} from './crystal.mjs'

export const extent=p=>['fcc','bcc'].includes(cell(p).type)?1:.5
const wrap=(x,n)=>(x%n+n)%n
// Conventional Cartesian k in units 2π/a. Use octahedral symmetry of
// the supported crystals and periodicity of the primitive k mesh.
export function interpolator(r,reduced=false){
  const c=cell(r.p),ops=reciprocalOps(symmetry(c)),n=r.p.mesh
  if(n<2)return null
  const offset=c.type==='sc'&&r.p.shift&&!(n%2) ? .5 : 0
  const id=(i,j,k)=>(wrap(i,n)*n+wrap(j,n))*n+wrap(k,n)
  const count=r.nb*(r.p.spin?2:1)
  const data=new Float64Array(n**3*count).fill(NaN)
  for(const x of r.levels){
    for(const op of ops){
      const u=op.reciprocal(x.k).map(v=>Math.round(v*n-offset))
      data[id(...u)*count+x.s*r.nb+x.band-1]=x.e-r.step.mu
    }
  }
  if(data.some(x=>!Number.isFinite(x)))throw Error('Incomplete k mesh')
  const primitive=reduced||Array.isArray(c.A[0])
  const signs=primitive?[[1,1]]:[[1,1],[-1,1],[1,-1],[-1,-1]]
  return (x,y,z)=>{
    const out=new Float64Array(count)
    // A primitive trilinear cell is skewed. Average the four distinct
    // sign orientations to restore cubic symmetry (permutations are exact).
    for(const [sx,sy] of signs){
      const v=(primitive?[x*n,y*n,z*n]:transform(c.A,[sx*x,sy*y,z],n)).map(t=>t-offset)
      const lo=v.map(Math.floor),f=v.map((a,i)=>a-lo[i])
      for(let i=0;i<8;i++){
        const a=i&1,b=i>>1&1,d=i>>2&1
        const w=1/signs.length*(a?f[0]:1-f[0])*(b?f[1]:1-f[1])*(d?f[2]:1-f[2])
        if(w<1e-14)continue
        const start=id(lo[0]+a,lo[1]+b,lo[2]+d)*count
        for(let j=0;j<count;j++)out[j]+=w*data[start+j]
      }
    }
    return out
  }
}

export function wedge(p,kz,divisions){
  const c=cell(p),step=extent(p)/divisions,route=[]
  if(Array.isArray(c.A[0])){
    for(let j=-divisions;j<=divisions;j++)for(let i=-divisions;i<=divisions;i++)route.push({k:[i*step,j*step,kz],i,j})
    return route
  }
  for(let i=0;i<=divisions;i++)for(let j=0;j<=i;j++){
    const k=transform(c.A,[i*step,j*step,kz]).map(t=>t-Math.round(t))
    route.push({k,i,j})
  }
  return route
}
export function plane(r,kz,divisions,precise,preview){
  const half=precise?divisions:40
  const limit=extent(r.p),values=[],size=half*2+1
  const triangle=precise?.dispersion.map(pt=>Float64Array.from(pt.energies.flat(),e=>e-r.step.mu))
  if(!triangle&&!preview)return null
  const wedgeValues=triangle||wedge(r.p,kz,half).map(({i,j})=>preview(i*limit/half,j*limit/half,kz))
  if(Array.isArray(cell(r.p).A[0]))return {size,limit,kz,values:wedgeValues,precise:!!precise,reduced:true}
  for(let j=-half;j<=half;j++)for(let i=-half;i<=half;i++){
    const a=Math.max(Math.abs(i),Math.abs(j)),b=Math.min(Math.abs(i),Math.abs(j))
    values.push(wedgeValues[a*(a+1)/2+b])
  }
  return {size,limit,kz,values,precise:!!precise}
}
// Half-space boundaries of the first Brillouin zone for cubic cells.
export function boundary(type,kz){
  const z=Math.abs(kz)
  const h=type==='sc' ? .5:type==='fcc'?1:Math.max(0,1-z)
  const t=type==='sc'?h:Math.max(0,Math.min(h,(type==='fcc'?1.5-z:1)-h))
  const w=type==='fcc'?Math.min(h,1.5-z):h
  return [[w,t],[t,w],[-t,w],[-w,t],[-w,-t],[-t,-w],[t,-w],[w,-t]]
}
export function planeCSV(grid,nb){
  const {values,size,limit,kz}=grid
  const rows=[(grid.reduced?'k1,k2,k3':'kx_2pi_a,ky_2pi_a,kz_2pi_a')+',spin,band,E_minus_mu_eV,method']
  const coord=i=>limit*(2*i/(size-1)-1)
  values.forEach((bands,i)=>bands.forEach((e,b)=>{
    rows.push([coord(i%size),coord(Math.floor(i/size)),kz,bands.length===nb?'both':b<nb?'up':'down',b%nb+1,e,grid.precise?'fixed_density':'mesh_interpolation'].join(','))
  }))
  return rows.join('\n')
}
// Marching squares with a bilinear asymptotic decider for saddle cells.
export function contours(grid,band,offset){
  const {size:n,values}=grid,lines=[]
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
    const p=j*n+i
    const [a,b,c,d]=[p,p+1,p+1+n,p+n].map(k=>values[k][band]-offset)
    const pts=[]
    if((a<0)!==(b<0))pts.push([i+a/(a-b),j])
    if((b<0)!==(c<0))pts.push([i+1,j+b/(b-c)])
    if((d<0)!==(c<0))pts.push([i+d/(d-c),j+1])
    if((a<0)!==(d<0))pts.push([i,j+a/(a-d)])
    if(pts.length===4&&a*c-b*d<0)pts.push(pts.shift())
    for(let m=0;m<pts.length;m+=2)lines.push([pts[m],pts[m+1]])
  }
  return lines
}
