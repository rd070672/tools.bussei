// Enumerate unordered pairs inside a sphere, using the minimum image only
// for periodic systems. Free atoms can leave the initial simulation box.
export function visitPairs(r,L,dim,periodic,radius,visit){
 const n=r.length/3,limit=radius*radius
 function pair(i,j){
  const x=r[3*i]-r[3*j],sx=periodic?L[0]*Math.round(x/L[0]):0
  let d=(x-sx)**2
  if(d>=limit)return
  const y=r[3*i+1]-r[3*j+1],sy=periodic?L[1]*Math.round(y/L[1]):0
  d+=(y-sy)**2
  if(d>=limit)return
  let sz=0
  if(dim===3){
   const z=r[3*i+2]-r[3*j+2]
   sz=periodic?L[2]*Math.round(z/L[2]):0
   d+=(z-sz)**2
  }
  if(d<limit)visit(i,j,d,sx,sy,sz)
 }
 if(n<512){
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)pair(i,j)
  return
 }
 // Each bin spans at least the search radius. In a short periodic
 // direction the two neighbouring bins can be the same bin.
 const counts=[0,1,2].map(k=>k>=dim?1:periodic?Math.max(1,Math.floor(L[k]/radius)):0)
 const sizes=counts.map((count,k)=>periodic&&k<dim?L[k]/count:radius)
 const offsets=counts.map(n=>n===1?[0]:n===2?[0,1]:[-1,0,1])
 const wrap=(v,k)=>counts[k]?v-counts[k]*Math.floor(v/counts[k]):v
 const key=(x,y,z)=>x+','+y+','+z
 const bins=new Map()
 for(let i=0;i<n;i++){
  const x=wrap(Math.floor(r[3*i]/sizes[0]),0),y=wrap(Math.floor(r[3*i+1]/sizes[1]),1)
  const z=dim===3?wrap(Math.floor(r[3*i+2]/sizes[2]),2):0
  const id=key(x,y,z)
  if(!bins.has(id))bins.set(id,{x,y,z,atoms:[],index:bins.size})
  bins.get(id).atoms.push(i)
 }
 for(const {x,y,z,atoms,index} of bins.values()){
  for(let a=0;a<atoms.length;a++)for(let b=0;b<a;b++)pair(atoms[a],atoms[b])
  for(const dx of offsets[0])for(const dy of offsets[1])for(const dz of offsets[2]){
   const other=bins.get(key(wrap(x+dx,0),wrap(y+dy,1),wrap(z+dz,2)))
   if(!other||other.index>=index)continue
   for(const i of atoms)for(const j of other.atoms)pair(Math.max(i,j),Math.min(i,j))
  }
 }
}
