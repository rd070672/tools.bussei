export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const norm=a=>Math.sqrt(dot(a,a))
export const sub=(a,b)=>a.map((v,i)=>v-b[i])
export const scale=(a,s)=>a.map(v=>v*s)
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const unit=a=>scale(a,1/norm(a))
export const det=([a,b,c])=>dot(a,cross(b,c))
export const cart=(basis,h)=>[0,1,2].map(j=>basis.reduce((s,b,i)=>s+b[j]*h[i],0))
export function rotate([x,y,z],az,el){
 const a=az*Math.PI/180,b=el*Math.PI/180
 const u=x*Math.cos(a)-y*Math.sin(a),v=x*Math.sin(a)+y*Math.cos(a)
 return [u,v*Math.sin(b)-z*Math.cos(b),v*Math.cos(b)+z*Math.sin(b)]
}
function unique(a){
 const out=[]
 for(const p of a)if(!out.some(q=>norm(sub(p,q))<1e-7))out.push(p)
 return out
}
function order(points,n){
 const u=unit(cross(n,Math.abs(n[0])>.8?[0,1,0]:[1,0,0])),v=cross(n,u)
 const mid=[0,1,2].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length)
 const angle=p=>Math.atan2(dot(sub(p,mid),v),dot(sub(p,mid),u))
 return points.sort((p,q)=>angle(p)-angle(q))
}
// Intersection of the bisector half spaces, with a finite axis-aligned starting box.
export function voronoi(vectors,box){
 let faces=[]
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const n=[0,0,0];n[axis]=sign
  const ps=[]
  for(const a of [-1,1])for(const b of [-1,1]){
   const p=box.slice()
   p[axis]*=sign;p[(axis+1)%3]*=a;p[(axis+2)%3]*=b
   ps.push(p)
  }
  faces.push(order(ps,n))
 }
 let radius=norm(box)
 for(const d of vectors.sort((a,b)=>dot(a,a)-dot(b,b))){
  const l=norm(d)
  if(l<1e-9)throw Error('重複する座標があります。')
  if(l>2*radius+1e-8)break
  const n=scale(d,1/l),h=l/2
  const next=[],cuts=[]
  let outside=false
  for(const face of faces){
   const out=[]
   for(let i=0;i<face.length;i++){
    const a=face[i],b=face[(i+1)%face.length],x=dot(a,n)-h,y=dot(b,n)-h
    if(x<=1e-9)out.push(a)
    else outside=true
    if(Math.abs(x)<1e-9)cuts.push(a)
    if(x*y<0&&Math.min(Math.abs(x),Math.abs(y))>=1e-9){
     const p=a.map((v,j)=>v+(b[j]-v)*x/(x-y))
     cuts.push(p);out.push(p)
    }
   }
   if(out.length>2)next.push(out)
  }
  if(!outside)continue
  const cap=unique(cuts)
  if(cap.length>=3)next.push(order(cap,n))
  faces=next
  radius=Math.max(...faces.flat().map(norm))
 }
 const vertices=unique(faces.flat())
 let volume=0,area=0
 for(const face of faces)for(let i=2;i<face.length;i++){
  const [a,b,c]=[face[0],face[i-1],face[i]]
  volume+=Math.abs(det([a,b,c]))/6
  area+=norm(cross(sub(b,a),sub(c,a)))/2
 }
 return {faces,vertices,area,volume}
}
