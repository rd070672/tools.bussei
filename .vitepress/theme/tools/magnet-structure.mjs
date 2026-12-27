// The spatial seed is independent of the initial magnetization. Draw centers
// in physical space so refinement samples the same microstructure.
export const identity=[1,0,0,0,1,0,0,0,1]
function random(seed){
 let state=seed
 return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
}
export function check(x,a,b,name,integer=false){
 if(!Number.isFinite(x)||x<a||x>b||(integer&&!Number.isInteger(x)))
  throw Error(name+' は '+a+' ～ '+b+(integer?' の整数で指定してください。':' の範囲で入力してください。'))
}
// Rows are the local crystal axes in lab coordinates. Uniform SO(3) via
// a uniform sphere normal followed by a uniform angle around the normal.
function basis(rand,texture){
 if(texture==='aligned')return identity
 const z=texture==='plane'?1:2*rand()-1,r=Math.sqrt(1-z*z)
 const a=2*Math.PI*rand(),b=2*Math.PI*rand()
 const c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b)
 return [z*c*u-s*v,z*s*u+c*v,-r*u,-z*c*v-s*u,-z*s*v+c*u,r*v,r*c,r*s,z]
}
function partition(p,cells,dx,dy){
 const nano=p.mode==='nano'
 check(p.structureSeed,0,4294967295,'組織シード',true)
 if(!['aligned','plane','isotropic'].includes(p.texture))throw Error('結晶方位を選択してください。')
 if(p.exchange)check(p.coupling,0,2,'交換係数')
 if(nano){
  check(p.fraction,1,75,'目標結晶化率 (%)')
  check(p.diameter,2*Math.max(dx,dy),Math.min(p.lx,p.ly),'粒径 (nm)')
 }else check(p.grainCount,2,Math.min(512,cells.length),'粒数',true)
 const rng=random(p.structureSeed),spin=random(p.structureSeed^0x85ebca6b)
 const sites=[],ids=new Int32Array(cells.length),R=nano?p.diameter/2:0
 const dist=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
 const target=cells.length*p.fraction/100
 let filled=0
 // Random sequential adsorption of equal disks. Clip at the specimen
 // edge and stop at the closest attainable area or after a stalled search.
 for(let attempt=0;attempt<3000;attempt++){
  if(nano?filled>=target:sites.length===p.grainCount)break
  const site={x:p.lx*(rng()-.5),y:p.ly*(rng()-.5)}
  const r=Math.hypot(2*site.x/p.lx,2*site.y/p.ly)
  if(p.shape!=='box'&&(r>1||p.shape==='ring'&&r<.5))continue
  if(nano){
   if(sites.some(s=>dist(s,site)<4*R*R))continue
   const inside=[]
   cells.forEach((c,i)=>{if(dist(c,site)<=R*R)inside.push(i)})
   if(!inside.length)continue
   if(filled&&filled+inside.length/2>target)break
   for(const k of inside)ids[k]=sites.length+1
   filled+=inside.length
  }
  sites.push(site)
 }
 if(!nano){
  cells.forEach((c,k)=>{
   let d=Infinity
   sites.forEach((s,i)=>{const v=dist(c,s);if(v<d){ids[k]=i+1;d=v}})
  })
 }
 const frames=[identity,...sites.map(()=>basis(spin,p.texture))]
 const counts=new Int32Array(frames.length)
 cells.forEach((c,i)=>{
  c.grain=ids[i];counts[c.grain]++
  c.rotation=frames[c.grain]
  if(nano&&c.grain)c.group=1
 })
 const sizes=Array.from(counts.slice(1)).filter(Boolean).map(n=>2*Math.sqrt(n*dx*dy/Math.PI))
 if(!sizes.length||nano&&filled===cells.length)throw Error('組織を分解できません。格子や粒径を見直してください。')
 const diameter=sizes.reduce((a,b)=>a+b,0)/sizes.length
 return {sites,count:sizes.length,diameter,firstFraction:100*counts[1]/cells.length,fraction:100*(1-counts[0]/cells.length),
  smallest:Math.min(...sizes),largest:Math.max(...sizes),singletons:counts.slice(1).filter(n=>n===1).length}
}

export function structure(p,plane,initial,dx,dy){
 const stack=p.mode==='layers',nano=p.mode==='nano'
 const media=[p,...(stack||nano?p.others:[])]
 if(stack)check(media.length,2,4,'磁性層数',true)
 if(nano&&media.length!==2)throw Error('二相の材料を指定してください。')
 const layers=stack?media:[p],cells=[],m=[]
 let z=0
 layers.forEach((q,l)=>{
  if(l){
   check(q.gap,0,100,'スペーサー厚 (nm)')
   if(p.interlayer)check(q.J,-20,20,'層間交換 J (mJ/m²)')
   z+=q.gap
  }
  check(q.t,.5,Math.min(30,p.lx/2,p.ly/2),'膜厚 (nm)')
  if(Math.max(dx,dy,q.t)/Math.min(dx,dy,q.t)>40)throw Error('セルの縦横比が大きすぎます。寸法や分割数を見直してください。')
  for(const c of plane)cells.push({...c,layer:l,group:l,grain:0,z:z+q.t/2,t:q.t,rotation:identity})
  for(const v of initial)m.push(l&&q.invert?-v:v)
  z+=q.t
 })
 for(const c of cells)c.z-=z/2
 const stats=nano||p.mode==='grains'?partition(p,cells,dx,dy):null
 const volume=Array(media.length).fill(0)
 for(const c of cells)volume[c.group]+=c.t
 return {cells,media,stats,volume,depth:z,nz:layers.length,planeSize:plane.length,initial:Float64Array.from(m)}
}
