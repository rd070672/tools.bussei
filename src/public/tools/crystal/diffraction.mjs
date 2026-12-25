import { symbols, cart, reciprocal, dot, norm, cross, unit, scale, sub, add } from './cell.mjs'
import coefficients from './lobato.json' with { type:'json' }

// Neutral-atom electron scattering factors, g in cycles/Å.
// Lobato & Van Dyck (2014), doi:10.1107/S205327331401643X.
// Data from https://github.com/abTEM/abTEM/blob/main/abtem/parametrizations/data/lobato.json
export function factor(s,g2){
  if(!coefficients[s])throw Error('散乱係数は H〜Lr の元素記号に対応します。POSCAR の元素行も確認してください。')
  const [a,b]=coefficients[s]
  let f=0
  for(let k=0;k<5;k++){
    const x=b[k]*g2
    f+=a[k]*(2+x)/(1+x)**2
  }
  return f
}
export const wavelength=kv=>12.26426/Math.sqrt(1000*kv*(1+kv/1021.9979))
const tau=2*Math.PI
const wrap=x=>x-Math.floor(x)
function bezout(a,b){
  if(!b)return [Math.abs(a),Math.sign(a),0]
  const [d,s,t]=bezout(b,a%b)
  return [d,t,s-Math.trunc(a/b)*t]
}

// Integer basis of hu+kv+lw=0. Reduce in the physical reciprocal metric.
// The dual vectors span one repeat of the projection along the zone axis.
export function zone(base,uvw){
  if(uvw.length!==3||!uvw.some(Boolean)||uvw.some(x=>!Number.isInteger(x)||Math.abs(x)>99))
    throw Error('晶帯軸は −99〜99 の整数3個で指定し、少なくとも一つを 0 以外にしてください。')
  const d0=bezout(bezout(uvw[0],uvw[1])[0],uvw[2])[0]
  const [u,v,w]=uvw.map(x=>x/d0)
  const [d,s,t]=bezout(u,v)
  let a=d?[v/d,-u/d,0]:[1,0,0], b=d?[s*w,t*w,-d]:[0,w,0]
  const beam=unit(cart(base,[u,v,w]))
  const right=unit(cross(Math.abs(beam[2])>.999?[0,1,0]:[0,0,1],beam))
  const up=cross(beam,right), inv=reciprocal(base)
  function plane(h){
    const g=cart(inv,h)
    return [dot(g,right),dot(g,up)]
  }
  for(let i=0;i<48;i++){
    const x=plane(a),y=plane(b)
    if(norm(y)<norm(x)*(1-1e-10)){[a,b]=[b,scale(a,-1)];continue}
    const m=Math.round(dot(x,y)/dot(x,x))
    if(!m)break
    b=sub(b,scale(a,m))
  }
  const g=plane(a),h=plane(b),det=g[0]*h[1]-g[1]*h[0]
  const p=[h[1]/det,-h[0]/det],q=[-g[1]/det,g[0]/det]
  return {a,b,g,h,p,q,uvw:[u,v,w],period:norm(cart(base,[u,v,w]))}
}

export function projection(parent,current,uvw){
  const z=zone(parent.base,uvw)
  const missing=new Set(current.vacancies)
  const columns=new Map(),species=new Map()
  for(const atom of parent.atoms){
    const {s,p}=atom
    if(!species.has(s)){
      factor(s,0)
      species.set(s,{s,atoms:[]})
    }
    const u=wrap(dot(z.a,p)),v=wrap(dot(z.b,p))
    const before=atom.occ??1
    const occupancy=missing.has(atom)?0:(current.occupancies?.get(atom)??before)
    const key=[u,v].map(x=>Math.round(x*1e6)%1e6).join(',')
    if(!columns.has(key))columns.set(key,{u,v,full:0,after:0,lost:[],deficit:0,total:0})
    const c=columns.get(key),weight=(symbols.indexOf(s)+1)**1.7
    c.full+=weight*before
    c.total++
    if(occupancy<before)c.lost.push(s)
    c.deficit+=before-occupancy
    c.after+=weight*occupancy
    species.get(s).atoms.push({u,v,before,occupancy})
  }
  const list=[...columns.values()]
  for(const c of list)c.loss=1-c.after/c.full
  list.sort((a,b)=>b.loss-a.loss)
  return {...z,columns:list,species:[...species.values()],n:parent.atoms.length}
}

export function reflections(z,cutoff){
  if(!(cutoff>0&&cutoff<=3))throw Error('逆空間の半径を確認してください。')
  const m=Math.floor(norm(z.p)*cutoff+1e-8),n=Math.floor(norm(z.q)*cutoff+1e-8)
  if(m>120||n>120||(2*m+1)*(2*n+1)*z.n>18000000)
    throw Error('計算量が大きいため、逆空間の半径かスーパーセルの倍率を小さくしてください。')
  const spots=[]
  // Friedel pairs are conjugate in the real, single-scattering model.
  for(let i=0;i<=m;i++)for(let j=i?-n:1;j<=n;j++){
    const [x,y]=add(scale(z.g,i),scale(z.h,j))
    const g2=x*x+y*y
    if(g2>cutoff**2+1e-9)continue
    let re=0,im=0,r=0,l=0
    for(const {s,atoms} of z.species){
      const f=factor(s,g2)
      for(const {u,v,before,occupancy} of atoms){
        const phase=-tau*(i*u+j*v),a=f*Math.cos(phase),b=f*Math.sin(phase)
        re+=before*a; im+=before*b
        r+=occupancy*a; l+=occupancy*b
      }
    }
    const clean=v=>Math.abs(v)<1e-10*z.n?0:v
    re=clean(re);im=clean(im);r=clean(r);l=clean(l)
    const full=re*re+im*im,after=r*r+l*l
    if(!full&&!after)continue
    const hkl=add(scale(z.a,i),scale(z.b,j))
    spots.push({i,j,hkl,x,y,g2,full,after,re,im,r,l})
  }
  return spots.sort((a,b)=>Math.max(b.full,b.after)-Math.max(a.full,a.after))
}

