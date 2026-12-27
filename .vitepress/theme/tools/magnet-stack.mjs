import {plan} from './field-fft.mjs'

// Newell corner sum, target minus source. The denominator is the TARGET
// volume. The two z intervals may be disjoint and have unequal thickness.
export function prism(a,b,t,s,x,y,z,f,g){
 const v=[0,0,0,0,0,0],w=[1,-2,1]
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const X=(x+i)*a,Y=(y+j)*b
  for(const u of [-1,1])for(const h of [-1,1]){
   const Z=z+(u*t+h*s)/2,k=w[i+1]*w[j+1]*u*h
   v[0]+=k*f(X,Y,Z);v[1]+=k*f(Y,Z,X);v[2]+=k*f(Z,X,Y)
   if(x&&y)v[3]+=k*g(X,Y,Z)
   if(x&&z)v[4]+=k*g(X,Z,Y)
   if(y&&z)v[5]+=k*g(Y,Z,X)
  }
 }
 return v.map(n=>-n/(4*Math.PI*a*b*t))
}

// Separate 2D transforms on each sheet. In-plane inversion leaves xx,yy,zz,xy
// even (real spectra), but xz and yz are odd (imaginary spectra).
export function stackField(grid,kernel,fast){
 const {cells,nx,ny,nz,planeSize:N}=grid
 const w=2**Math.ceil(Math.log2(nx*2)),h=2**Math.ceil(Math.log2(ny*2)),size=w*h
 const row=plan(w,1),col=plan(h,w)
 const fft=([r,i],back)=>{
  for(let y=0;y<h;y++)row(r,i,y*w,back)
  for(let x=0;x<w;x++)col(r,i,x,back)
 }
 const make=()=>new Float64Array(size)
 const pairs=[]
 for(let a=0;a<nz;a++)for(let b=0;b<=a;b++){
  const A=cells[N*a],B=cells[N*b],D=Array.from({length:6},make)
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const t=kernel(A,B,x,y)
   for(const u of [1,-1])for(const v of [1,-1]){
    const at=(w+x*u)%w+w*((h+y*v)%h)
    for(let k=0;k<6;k++)D[k][at]=t[k]*(k===3?u*v:k===4?u:k===5?v:1)/(fast?size:1)
   }
  }
  if(fast)D.forEach((r,k)=>{
   const i=make()
   fft([r,i],false)
   if(k>=4)D[k]=i
  })
  pairs.push({a,b,D,ratio:A.t/B.t})
 }
 const out=new Float64Array(3*cells.length)
 const addr=cells.slice(0,N).map(c=>c.i+w*c.j)
 const vectors=()=>Array.from({length:nz},()=>Array.from({length:3},()=>[make(),make()]))
 const input=vectors(),output=vectors()
 function add(a,b,D,ratio,reverse){
  const [xx,yy,zz,xy,xz,yz]=D
  if(!fast){
   for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    const I=3*(N*a+i),J=3*(N*b+j)
    const dx=cells[i].i-cells[j].i,dy=cells[i].j-cells[j].j
    const k=(dx+w)%w+w*((dy+h)%h)
    const x=mColumn[J],y=mColumn[J+1],z=mColumn[J+2],s=reverse?-1:1
    out[I]+=ratio*(xx[k]*x+xy[k]*y+s*xz[k]*z)
    out[I+1]+=ratio*(xy[k]*x+yy[k]*y+s*yz[k]*z)
    out[I+2]+=ratio*(s*xz[k]*x+s*yz[k]*y+zz[k]*z)
   }
   return
  }
  for(let d=0;d<2;d++){
   const [X,Y,Z]=output[a].map(v=>v[d])
   const [x,y,z]=input[b].map(v=>v[d]),[u,v,q]=input[b].map(r=>r[1-d])
   const s=(reverse?-1:1)*(d?1:-1)
   for(let k=0;k<size;k++){
    X[k]+=ratio*(xx[k]*x[k]+xy[k]*y[k]+s*xz[k]*q[k])
    Y[k]+=ratio*(xy[k]*x[k]+yy[k]*y[k]+s*yz[k]*q[k])
    Z[k]+=ratio*(zz[k]*z[k]+s*(xz[k]*u[k]+yz[k]*v[k]))
   }
  }
 }
 let mColumn
 return M=>{
  mColumn=M
  out.fill(0)
  if(fast)for(let a=0;a<nz;a++)for(let d=0;d<3;d++){
   const pair=input[a][d]
   for(const r of [...pair,...output[a][d]])r.fill(0)
   for(let j=0;j<N;j++)pair[0][addr[j]]=M[3*(a*N+j)+d]
   fft(pair,false)
  }
  for(const {a,b,D,ratio} of pairs){
   add(a,b,D,1,false)
   if(a!==b)add(b,a,D,ratio,true)
  }
  if(fast)for(let a=0;a<nz;a++)for(let d=0;d<3;d++){
   const pair=output[a][d]
   fft(pair,true)
   for(let j=0;j<N;j++)out[3*(a*N+j)+d]=pair[0][addr[j]]
  }
  return out
 }
}
