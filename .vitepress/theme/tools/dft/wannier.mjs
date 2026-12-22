// Wannier90 write_tb, with R degeneracy weights, Angstrom and eV.
// Use plain R interpolation (use_ws_distance=false, or shifts already folded).
export function parseTB(text){
  const lines=text.trim().split(/\r?\n/),bad=()=>{throw Error('format')}
  let row=1
  function read(size){
    while(row<lines.length&&!lines[row].trim())row++
    if(row>=lines.length)bad()
    const a=lines[row++].trim().replace(/[dD]/g,'e').split(/\s+/).map(Number)
    if((size&&size!==a.length)||!a.every(Number.isFinite))bad()
    return a
  }
  const A=[read(3),read(3),read(3)],n=read(1)[0],nr=read(1)[0]
  const V=Math.abs(A[0].reduce((s,x,i)=>s+x*(A[1][(i+1)%3]*A[2][(i+2)%3]-A[1][(i+2)%3]*A[2][(i+1)%3]),0))
  if(!(V>1e-6)||![n,nr].every(i=>Number.isInteger(i)&&i>0)||n>40||nr>40000||n*n*nr>600000)bad()
  const weights=[],blocks=[]
  while(weights.length<nr)weights.push(...read())
  if(weights.length!==nr||weights.some(a=>a<1||!Number.isInteger(a)))bad()
  for(let part=0;part<2;part++)for(let r=0;r<nr;r++){
    const R=read(3)
    if(!R.every(Number.isInteger))bad()
    if(!part)blocks.push({R,x:A[0].map((_,d)=>R.reduce((s,t,i)=>s+t*A[i][d],0)),a:new Float64Array(8*n*n)})
    const b=blocks[r],seen=new Set()
    if(b.R.some((x,i)=>x!==R[i]))bad()
    for(let i=0;i<n*n;i++){
      const [m,l,...v]=read(part?8:4),id=(m-1)*n+l-1
      if(![m,l].every(t=>Number.isInteger(t)&&t>=1&&t<=n)||seen.has(id))bad()
      seen.add(id)
      b.a.set(v.map(t=>t/weights[r]),8*id+2*part)
    }
  }
  if(lines.slice(row).some(l=>l.trim()))bad()
  return {V,n,blocks}
}

// Apply the complex Jacobi transformations to H, its derivatives, the
// position connection and its curl in the same gauge. Row-major re,im pairs.
function diagonalize(mats,n){
  const H=mats[0]
  for(const a of mats)for(let p=0;p<n;p++)for(let q=p;q<n;q++){
    const i=2*(n*p+q),j=2*(n*q+p)
    if(Math.hypot(a[i]-a[j],a[i+1]+a[j+1])>2e-4)throw Error('hermitian')
    a[i]=a[j]=(a[i]+a[j])/2
    a[i+1]=(a[i+1]-a[j+1])/2;a[j+1]=-a[i+1]
  }
  for(let sweep=0;sweep<50;sweep++){
    let done=true
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
      const k=2*(p*n+q),v=Math.hypot(H[k],H[k+1])
      if(v<1e-11)continue
      done=false
      const re=H[k]/v,im=H[k+1]/v,d=(H[2*q*(n+1)]-H[2*p*(n+1)])/(2*v)
      const t=(d<0?-1:1)/(Math.abs(d)+Math.hypot(d,1)),c=1/Math.hypot(1,t),s=t*c
      for(const a of mats){
        // U = diag(exp(i phi),1) [[c,s],[-s,c]]
        for(let j=0;j<n;j++){
          const i=2*(n*j+p),l=2*(n*j+q)
          const x=a[i]*re-a[i+1]*im,y=a[i]*im+a[i+1]*re
          a[i]=c*x-s*a[l];a[i+1]=c*y-s*a[l+1]
          a[l]=s*x+c*a[l];a[l+1]=s*y+c*a[l+1]
        }
        for(let j=0;j<n;j++){
          const i=2*(n*p+j),l=2*(n*q+j)
          const x=a[i]*re+a[i+1]*im,y=-a[i]*im+a[i+1]*re
          a[i]=c*x-s*a[l];a[i+1]=c*y-s*a[l+1]
          a[l]=s*x+c*a[l];a[l+1]=s*y+c*a[l+1]
        }
      }
    }
    if(done)return
  }
  throw Error('diagonal')
}

export function berryAt({n,blocks},k,plane=0){
  const a=plane,b=(a+1)%3
  const mats=Array.from({length:6},()=>new Float64Array(2*n*n))
  const [H,X,Y,A,B,curl]=mats
  for(const {R,x,a:u} of blocks){
    const phi=2*Math.PI*(R[0]*k[0]+R[1]*k[1]+R[2]*k[2]),c=Math.cos(phi),s=Math.sin(phi)
    const dx=x[a],dy=x[b]
    for(let j=0;j<H.length;j+=2){
      const i=4*j,l=i+2+a*2,m=i+2+b*2
      const h=c*u[i]-s*u[i+1],g=s*u[i]+c*u[i+1]
      H[j]+=h;H[j+1]+=g;X[j]-=dx*g;X[j+1]+=dx*h;Y[j]-=dy*g;Y[j+1]+=dy*h
      const ar=c*u[l]-s*u[l+1],ai=s*u[l]+c*u[l+1],br=c*u[m]-s*u[m+1],bi=s*u[m]+c*u[m+1]
      A[j]+=ar;A[j+1]+=ai;B[j]+=br;B[j+1]+=bi
      curl[j]+=dy*ai-dx*bi;curl[j+1]+=dx*br-dy*ar
    }
  }
  diagonalize(mats,n)
  const values=Array.from({length:n},(_,j)=>[H[2*j*(n+1)],curl[2*j*(n+1)]])
  // curl A, mixed connection and interband terms. Pairs cancel for equal occupations.
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const d=values[i][0]-values[j][0],l=2*(i*n+j)
    if(Math.abs(d)<1e-8)continue
    const mixed=X[l]*B[l]+X[l+1]*B[l+1]-Y[l]*A[l]-Y[l+1]*A[l+1]
    const omega=2*(mixed-(X[l+1]*Y[l]-X[l]*Y[l+1])/d)/d
    values[i][1]+=omega;values[j][1]-=omega
  }
  return values
}

export const unit=2*Math.PI*3.87404586493e-5*1e8 // (e²/ℏ) Å⁻¹ in S/cm
export function integrateTB(model,mesh,plane,emit=()=>{}){
  const {V,n,blocks}=model
  if(!Number.isInteger(mesh)||mesh<2||mesh>64||mesh**3*(blocks.length+20*n)*n*n>2.5e9)throw Error('cost')
  const rows=[]
  for(let i=0;i<mesh;i++){
    for(let j=0;j<mesh;j++)for(let k=0;k<mesh;k++){
      const states=berryAt(model,[i/mesh,j/mesh,k/mesh],plane)
      for(const [e,o] of states)rows.push([e,-unit*o/(mesh**3*V)])
    }
    emit(i+1)
  }
  return rows
}
