// Zero-padded linear convolution on a finite slab. The four tensor components
// are even under simultaneous (x,y) inversion and thus have real spectra.
export function plan(n,stride){
 const rev=new Int32Array(n),c=new Float64Array(n),s=c.slice()
 for(let k=0;k<n;k++){
  rev[k]=(rev[k>>1]>>1)|((k&1)*n/2)
  c[k]=Math.cos(2*Math.PI*k/n);s[k]=Math.sin(2*Math.PI*k/n)
 }
 return (a,b,start,inverse)=>{
  for(let k=0;k<n;k++)if(rev[k]>k){
   const i=start+k*stride,j=start+rev[k]*stride,x=a[i],y=b[i]
   a[i]=a[j];b[i]=b[j];a[j]=x;b[j]=y
  }
  for(let half=1;half<n;half*=2){
   const gap=half*stride
   for(let k=0;k<half;k++){
    const q=k*n/(2*half),u=c[q],v=inverse?s[q]:-s[q]
    for(let i=start+k*stride;i<start+n*stride;i+=2*gap){
     const j=i+gap,x=a[j]*u-b[j]*v,y=a[j]*v+b[j]*u
     a[j]=a[i]-x;b[j]=b[i]-y;a[i]+=x;b[i]+=y
    }
   }
  }
 }
}
export function demagFFT(nx,ny,cells,kernel){
 const w=2**Math.ceil(Math.log2(nx*2)),h=2**Math.ceil(Math.log2(ny*2)),n=w*h
 const row=plan(w,1),col=plan(h,w)
 // Forward transforms may omit zero-padded rows. Inverse transforms
 // still need every row, but only columns containing physical cells.
 const fft=(r,i,back,rows,cols)=>{
  for(let y=0;y<rows;y++)row(r,i,y*w,back)
  for(let x=0;x<cols;x++)col(r,i,x,back)
 }
 const make=()=>new Float64Array(n)
 const D=[make(),make(),make(),make()]
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const t=kernel(x,y)
  for(const u of [1,-1])for(const v of [1,-1]){
   const at=(w+x*u)%w+w*((h+y*v)%h)
   for(let k=0;k<4;k++)D[k][at]=t[k]*(k===3?u*v:1)/n
  }
 }
 D.forEach(r=>fft(r,make(),false,h,w))
 const addr=cells.map(p=>p.i+w*p.j)
 const values=Array.from({length:3},()=>[make(),make()])
 const out=new Float64Array(3*addr.length)
 return m=>{
  values.forEach(([r,i],k)=>{
   r.fill(0);i.fill(0)
   for(let a=0;a<addr.length;a++)r[addr[a]]=m[3*a+k]
   fft(r,i,false,ny,w)
  })
  for(const k of [0,1]){
   const x=values[0][k],y=values[1][k],z=values[2][k]
   for(let j=0;j<n;j++){
    const prev=x[j]
    x[j]=D[0][j]*prev+D[3][j]*y[j]
    y[j]=D[3][j]*prev+D[1][j]*y[j]
    z[j]*=D[2][j]
   }
  }
  values.forEach(([r,i],k)=>{
   fft(r,i,true,h,nx)
   for(let a=0;a<addr.length;a++)out[3*a+k]=r[addr[a]]
  })
  return out
 }
}
