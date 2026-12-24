import {cart,sub,dot,norm,unit,cross,reciprocal} from '../../../../src/public/tools/crystal/cell.mjs'

// Nonzero entries of L / i in the real d basis yz, zx, xy, x²−y², z².
// Each triple denotes (row, column, value) and its antisymmetric counterpart.
export const angular=[
  [[3,0,1],[4,0,Math.sqrt(3)],[2,1,-1]],
  [[3,1,1],[4,1,-Math.sqrt(3)],[0,2,-1]],
  [[3,2,-2],[1,0,-1]]
]
export function frame(m){
  const x=unit(cross(Math.abs(m[2])<.99?[0,0,1]:[0,1,0],m))
  return [x,cross(m,x),m]
}

// Hermitian Jacobi sweeps. Only the upper triangle is supplied.
export function spectrum(re,im,n){
  for(let sweep=0;sweep<50;sweep++){
    let done=true
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
      const a=p*n+p,d=q*n+q,b=p*n+q
      const r=Math.hypot(re[b],im[b])
      if(r<1e-13)continue
      done=false
      const tau=(re[d]-re[a])/(2*r)
      const t=(tau<0?-1:1)/(Math.abs(tau)+Math.hypot(1,tau)),c=1/Math.hypot(1,t),s=c*t
      const u=re[b]/r,v=im[b]/r
      for(let k=0;k<n;k++){
        if(k===p||k===q)continue
        const i=k<p?k*n+p:p*n+k,j=k<q?k*n+q:q*n+k
        const x=re[i],y=k<p?im[i]:-im[i],z=re[j],w=k<q?im[j]:-im[j]
        const h=u*x-v*y,l=v*x+u*y
        re[i]=c*h-s*z;im[i]=(k<p?1:-1)*(c*l-s*w)
        re[j]=s*h+c*z;im[j]=(k<q?1:-1)*(s*l+c*w)
      }
      re[a]-=t*r;re[d]+=t*r;re[b]=im[b]=0
    }
    if(done)return Array.from({length:n},(_,i)=>re[i*n+i]).sort((a,b)=>a-b)
  }
  throw Error('対角化が収束しません。')
}

// Illustrative d occupancies, exchange splitting and SOC in eV, not fitted data.
export const shells={Cr:[5,2,.035],Mn:[5,3,.04],Fe:[6,2.4,.055],Co:[7,1.9,.07],Ni:[9,1,.08]}
export function shell(atom,yig){
  if(yig&&atom.s==='Fe')return [5,atom.site===1?-4:4,.05]
  return shells[atom.s]
}
function field({base,atoms},center){
  const range=reciprocal(base).map(v=>Math.ceil(4*norm(v)))
  const H=new Float64Array(25)
  for(const {p} of atoms){
    const delta=sub(p,center.p).map(x=>x-Math.round(x))
    for(let i=-range[0];i<=range[0];i++)for(let j=-range[1];j<=range[1];j++)for(let k=-range[2];k<=range[2];k++){
      const v=cart(base,[i+delta[0],j+delta[1],k+delta[2]]),r=norm(v)
      if(r<1e-9||r>=4)continue
      if(r<.65)throw Error('原子間距離が短すぎます。')
      const [x,y,z]=unit(v),d=[2*y*z,2*z*x,2*x*y,x*x-y*y,(3*z*z-1)/Math.sqrt(3)]
      const weight=.3*(2.4/r)**5*(1+Math.cos(Math.PI*r/4))
      for(let a=0;a<5;a++)for(let b=a;b<5;b++)H[5*a+b]+=weight*d[a]*d[b]
    }
  }
  return H
}
export function ionLevels(H,exchange,xi,m){
  const re=new Float64Array(100),im=new Float64Array(100)
  const [u,v,w]=frame(m)
  for(let i=0;i<5;i++)for(let j=i;j<5;j++){
    re[10*i+j]=H[5*i+j]-(i===j?exchange/2:0)
    re[55+10*i+j]=H[5*i+j]+(i===j?exchange/2:0)
  }
  angular.forEach((pairs,k)=>{
    for(const [a,b,t] of pairs)for(const [i,j,x] of [[a,b,t],[b,a,-t]]){
      const f=xi*x/2
      if(i<j){im[10*i+j]+=w[k]*f;im[55+10*i+j]-=w[k]*f}
      re[10*i+j+5]+=v[k]*f
      im[10*i+j+5]+=u[k]*f
    }
  })
  return spectrum(re,im,10)
}
export function localScan(raw,path,yig=false,soc=1){
  const ions=raw.atoms.filter(a=>shell(a,yig)).map(a=>[field(raw,a),...shell(a,yig)])
  if(!ions.length)throw Error('局所模型には Cr、Mn、Fe、Co、Ni のいずれかが必要です。')
  return path.map(({m})=>ions.reduce((sum,[H,n,exchange,xi])=>
    sum+ionLevels(H,exchange,xi*soc,m).slice(0,n).reduce((a,b)=>a+b,0),0))
}
