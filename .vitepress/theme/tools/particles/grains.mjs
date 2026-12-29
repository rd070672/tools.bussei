import {grid,shuffle,histogram} from './grid.mjs'
export function grains(p,rng,s){
 const {N,near,next}=grid(p),{n,h,model:m}=p,a=new Int32Array(N),seeds=shuffle(Array.from({length:N},(_,i)=>i),rng)
 const rx=m==='recryst',sinter=m==='sinter',periodic=p.bc==='periodic'
 const delta=(v,length)=>periodic?Math.min(Math.abs(v),length-Math.abs(v)):Math.abs(v)
 const center=seeds.indexOf(Math.floor(h/2)*n+Math.floor(n/2))
 ;[seeds[0],seeds[center]]=[seeds[center],seeds[0]]
 const angle=Int32Array.from({length:p.grains+p.nuclei+1},()=>Math.floor(rng()*p.orient))
 if(s)a.set(s.a)
 else{
  if(p.imported)a.set(p.imported)
  else if(p.init==='random')for(let i=0;i<N;i++)a[i]=1+Math.floor(rng()*p.grains)
  else for(let i=0;i<N;i++){
   const x=i%n,y=Math.floor(i/n)
   let min=Infinity
   for(let k=0;k<p.grains;k++){
    const j=seeds[k],u=delta(j%n-x,n),v=delta(Math.floor(j/n)-y,h)
    const d=u*u*(p.init==='elongated'?.12:1)+v*v
    if(d<min){min=d;a[i]=k+1}
   }
  }
  let inactive=a.reduce((sum,v)=>sum+(v<=0),0)
  function disk(index,r,label){
   const x=index%n,y=Math.floor(index/n),limit=Math.floor(r)
   for(let dy=-limit;dy<=limit;dy++)for(let dx=-limit;dx<=limit;dx++){
    if(dx*dx+dy*dy>r*r)continue
    const u=x+dx,v=y+dy
    if(!periodic&&(u<0||u>=n||v<0||v>=h))continue
    const i=((u%n+n)%n)+n*((v%h+h)%h)
    if(a[i]<0)continue
    inactive+=Number(label<=0)-Number(a[i]<=0)
    a[i]=label
   }
  }
  if(m==='pin'||sinter){
   const goal=N*(sinter?p.pore:p.volume)/100,r=sinter?2:p.radius
   for(let k=1;k<N&&inactive<goal;k++)disk(seeds[k],r,sinter?0:-1)
  }
  // Start grain 1 at 1.6 times the mean radius: below the mean it can shrink away despite its mobility.
  if(m==='abnormal'&&!p.imported&&p.init!=='random')disk(seeds[0],1.6*Math.sqrt(N/p.grains/Math.PI),1)
  if(rx)for(let k=0;k<p.nuclei;k++)disk(seeds[k],1.5,p.grains+1+k)
 }
 const e=(u,v)=>u===v?0:u<=0||v<=0?1.35:m==='anisotropy'?1-p.anis*Math.cos(2*Math.PI*(angle[u]-angle[v])/p.orient):1
 const stored=u=>rx&&u>0&&u<=p.grains?p.stored:0
 const adj=new Int32Array(N*8)
 for(let i=0;i<N;i++)for(let j=0;j<4;j++){
  adj[i*8+j]=near[i*4+j];adj[i*8+4+j]=next[i*4+j]
 }
 function diff(i,b,skip){
  let d=stored(b)-stored(a[i])
  for(let t=0;t<8;t++){
   const j=adj[8*i+t];if(j<0||j===skip)continue
   d+=(t<4?1:Math.SQRT1_2)*(e(b,a[j])-e(a[i],a[j]))
  }
  return d
 }
 function step(T){
  let count=0
  for(let t=0;t<N;t++){
   const i=Math.floor(rng()*N),j=adj[i*8+Math.floor(rng()*8)]
   if(j<0||a[i]===a[j]||a[i]<0||a[j]<0)continue
   if(m==='abnormal'&&a[i]!==1&&a[j]!==1&&rng()*p.gain>1)continue
   const exchange=sinter&&(!a[i]||!a[j])
   const d=exchange?diff(i,a[j],j)+diff(j,a[i],i):diff(i,a[j],-1)
   if(d<=0||rng()<Math.exp(-d/T)){
    const old=a[i];a[i]=a[j];if(exchange)a[j]=old
    count++
   }
  }
  return count/N
 }
 function sizes(){
  const seen=new Uint8Array(N),queue=new Int32Array(N),areas=[]
  for(let i=0;i<N;i++)if(!seen[i]&&a[i]>0){
   queue[0]=i;seen[i]=1
   let size=1
   for(let k=0;k<size;k++)for(let t=0;t<4;t++){
    const j=near[4*queue[k]+t]
    if(j>=0&&!seen[j]&&a[j]===a[i]){queue[size++]=j;seen[j]=1}
   }
   areas.push(2*Math.sqrt(size/Math.PI))
  }
  return areas
 }
 function observe(){
  let energy=0,length=0,volume=0,recryst=0
  for(let i=0;i<N;i++){
   volume+=a[i]<=0;recryst+=a[i]>p.grains;energy+=stored(a[i])
   for(let t=0;t<8;t++){
    const j=adj[8*i+t];if(j<=i)continue
    energy+=e(a[i],a[j])*(t<4?1:Math.SQRT1_2)
    if(t<4&&a[i]!==a[j]&&a[i]>0&&a[j]>0)length++
   }
  }
  const d=sizes()
  return {diameter:d.reduce((s,v)=>s+v,0)/(d.length||1),grains:d.length,length,energy:energy/N,
   ...(m==='pin'||sinter?{inert:volume/N}:{}),...(rx?{recryst:recryst/N}:{})}
 }
 return {step,observe,snapshot:()=>({data:a.slice()}),save:()=>({a}),extra:()=>({histogram:histogram(sizes())})}
}
