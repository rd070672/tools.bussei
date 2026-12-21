import {materials,isBulk} from './presets.mjs'

export function structure(p,random){
 const {mode,dim,size,material}=p,m=materials[material],periodic=isBulk(mode)
 const spacing=p.spacing*(p.potential==='sc'?m.a/Math.SQRT2:p.sigma*2**(1/6))
 const simple=p.structure==='simple',bcc=p.structure==='bcc'
 const points=[],basis=simple?[[0,0,0]]:bcc?[[0,0,0],[.5,.5,.5]]:
  [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]
 const nx=dim===3?size:size*3,ny=dim===3?size:size*4,nz=dim===3?size:1
 const dx=dim===2||simple?spacing:bcc?2*spacing/Math.sqrt(3):Math.SQRT2*spacing
 const dy=dim===2&&!simple?dx*Math.sqrt(.75):dx
 let L=[nx*dx,ny*dy,nz*dx]
 for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
  if(dim===2)points.push([(x+.25+(simple?0:.5*(y%2)))*dx,(y+.5)*dy,0])
  else for(const [u,v,w] of basis)points.push([(x+u+.25)*dx,(y+v+.25)*dy,(z+w+.25)*dx])
 }
 const atoms=[],groups=[]
 const add=(r,g=0)=>{atoms.push(r);groups.push(g)}
 // group 1: stationary grip or base, 2: driven grip, 3: deposited atoms,
 // 4/5: hot/cold baths. All other atoms move freely.
 if(mode==='boundary'){
  const a=p.angle*Math.PI/360,left=[]
  // Cut at the same plane on both sides. Reject only cross-boundary
  // overlaps rather than deleting an entire strip of lattice sites.
  for(const sign of [-1,1])for(const [x,y,z] of points){
   const X=x-L[0]/2,Y=y-L[1]/2
   const u=X*Math.cos(a)-sign*Y*Math.sin(a),v=sign*X*Math.sin(a)+Y*Math.cos(a)
   if(sign<0?u>=0:u<0)continue
   if(sign<0&&u>-spacing)left.push([u,v,z])
   if(sign>0&&u<spacing&&left.some(([i,j,k])=>(u-i)**2+(v-j)**2+(z-k)**2<(.89*spacing)**2))continue
   add([u+L[0]/2,v+L[1]/2,z])
  }
 }else if(mode==='nano'){
  const center=L.map(v=>v/2),radius=.46*Math.min(L[0],L[1])
  const part=points.filter(r=>r.reduce((s,x,k)=>s+(k<dim?(x-center[k])**2:0),0)<radius*radius)
  const extent=Math.max(...part.map(r=>r[0]))-Math.min(...part.map(r=>r[0]))
  for(const r of part)add(r)
  if(p.shape==='pair'){
   for(const [x,y,z] of part)add([x+extent+p.gap*spacing,y,z])
   L[0]+=extent+p.gap*spacing
  }
 }else if(mode==='film'||mode==='friction'){
  const half=L[1]/2,base=points.filter(r=>r[1]<half)
  const bottom=Math.min(...base.map(r=>r[1])),top=Math.max(...base.map(r=>r[1]))
  for(const r of base)add(r,r[1]<bottom+.4*spacing?1:0)
  if(mode==='friction'){
   for(const [x,y,z] of base)add([x,y+top-bottom+p.gap*spacing,z],y>top-.4*spacing?2:0)
  }else{
   const layer=base.filter(r=>r[1]===top)
   for(const [x,,z] of layer)if(random()<.68)add([x+(random()-.5)*.2*spacing,top+spacing*(2.3+random()*2),z],3)
   if(!groups.includes(3))add([L[0]/2,top+spacing*3,L[2]/2*(dim===3?1:0)],3)
  }
 }else{
  const pool=points.slice()
  if(mode==='defect'||mode==='diffusion')
   for(let i=0;i<p.vacancies;i++)pool.splice(Math.floor(random()*pool.length),1)
  for(const r of pool){
   const end=r[0]<dx?1:r[0]>L[0]-dx?2:0
   add(r,mode==='strain'?end:mode==='heat'&&end?end+3:0)
  }
 }
 const n=atoms.length,types=new Uint8Array(n),indices=Array.from(types,(_,i)=>i)
 if(m.frac)for(let i=0;i<Math.round(n*p.frac/100);i++){
  const j=i+Math.floor(random()*(n-i))
  ;[indices[i],indices[j]]=[indices[j],indices[i]]
  types[indices[i]]=1
 }
 const masses=Float64Array.from(types,t=>m.mass*(t?p.massRatio:1))
 return {n,types,masses,groups:Uint8Array.from(groups),r:Float64Array.from(atoms.flat()),L,spacing,periodic}
}
