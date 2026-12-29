import {materials,isBulk,conversion,limits,layerSpacing,contactGap,countFloor,ratio} from './presets.mjs'

import {pairParameters,referenceDistance} from './forces.mjs'

function cubicBasis(structure){
 const diamond=structure!=='rocksalt'
 const fcc=[[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]
 const shift=diamond?[.25,.25,.25]:[.5,0,0]
 const basis=fcc.concat(fcc.map(site=>site.map((x,k)=>(x+shift[k])%1)))
 if(structure==='silica'){
  // Each Si–Si bond starts on the first sublattice. Insert one bridging O.
  for(const site of fcc)for(const v of [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]])
   basis.push(site.map((x,k)=>(1+x+v[k]/8)%1))
  return [[...Array(3).fill(8/Math.sqrt(3)),basis]]
 }
 return [[...Array(3).fill(diamond?4/Math.sqrt(3):2),basis]]
}

// Search for a nearly isotropic periodic cell. A rotated FCC cell with
// a two-site basis gives finer control over N than cubic cells alone.
function grids(p){
 const planar=p.dim===2,simple=p.structure==='simple',bcc=p.structure==='bcc'
 const cells=materials[p.material].structure&&!bcc&&p.structure!=='close'?cubicBasis(p.structure):
  planar?simple?[[1,1,1,[[0,0,0]]]]:[[1,Math.sqrt(3),1,[[0,0,0],[.5,.5,0]]]]:
  simple?[[1,1,1,[[0,0,0]]]]:bcc?[[...Array(3).fill(2/Math.sqrt(3)),[[0,0,0],[.5,.5,.5]]]]:
  [[...Array(3).fill(Math.SQRT2),[[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]],
   [1,1,Math.SQRT2,[[0,0,0],[.5,.5,.5]]]]
 const d=p.spacing*referenceDistance(p)
 const span=(p.potential==='dpa'?3:2*Math.max(...pairParameters(p).map(a=>a.cut)))/d
 return cells.map(([a,b,c,basis])=>{
  const nx=Math.floor(span/a)+1,ny=Math.floor(span/b)+1,nz=planar?1:Math.floor(span/c)+1
  return {a,b,c,basis,nx,ny,nz}
 })
}
export function minimumCount(p){
 if(!isBulk(p.mode))return limits.count[1]
 return Math.max(countFloor(p),Math.min(...grids(p).map(({nx,ny,nz,basis})=>nx*ny*nz*basis.length)))
}
function periodicGrid(p,d){
 const planar=p.dim===2
 let best
 for(const {a,b,c,basis,nx,ny,nz} of grids(p)){
  const limit=2.2*p.count**(1/p.dim)
  for(let x=nx;x<=limit;x++)for(let y=ny;y<=limit;y++){
   const z=planar?1:Math.max(nz,Math.ceil(p.count/(x*y*basis.length)))
   const n=x*y*z*basis.length
   if(n<p.count)continue
   const sides=[x*a,y*b,z*c].slice(0,p.dim)
   const score=n+p.count*.08*(Math.max(...sides)/Math.min(...sides)-1)**2
   if(!best||best.score>score)best={x,y,z,a,b,c,basis,score}
  }
 }
 const min=minimumCount(p)
 if(p.count<min||!best)throw Error('周期境界に必要な最小原子数'+': '+min)
 const {x,y,z,a,b,c,basis}=best,sites=[]
 for(let i=0;i<x;i++)for(let j=0;j<y;j++)for(let k=0;k<z;k++)
  for(const [u,v,w] of basis){
   const offset=materials[p.material].structure ? .125 : .25
   sites.push([(i+u+offset)*a*d,(j+v+offset)*b*d,planar?0:(k+w+offset)*c*d])
  }
 return {sites,basisSize:basis.length,L:[x*a*d,y*b*d,z*c*d]}
}

// Centered, even number of close-packed layers. The y=0 plane lies
// between layers in both triangular and FCC specimens.
function crystal(dim,n,aspect=1,depth=1){
 const planar=dim===2,h=layerSpacing(dim)
 const side=(n*h/(aspect*depth))**(1/dim)
 const half=[side*aspect/2,side/2,planar?0:side*depth/2]
 const [nx,ny,nz]=half.map((v,i)=>Math.ceil(1.7*v/(i===1?h:1))+2)
 const sites=[]
 for(let y=-ny;y<ny;y++)for(let x=-nx;x<nx;x++)for(let z=planar?0:-nz;z<(planar?1:nz);z++){
  const offset=(y&1)?.75:.25
  sites.push([x+offset,(y+.5)*h,planar?0:z+offset])
 }
 return {sites,half}
}
function crop(sites,half,n){
 const rank=([x,y,z])=>Math.max(Math.abs(x)/half[0],Math.abs(y)/half[1],Math.abs(z)/(half[2]||1))
 // Break ties on a face from the center outwards.
 return sites.map(r=>({r,score:rank(r),radius:r[0]**2+r[1]**2+r[2]**2}))
  .sort((a,b)=>a.score-b.score||a.radius-b.radius).slice(0,n).map(a=>a.r)
}
const bounds=(points,k)=>{
 const axis=points.map(r=>r[k])
 return [Math.min(...axis),Math.max(...axis)]
}
function bicrystal(dim,count,angle){
 const {sites,half}=crystal(dim,count),a=angle*Math.PI/360,left=[],both=[]
 for(const sign of [-1,1])for(const [x,y,z] of sites){
  const u=x*Math.cos(a)-sign*y*Math.sin(a),v=sign*x*Math.sin(a)+y*Math.cos(a)
  if(sign<0?u>=0:u<0)continue
  if(sign<0&&u>-1)left.push([u,v,z])
  if(sign>0&&u<1&&left.some(([i,j,k])=>(u-i)**2+(v-j)**2+(z-k)**2<.89**2))continue
  both.push([u,v,z])
 }
 return crop(both,half,count)
}
function sphere(dim,n){
 const {sites}=crystal(dim,n)
 const sq=([x,y,z])=>x*x+y*y+z*z
 return sites.sort((a,b)=>sq(a)-sq(b)).slice(0,n)
}

// Spread incomplete layers across the slab edges so both the grip
// and the contact surface are populated even at odd atom counts.
function slab(dim,n,aspect){
 const {sites,half}=crystal(dim,n,aspect,1.6)
 const h=layerSpacing(dim)
 const layers=Math.max(2,Math.round(2*half[1]/h))
 const rows=Array.from({length:layers},()=>[])
 for(const r of sites){
  const i=Math.round(r[1]/h-.5)+Math.floor(layers/2)
  if(rows[i])rows[i].push(r)
 }
 return rows.flatMap((row,i)=>crop(row,[half[0],Infinity,half[2]],Math.floor(n/layers)+Number(i<n%layers)))
}

// Terminate lattice columns at a stepped cosine profile. Adding or
// removing whole sites keeps the bond lengths in the crystal unchanged.
function roughSlab(p,n,upper){
 const {dim,peakLayers:H,ridges}=p,h=layerSpacing(dim)
 const flat=Math.max(2,Math.round((n*h/3.2)**(1/dim)/h))
 if(H>=flat)throw Error('凹凸が試料の厚さを超えます。高低差を減らすか原子数を増やしてください。')
 // Fit complete backing planes plus a partial surface of exactly n sites.
 let best
 for(let depth=2;depth<=flat+2;depth++){
  const min=Math.ceil((n+H)/(depth+H)),max=Math.floor((n-H)/depth)
  if(max<min)continue
  const width=Math.min(max,Math.max(min,Math.round(n/(depth+H/2))))
  const score=Math.abs(width-n/flat)+Math.abs(n/width-depth-H/2)
  if(!best||score<best.score)best={width,depth,score}
 }
 const {width,depth}=best
 const nx=dim===2?width:Math.ceil(Math.sqrt(width*2/1.6)),nz=Math.ceil(width/nx)
 if(nx<2*ridges)throw Error('凹凸を表す原子列が不足しています。周期数を減らすか原子数を増やしてください。')
 const columns=[]
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const x=i-(nx-1)/2,z=j-(nz-1)/2
  // Start in a valley so an even ridge count does not split a crest
  // into two fragile half-crests at the free edges. A quarter-site
  // offset resolves ties at two lattice columns per period.
  const profile=-Math.cos(2*Math.PI*ridges*(i+.75)/nx)*(dim===2?1:Math.cos(2*Math.PI*z/nz))
  columns.push({x,z,profile,dist:x*x+z*z})
 }
 columns.sort((a,b)=>a.dist-b.dist)
 columns.length=width
 columns.sort((a,b)=>b.profile-a.profile)
 // Reserve a crest and a trough; rank the other levels by distance to
 // the continuous surface. Every column fills from the backing out.
 const candidates=[]
 for(const c of columns){
  c.height=c===columns[0]?depth+H:depth
  if(c===columns[0]||c===columns.at(-1))continue
  for(let k=0;k<H;k++)candidates.push({c,rank:k-H*c.profile/2})
 }
 candidates.sort((a,b)=>a.rank-b.rank)
 for(let i=0;i<n-depth*width-H;i++)candidates[i].c.height++
 const sites=[]
 for(let j=0;j<depth+H;j++){
  const offset=((depth+H-j)%2?1:-1)*(upper?-.25:.25)
  for(const c of columns)if(j<c.height)
   sites.push([c.x+offset,(upper?-j:j)*h,dim===2?0:c.z+offset])
 }
 return upper?sites.reverse():sites
}

