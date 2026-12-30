// Even tetragonal anisotropy through sixth order in direction cosines.
// For cubic cells the independent invariants reduce to I4 and I6.
export function unit(v){
 const len=Math.hypot(...v)
 if(!(len>0))throw Error('numeric')
 return v.map(x=>x/len)
}
export function orientation(p){
 const a=p.angle*Math.PI/180,b=p.tilt*Math.PI/180
 const C=Math.cos(a),S=Math.sin(a),c=Math.cos(b),s=Math.sin(b)
 // The crystal [001] tilts toward film X. Angle turns [100] about [001].
 return [[c*C,S,-s*C],[-c*S,C,s*S],[s,0,c]]
}
export function toCrystal(R,x,y,z){
 return R.map(v=>v[0]*x+v[1]*y+v[2]*z)
}
export function evaluate(k,x,y,z){
 const u=z*z,v=x*x*y*y
 return u*(k[0]+u*(k[1]+k[4]*u))+v*(k[2]+k[3]*u)
}
export function field(k,R,labX,labY,labZ,ms){
 const [x,y,z]=toCrystal(R,labX,labY,labZ)
 const u=z*z,v=x*x*y*y,q=-2*(k[2]+k[3]*u)/ms
 const gx=q*x*y*y,gy=q*y*x*x,gz=-2*z*(k[0]+2*k[1]*u+k[3]*v+3*k[4]*u*u)/ms
 const at=i=>gx*R[0][i]+gy*R[1][i]+gz*R[2][i]
 return [evaluate(k,x,y,z),at(0),at(1),at(2)]
}
export function fit(samples,cubic){
 const n=cubic?2:5
 const M=Array.from({length:n},()=>new Float64Array(n+1))
 for(const {m:[x,y,z],value} of samples){
   const u=z*z,v=x*x*y*y
   const row=cubic?[u*(1-u)+v,u*v]:[u,u*u,v,u*v,u*u*u]
   for(let i=0;i<n;i++){
     for(let j=0;j<n;j++)M[i][j]+=row[i]*row[j]
     M[i][n]+=row[i]*value
   }
 }
 for(let i=0;i<n;i++){
   const pivot=M[i][i]
   if(!(pivot>1e-13))throw Error('numeric')
   for(let j=i;j<=n;j++)M[i][j]/=pivot
   for(let h=0;h<n;h++)if(h!==i){
     const r=M[h][i]
     for(let j=i;j<=n;j++)M[h][j]-=r*M[i][j]
   }
 }
 const k=M.map(row=>row[n])
 return cubic?[k[0],-k[0],k[0],k[1],0]:k
}
export const fitAxes=[[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,1,1],[1,0,1],[1,0,2],[2,0,1],[1,1,2],[2,2,1],[2,1,0]]
export const checkAxes=[[2,3,1],[3,1,4],[1,3,2],[3,1,1]]
export function surface(bank,p,energy,report=()=>{}){
 const reference=energy([1,0,0]),scale=160217.6634/bank.volume
 const direct=(v,step=-1)=>{
   const m=unit(v),value=scale*(energy(m)-reference)
   if(!Number.isFinite(value))throw Error('numeric')
   return {m,value,step}
 }
 const train=fitAxes.map((v,i)=>{report({stage:'soc',it:i+1});return direct(v)})
 const check=checkAxes.map(v=>direct(v))
 const k=fit(train,!p.strain)
 return {train,check,k,direct,reference}
}
