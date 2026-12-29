import {usesContour,columnPosition,widthAt} from './specimens.mjs'
import {contourMesh} from './contour.mjs'

function element(nodes,ids,i,j){
 const [[x,y],[u,v],[s,t]]=ids.map(k=>nodes[k])
 const det=(u-x)*(t-y)-(s-x)*(v-y)
 const dx=[v-t,t-y,y-v].map(q=>q/det),dy=[s-u,x-s,u-x].map(q=>q/det)
 return {ids,dx,dy,area:det/2,i,j,x:(x+u+s)/3,y:(y+v+t)/3}
}
// Coordinates in mm, numbered up each column to keep the stiffness band narrow.
export function mesh(p){
 if(usesContour(p))return contourMesh(p,element)
 const nx=2*p.n,ny=p.mode==='crack'?p.n/2:p.n
 const nodes=[],cells=[],step=ny+1
 for(let i=0;i<=nx;i++){
  const x=columnPosition(p,i)
  const scale=widthAt(p,x)
  for(let j=0;j<=ny;j++)nodes.push([p.length*x,p.height*(.5+(j/ny-.5)*scale)])
 }
 function triangle(a,b,c,i,j){
  cells.push(element(nodes,[a,b,c],i,j))
 }
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const a=i*step+j,b=a+step
  if((i+j)%2){
   triangle(a,b,a+1,i,j);triangle(b,b+1,a+1,i,j)
  }else{
   triangle(a,b,b+1,i,j);triangle(a,b+1,a+1,i,j)
  }
 }
 return {nodes,cells,nx,ny,step}
}

// Symmetric upper band, stored by row. Factor once for repeated heat steps.
// Prescribed values contribute to the right hand side before elimination.
export function system(size,width,fixed){
 const a=new Float64Array(size*width),offset=new Float64Array(size)
 function add(i,j,k){
  if(fixed.has(i))return
  if(fixed.has(j))offset[i]-=k*fixed.get(j)
  else if(j>=i)a[i*width+j-i]+=k
 }
 function factor(){
  for(let i=0;i<size;i++){
   const row=i*width,end=Math.min(width,size-i)
   if(fixed.has(i))a[row]=1
   if(!(a[row]>0))throw Error('剛性行列を分解できません。寸法と物性値を確認してください。')
   for(let d=1;d<end;d++){
    const ratio=a[row+d]/a[row]
    if(!ratio)continue
    for(let k=d,l=(i+d)*width;k<end;k++,l++)a[l]-=ratio*a[row+k]
   }
  }
  return rhs=>{
   const x=offset.map((v,i)=>v+rhs[i])
   for(const [i,value] of fixed)x[i]=value
   for(let i=0;i<size;i++){
    const row=i*width,end=Math.min(width,size-i)
    x[i]/=a[row]
    for(let d=1;d<end;d++)x[i+d]-=a[row+d]*x[i]
   }
   for(let i=size-1;i>=0;i--){
    const row=i*width,end=Math.min(width,size-i)
    let sum=0
    for(let d=1;d<end;d++)sum+=a[row+d]*x[i+d]
    x[i]-=sum/a[row]
    if(!Number.isFinite(x[i]))throw Error('数値解が発散しました。入力条件を確認してください。')
   }
   return x
  }
 }
 return {add,factor}
}