// Each lattice column has x,z on a quarter-grid with half-site steps.
// Only the topmost lower atom and bottommost upper atom in a column
// can limit a downward translation. Check the whole approach, so a
// large negative offset cannot tunnel through the opposite body.
function offsetLimit(base,upper,flip,top,lo,gap,spacing){
 // The largest possible lateral span is below 4096 quarter-sites
 // for the supported atom counts, so z rows have distinct keys.
 const columns=(sites,sign,extreme)=>{
  const map=new Map()
  for(const [x,y,z] of sites){
   const key=4*sign*x+4096*4*sign*z
   map.set(key,extreme(y,map.get(key)??y))
  }
  return map
 }
 const lower=columns(base,1,Math.max),higher=columns(upper,flip,Math.min)
 return (shift,ratio=.85)=>{
  let min=-Infinity
  for(const [key,y] of higher)for(const dx of [-2,0,2])for(const dz of [-2,0,2]){
   const bottom=lower.get(key-4*shift+dx+4096*dz)
   if(bottom===undefined)continue
   const dy=Math.sqrt(ratio**2-(dx*dx+dz*dz)/16)
   min=Math.max(min,dy-(top-bottom+gap+y-lo))
  }
  return min*spacing
 }
}

export function structure(p,random){
 const {mode,dim,count,material}=p,m=materials[material],periodic=isBulk(mode)
 // Zero-virial spacing of the 2D triangular Sutton–Chen lattice in
 // units of the FCC reference distance (verified against forces()).
 const planarScale=mode==='friction'&&dim===2&&p.potential==='sc' ? .949580080314 : 1
 const spacing=p.spacing*planarScale*referenceDistance(p)
 const atoms=[],groups=[]
 let L,leftShift=0,minOffsetY=0,compressed=false,registered=true,vacancies=0,midplane,flightSteps=0
 const add=(r,g=0)=>{atoms.push(r);groups.push(g)}
 // 1 = fixed, 2 = driven, 3 = incident. Free specimens use spacing units
 // until the final bounding box is known.
 if(p.viewerCell){
  const {sites,L:box}=p.viewerCell
  if(mode!=='motion'||dim!==3||sites.length!==count||
     box.some(x=>x<=2*Math.max(...pairParameters(p).map(a=>a.cut))))throw Error('周期境界にはセルの各辺をカットオフの2倍より長くしてください。')
  L=[...box]
  for(const r of sites)add([...r])
 }else if(periodic){
  const grid=periodicGrid(p,spacing)
  L=grid.L
  vacancies=grid.sites.length-count
  if(m.massB&&!m.randomAlloy){
   const sub=[[],[]],unit=ratio(m)
   grid.sites.forEach((r,i)=>sub[Number(i%grid.basisSize>=grid.basisSize/unit)].push(r))
   for(const [t,sites] of sub.entries())for(let i=0;i<vacancies/unit*(t?unit-1:1);i++)sites.splice(Math.floor(random()*sites.length),1)
   grid.sites=sub.flat()
  }else for(let i=0;i<vacancies;i++)grid.sites.splice(Math.floor(random()*grid.sites.length),1)
  for(const r of grid.sites)add(r)
 }else if(mode==='boundary'){
  for(const r of bicrystal(dim,count,p.angle))add(r)
 }else if(mode==='nano'){
  const first=p.shape==='pair'?Math.ceil(count/2):count
  for(const r of sphere(dim,first))add(r)
  if(first<count){
   const other=sphere(dim,count-first),shift=bounds(atoms,0)[1]+p.gap-bounds(other,0)[0]
   for(const [x,y,z] of other)add([x+shift,y,z])
  }
 }else if(mode==='film'||mode==='friction'){
  const film=mode==='film',n=film?count:Math.ceil(count/2)
  const rough=!film&&p.surface==='rough'
  const base=rough?roughSlab(p,count-n,false):slab(dim,n,film?2.8:2)
  // Keep the two corrugations registered for odd atom counts as well.
  if(rough&&n>count-n){
   const edge=base.filter(r=>r[1]===0).reduce((a,b)=>a[0]>b[0]?a:b)
   base.unshift([edge[0]+1,0,edge[2]])
  }
  const [bottom,top]=bounds(base,1)
  // Finite deformable surface layers on two translating rigid supports.
  // Leave at least one free and one supported plane in each small slab.
  const h=layerSpacing(dim)
  const mobileDepth=span=>{
   const layers=1+Math.round(span/h)
   const core=layers-(rough?p.peakLayers:0)
   const backing=Math.max(1,Math.round(core/4))
   return (layers-backing-.5)*h
  }
  const fixed=top-mobileDepth(top-bottom)
  for(const r of base)add(r,(film?r[1]===bottom:r[1]<fixed)?1:0)
  if(!film){
   const upper=rough?roughSlab(p,count-n,true):slab(dim,count-n,2),[lo,hi]=bounds(upper,1)
   // Continue the AB stacking across the interface even when either
   // slab has an odd number of planes. Reflect about the slab center
   // to exchange A/B offsets without shifting the footprint.
   const offset=([x])=>x-Math.floor(x)
   const flip=!rough&&offset(base.at(-1))===offset(upper[0])?-1:1
   const gap=contactGap(p)
   // Whole lattice translations preserve AB stacking. In auto mode keep
   // at least one pair of opposing crest sites in nearest-neighbour registry.
   const [left,right]=bounds(upper,0),width=right-left+1
   const lowerTips=base.filter(r=>r[1]===top),upperTips=upper.filter(r=>r[1]===lo)
   const facesMeet=dx=>upperTips.some(([x,,z])=>lowerTips.some(([u,,w])=>
    Math.abs(flip*x-dx-u)===.5&&(dim===2||Math.abs(flip*z-w)===.5)))
   const limit=offsetLimit(base,upper,flip,top,lo,gap,spacing)
   if(p.startX==='auto'){
    leftShift=Math.min(3,Math.floor(width/4))
    while(leftShift>0&&!facesMeet(leftShift))leftShift--
   }else if(p.startX==='manual')leftShift=p.leftShift
   if(leftShift>=width-1)throw Error('初期のずれが大きすぎます。上下の試料が重なるように原子列数を減らしてください。')
   minOffsetY=limit(leftShift)
   if(rough&&p.startX==='auto'){
    // Prefer the first registry that keeps 90% spacing. Only use
    // additional compression if no such alignment fits within half a slab.
    let fits=p.offsetY>=limit(leftShift,.9)
    for(let dx=1;dx<=Math.floor(width/2);dx++){
     const allowed=limit(dx)
     if(!Number.isFinite(allowed))continue
     if(!fits&&p.offsetY>=limit(dx,.9)){
      leftShift=dx
      fits=true
     }
     if(!fits&&allowed<minOffsetY)leftShift=dx
     minOffsetY=Math.min(minOffsetY,allowed)
    }
   }
   compressed=p.offsetY<limit(leftShift,.9)-1e-9
   if(!Number.isFinite(minOffsetY))throw Error('上下の試料が重なりません。左へのずれを減らしてください。')
   if(p.offsetY<minOffsetY-1e-9)
    throw Error('原子が近すぎます。初期の y ずれの下限 (Å) '+Math.ceil(minOffsetY*100)/100)
   registered=facesMeet(leftShift)
   const driven=lo+mobileDepth(hi-lo)
   const start=top+gap+p.offsetY/spacing
   const supportMin=(.9-driven+lo+fixed-top-gap)*spacing-Math.min(0,p.velocityY*1e-5*p.dt*p.steps)
   if(p.offsetY<supportMin-1e-9)
    throw Error('支持層同士が接近しすぎます。下向きの速度かステップ数を減らしてください。')
   minOffsetY=Math.max(minOffsetY,supportMin,limits.offsetY[1])
   for(const [x,y,z] of upper)add([flip*x-leftShift,start+(y-lo),flip*z],y>driven?2:0)
  }else{
   const [x0,x1]=bounds(base,0),[z0,z1]=bounds(base,2)
   const nx=Math.max(1,Math.floor((x1-x0)/1.5)),nz=Math.max(1,Math.floor((z1-z0)/1.5))
   let remaining=p.incident
   for(let row=0;remaining>0;row++){
    const slots=Array.from({length:nx*nz},(_,i)=>i)
    while(slots.length&&remaining){
     const j=slots.splice(Math.floor(random()*slots.length),1)[0]
     const pos=(i,n,a,b)=>a+(i+.35+.3*random())*(b-a)/n
     add([pos(j%nx,nx,x0,x1),top+2.8+row*1.8+.5*random(),pos(Math.floor(j/nx),nz,z0,z1)],3)
     remaining--
    }
   }
   const distance=(bounds(atoms,1)[1]-top)*spacing
   flightSteps=Math.ceil(distance/(p.dt*Math.sqrt(2*p.impact*conversion/m.mass)))
  }
 }else{
  const crack=mode==='crack',axis=crack?1:0
  const {sites,half}=crystal(dim,count,crack?1.55:1.25,crack?.55:1)
  let slab=crop(sites,half,count)
  if(crack){
   // The candidate crystal is oversized. Locate the tip using the actual
   // cropped width, including the sites added to replace removed atoms.
   const width=dim===2?1:1.1
   let lastTip
   for(let pass=0;pass<4;pass++){
    const [xmin,xmax]=bounds(slab,0)
    const tip=xmin-.5+(xmax-xmin+1)*p.notch/100
    if(tip===lastTip)break
    lastTip=tip
    slab=crop(sites.filter(([x,y])=>x>=tip||Math.abs(y)>width),half,count)
   }
  }
  const [lo,hi]=bounds(slab,axis)
  for(const r of slab)add(r,r[axis]<lo+.99?1:r[axis]>hi-.99?2:0)
 }
 if(!periodic){
  L=[0,0,0]
  for(let k=0;k<dim;k++){
   let [lo,hi]=bounds(atoms,k)
   if(mode==='boundary'&&k===0){hi=Math.max(-lo,hi);lo=-hi}
   if(mode==='crack'&&k===1)midplane=(.5-lo)*spacing
   L[k]=(hi-lo+1)*spacing
   for(const r of atoms)r[k]=(r[k]-lo+.5)*spacing
  }
  if(dim===2)L[2]=spacing
 }
 const n=atoms.length,types=new Uint8Array(n),indices=Array.from(types,(_,i)=>i)
 if(material==='CuNi'&&p.arrangement==='layers'&&!p.viewerCell){
  indices.sort((a,b)=>atoms[a][0]-atoms[b][0])
  for(const i of indices.slice(n/2))types[i]=1
 }else if(m.frac||m.randomAlloy&&!p.viewerCell)for(let i=0;i<(m.randomAlloy?n/2:Math.round(n*p.frac/100));i++){
  const j=i+Math.floor(random()*(n-i))
  ;[indices[i],indices[j]]=[indices[j],indices[i]]
  types[indices[i]]=1
 }
 if(m.massB){
  if(p.viewerCell)types.set(p.viewerCell.types)
  else if(!m.randomAlloy)types.fill(1,n/ratio(m))
  if(types.filter(t=>t===0).length!==n/ratio(m)||types.some(t=>t>1))throw Error('元素の比率を確認してください。')
 }
 const masses=Float64Array.from(types,t=>t?(m.massB??m.mass*p.massRatio):m.mass)
 return {n,leftShift,minOffsetY,compressed,registered,flightSteps,vacancies,midplane,types,masses,groups:Uint8Array.from(groups),r:Float64Array.from(atoms.flat()),L,spacing,periodic}
}