// Periodic Fourier synthesis on the projected oblique cell, then interpolate
// onto an undistorted square field of view in Å. No DC contrast for a weak phase object.
function inverse(re,im,N){
  for(const stride of [1,N]){
    for(let k=0;k<N;k++){
      const offset=stride===1?k*N:k
      for(let a=1,b=0;a<N;a++){
        let bit=N>>1
        while(b&bit){b^=bit;bit>>=1}
        b^=bit
        if(a>=b)continue
        const p=offset+a*stride,q=offset+b*stride
        const r=re[p],l=im[p]
        re[p]=re[q];im[p]=im[q];re[q]=r;im[q]=l
      }
      for(let step=1;step<N;step*=2){
        for(let j=0;j<step;j++){
          const c=Math.cos(Math.PI*j/step),s=Math.sin(Math.PI*j/step)
          for(let i=j;i<N;i+=2*step){
            const p=offset+i*stride,q=p+step*stride
            const r=re[q]*c-im[q]*s,l=re[q]*s+im[q]*c
            re[q]=re[p]-r; im[q]=im[p]-l; re[p]+=r; im[p]+=l
          }
        }
      }
    }
  }
}

export function phaseImage(z,spots,{kv,focus,cs,span,size}){
  const N=256,lambda=wavelength(kv)
  return [false,true].map(changed=>{
    const re=new Float64Array(N*N),im=new Float64Array(N*N)
    for(const {i,j,g2,r,l,re:a,im:b} of spots){
      const chi=Math.PI*lambda*g2*(.5*cs*1e7*lambda**2*g2-10*focus)
      const transfer=2*Math.sin(chi)
      const p=wrapIndex(i,j),q=wrapIndex(-i,-j)
      re[p]=re[q]=transfer*(changed?r:a)
      im[p]=transfer*(changed?l:b);im[q]=-im[p]
    }
    function wrapIndex(i,j){return (i&255)+N*(j&255)}
    inverse(re,im,N)
    const out=new Float32Array(size*size)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=((x+.5)/size-.5)*span,dy=(.5-(y+.5)/size)*span
      const u=N*wrap(.5+z.g[0]*dx+z.g[1]*dy),v=N*wrap(.5+z.h[0]*dx+z.h[1]*dy)
      const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
      out[x+y*size]=(1-b)*((1-a)*re[wrapIndex(i,j)]+a*re[wrapIndex(i+1,j)])
        +b*((1-a)*re[wrapIndex(i,j+1)]+a*re[wrapIndex(i+1,j+1)])
    }
    return out
  })
}

// Repeat the same vacancy pattern in the image, without counting replicas twice.
export function field(z,span,pad=0){
  const half=span/2+pad,range=g=>Math.ceil(half*(Math.abs(g[0])+Math.abs(g[1]))+.5)
  const m=range(z.g),n=range(z.h)
  if((2*m+1)*(2*n+1)*z.columns.length>1200000)throw Error('投影が過密です。低指数の方位または狭い視野を選んでください。')
  const points=[]
  for(const c of z.columns){
    for(let i=-m;i<=m;i++)for(let j=-n;j<=n;j++){
      const u=c.u-.5+i,v=c.v-.5+j
      const x=u*z.p[0]+v*z.q[0],y=u*z.p[1]+v*z.q[1]
      if(Math.abs(x)<=half&&Math.abs(y)<=half)points.push({x,y,c})
    }
  }
  return points
}

export function columnImage(points,{span,size,width}){
  const full=new Float32Array(size*size),after=new Float32Array(size*size)
  const sigma=width*size/span/Math.sqrt(8*Math.log(2)),r=4*sigma
  if(points.length*(2*r+1)**2>40000000)throw Error('原子列が密です。ぼけ幅を小さくするか、低指数の方位に変更してください。')
  for(const {x,y,c} of points){
    const u=(.5+x/span)*size-.5,v=(.5-y/span)*size-.5
    for(let j=Math.max(0,Math.ceil(v-r));j<=Math.min(size-1,v+r);j++){
      for(let i=Math.max(0,Math.ceil(u-r));i<=Math.min(size-1,u+r);i++){
        const f=Math.exp(-((i-u)**2+(j-v)**2)/(2*sigma*sigma))
        full[j*size+i]+=c.full*f
        after[j*size+i]+=c.after*f
      }
    }
  }
  return [full,after]
}

// Same FFT convention as phaseImage. Transform a square central crop and
// preserve both Friedel partners in a circular frequency band.
export function latticeFilter(data,size,span,low,high){
 const N=2**Math.floor(Math.log2(size)),M=N*N,start=Math.floor((size-N)/2)
 if(!(low>=0&&high>low&&Number.isFinite(high)))throw Error('周波数範囲を確認してください。')
 const re=new Float64Array(M),im=new Float64Array(M),spectrum=new Float64Array(M)
 for(let i=0;i<N;i++)re.set(data.slice((i+start)*size+start,(i+start)*size+start+N),i*N)
 inverse(re,im,N)
 const width=span*N/size
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const i=y*N+x,q=Math.hypot(Math.min(x,N-x),Math.min(y,N-y))/width
   spectrum[(y+N/2)%N*N+(x+N/2)%N]=Math.log1p(Math.hypot(re[i],im[i]))
   if(q<low||q>high)re[i]=im[i]=0
   else im[i]*=-1
 }
 inverse(re,im,N)
 return {N,width,spectrum,filtered:re.map(x=>x/M)}
}
