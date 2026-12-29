import poly2tri from 'poly2tri'

const cross=([x,y],[a,b],[u,v])=>(a-x)*(v-y)-(b-y)*(u-x)
const edges=ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]])
function inside([x,y],segments){
 let hit=false
 for(const [[a,b],[u,v]] of segments)if((b>y)!==(v>y)&&x<a+(u-a)*(y-b)/(v-b))hit=!hit
 return hit
}
function distance([x,y], [a,b],[u,v]){
 const dx=u-a,dy=v-b
 const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
 return Math.hypot(x-a-t*dx,y-b-t*dy)
}
const invalid='外形と穴の交差・接触・重複を避け、穴を外形の内側に置いてください。'
const format='各行に x,y の頂点列、または円孔 C x y r を選択中の単位で入力してください。'
function parse(p){
 const {length:L,height:H,n}=p
 const lines=p.shape==='circle'?['0,0 '+L+',0 '+L+','+H+' 0,'+H,'C '+p.cx+' '+p.cy+' '+p.radius]:
  (p.contours||'').trim().split(/\r?\n/).filter(s=>s.trim())
 if(!lines.length||lines.length>17||lines.join('').length>4096)throw Error(format)
 const h=Math.min(L/(2*n),H/n)
 const rings=lines.map((line,index)=>{
  const items=line.trim().split(/\s+/)
  if(/^c$/i.test(items[0])){
   const [x,y,r]=items.slice(1).map(Number)
   if(!index||items.length!==4||![x,y,r].every(Number.isFinite)||r<=0)throw Error(format)
   const count=4*Math.max(4,Math.min(32,Math.ceil(Math.PI*r/h)))
   return {circle:[x,y,r],points:Array.from({length:count},(_,j)=>{
    const t=2*Math.PI*j/count
    return [x+r*Math.cos(t),y+r*Math.sin(t)]
   })}
  }
  const points=items.map(pair=>{
   const xy=pair.split(',')
   if(xy.length!==2||xy.some(v=>!v||!Number.isFinite(Number(v))))throw Error(format)
   return xy.map(Number)
  })
  if(points[0].every((v,k)=>v===points.at(-1)[k]))points.pop()
  if(points.length<3||points.length>128)throw Error(format)
  return {points}
 })
 const xs=rings[0].points.map(pt=>pt[0])
 if(Math.min(...xs)!==0||Math.max(...xs)!==L)throw Error('外形の x 座標は最小値を 0、最大値を試験片の長さにしてください。')
 const eps=1e-8*L
 for(const ring of rings){
  ring.edges=edges(ring.points)
  const e=ring.edges
  for(let i=0;i<e.length;i++){
   const [a,b]=e[i],c=e[(i+1)%e.length][1]
   if(a[0]<0||a[0]>L||a[1]<0||a[1]>H)throw Error('形状を長さ・高さの範囲内に収めてください。')
   if(Math.hypot(a[0]-b[0],a[1]-b[1])<eps||distance(a,b,c)<eps||distance(c,a,b)<eps)throw Error(invalid)
   for(let j=i+2;j<e.length;j++){
    if(!i&&j===e.length-1)continue
    const [u,v]=e[j]
    if(cross(a,b,u)*cross(a,b,v)<0&&cross(u,v,a)*cross(u,v,b)<0||
       Math.min(distance(a,u,v),distance(b,u,v),distance(u,a,b),distance(v,a,b))<eps)throw Error(invalid)
   }
  }
 }
 for(let i=1;i<rings.length;i++){
  const hole=rings[i]
  if(!inside(hole.points[0],rings[0].edges))throw Error(invalid)
  for(const other of rings.slice(0,i)){
   if(other!==rings[0]&&(inside(hole.points[0],other.edges)||inside(other.points[0],hole.edges)))throw Error(invalid)
   if(hole.circle&&other.circle){
    const [x,y,r]=hole.circle,[a,b,s]=other.circle
    if(Math.hypot(x-a,y-b)<=r+s+eps)throw Error(invalid)
   }else if(hole.circle||other.circle){
    const [x,y,r]=hole.circle||other.circle
    const poly=hole.circle?other:hole
    if(poly.edges.some(([a,b])=>distance([x,y],a,b)<=r+eps))throw Error(invalid)
   }else for(const [a,b] of hole.edges)for(const [u,v] of other.edges){
    if(cross(a,b,u)*cross(a,b,v)<0&&cross(u,v,a)*cross(u,v,b)<0||
       Math.min(distance(a,u,v),distance(b,u,v),distance(u,a,b),distance(v,a,b))<eps)throw Error(invalid)
   }
  }
 }
 return rings
}

