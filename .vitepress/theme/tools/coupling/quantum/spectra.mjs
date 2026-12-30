// Trilinear interpolation on the periodic primitive-cell FFT grid.
// Display a conventional (001) plane spanning two lattice spacings.
export function section(b,p,z,n=128){
 const [nx,ny,nz]=b.grid,N=nx*ny*nz
 const spin=new Float64Array(n*n),total=spin.slice(),up=spin.slice(),down=spin.slice()
 for(let i=0;i<n*n;i++){
   const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1
   const h=b.basis.map(([u,v,w],k)=>{
     const a=u*x+v*y+w*z*(1+.01*p.strain)
     return (a-Math.floor(a))*b.grid[k]
   })
   const [a,c,d]=h.map(Math.floor),r=h[0]-a,s=h[1]-c,t=h[2]-d
   for(let m=0;m<8;m++){
     const l=(((a+(m&1))%nx)*ny+(c+((m>>1)&1))%ny)*nz+(d+(m>>2))%nz
     const w=(m&1?r:1-r)*(m&2?s:1-s)*(m&4?t:1-t)
     up[i]+=w*b.density[l]
     down[i]+=w*b.density[l+N]
   }
   spin[i]=up[i]-down[i];total[i]=up[i]+down[i]
 }
 return {spin,total,up,down}
}
export function dos(b,width){
 const x=Array.from({length:361},(_,i)=>-12+i*.05)
 const series=[x.map(()=>0),x.map(()=>0)]
 for(const [e,s,w] of b.levels)for(let i=0;i<x.length;i++){
   const v=(x[i]-e+b.step.mu)/width
   if(Math.abs(v)<8)series[s][i]+=(s?-1:1)*w*Math.exp(-v*v/2)/(width*Math.sqrt(2*Math.PI))
 }
 return {x,up:series[0],down:series[1]}
}