// Either diagonal of a rectangle satisfies the Delaunay condition. Using
// just one orientation creates artificial shear bands in J2 plasticity.
// Flip only paired grid triangles, never a constrained boundary edge.
function alternateDiagonals(nodes,faces,hx,hy){
 const grid=nodes.map(([x,y])=>{
  const i=Math.round(x/hx),j=Math.round(y/hy)
  return Math.abs(i-x/hx)<1e-9&&Math.abs(j-y/hy)<1e-9?[i,j]:null
 })
 const pairs=new Map()
 faces.forEach((ids,k)=>{
  const a=ids.map(i=>grid[i])
  if(a.includes(null))return
  const xs=a.map(v=>v[0]),ys=a.map(v=>v[1]),x=Math.min(...xs),y=Math.min(...ys)
  if(Math.max(...xs)!==x+1||Math.max(...ys)!==y+1)return
  const key=x+','+y
  if(!pairs.has(key)){pairs.set(key,k);return}
  const j=pairs.get(key),square=[]
  for(const id of [...faces[j],...ids]){
   const [u,v]=grid[id]
   square[2*(u-x)+v-y]=id
  }
  const [bl,tl,br,tr]=square
  if((x+y)%2){faces[j]=[bl,br,tl];faces[k]=[br,tr,tl]}
  else{faces[j]=[bl,br,tr];faces[k]=[bl,tr,tl]}
 })
}

export function contourMesh(p,element){
 const {length:L,height:H,n}=p,hx=L/(2*n),hy=H/n
 const rings=parse(p)
 const contours=rings.map(ring=>ring.edges.flatMap(([[x,y],[u,v]])=>{
  const count=ring.circle?1:Math.ceil(Math.hypot((u-x)/hx,(v-y)/hy))
  return Array.from({length:count},(_,i)=>new poly2tri.Point(x+(u-x)*i/count,y+(v-y)*i/count))
 }))
 const points=contours.flat()
 if(points.length>1024)throw Error('輪郭の頂点数または分割数を減らしてください。')
 const steiner=[]
 for(let i=1;i<2*n;i++)for(let j=1;j<n;j++){
  const pt=[i*hx,j*hy]
  if(!inside(pt,rings[0].edges)||rings.some((ring,k)=>k&&inside(pt,ring.edges)))continue
  if(rings.some(ring=>ring.edges.some(([a,b])=>distance(pt,a,b)<.4*Math.min(hx,hy))))continue
  steiner.push(new poly2tri.Point(...pt))
 }
 points.push(...steiner)
 points.sort((a,b)=>a.x-b.x||a.y-b.y)
 const nodes=points.map(({x,y})=>[x,y]),idx=new Map(points.map((pt,i)=>[pt,i]))
 const left=[],right=[]
 nodes.forEach(([x],i)=>{if(x===0)left.push(i);if(x===L)right.push(i)})
 let triangles
 try{
  const ctx=new poly2tri.SweepContext(contours[0],{cloneArrays:true})
  ctx.addHoles(contours.slice(1)).addPoints(steiner).triangulate()
  triangles=ctx.getTriangles()
 }catch{throw Error('三角形分割に失敗しました。輪郭や分割数を変更してください。')}
 let band=0
 const faces=triangles.map(t=>t.getPoints().map(pt=>idx.get(pt)))
 alternateDiagonals(nodes,faces,hx,hy)
 const cells=faces.map(ids=>{
  if(cross(...ids.map(i=>nodes[i]))<0)ids.reverse()
  band=Math.max(band,2*(Math.max(...ids)-Math.min(...ids)+1))
  return element(nodes,ids)
 })
 const area=ring=>Math.abs(ring.edges.reduce((s,[[x,y],[u,v]])=>s+x*v-u*y,0))/2
 const expected=area(rings[0])-rings.slice(1).reduce((s,r)=>s+area(r),0)
 if(!cells.length||cells.some(c=>!(c.area>1e-13*L*H))||
    Math.abs(cells.reduce((s,c)=>s+c.area,0)-expected)>1e-8*L*H)throw Error(invalid)
 return {nodes,cells,left,right,band,irregular:true,nx:2*n,ny:n}
}
