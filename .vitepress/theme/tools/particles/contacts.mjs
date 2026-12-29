// Equal spheres, reduced mass unit m, force unit E*d²/[3(1-nu²)].
// Per-contact tangential displacement is transported into the new tangent
// plane, then returned to the Coulomb cone whenever sliding occurs.
export function contact(p,history,id,spin,torque,i,j,v,x,y,z,d,evolve,out){
 const depth=1-d
 if(depth<=0)return 0
 x/=d;y/=d;z/=d
 const r=d/2,root=Math.sqrt(depth)
 const wx=spin[i]+spin[j],wy=spin[i+1]+spin[j+1],wz=spin[i+2]+spin[j+2]
 let a=v[i]-v[j]-r*(z*wy-y*wz)
 let b=v[i+1]-v[j+1]-r*(x*wz-z*wx)
 let c=v[i+2]-v[j+2]-r*(y*wx-x*wy)
 const vn=a*x+b*y+c*z,drag=p.damping*Math.sqrt(root)
 const fn=Math.max(0,root*depth-drag*vn)
 a-=vn*x;b-=vn*y;c-=vn*z
 const k=3*(1-p.poisson)/(2-p.poisson)*root
 const prev=history.get(id)??[0,0,0]
 const dot=prev[0]*x+prev[1]*y+prev[2]*z
 let ax=prev[0]-dot*x,ay=prev[1]-dot*y,az=prev[2]-dot*z
 const len=Math.hypot(ax,ay,az),scale=len>1e-14?Math.hypot(...prev)/len:0
 const h=evolve?p.dt:0
 ax=scale*ax+h*a;ay=scale*ay+h*b;az=scale*az+h*c
 let tx=-k*ax-drag*a,ty=-k*ay-drag*b,tz=-k*az-drag*c
 const ft=Math.hypot(tx,ty,tz),limit=p.friction*fn
 if(ft>limit){
  const q=limit/ft
  tx*=q;ty*=q;tz*=q
  ax=-(tx+drag*a)/k;ay=-(ty+drag*b)/k;az=-(tz+drag*c)/k
 }
 if(evolve)history.set(id,[ax,ay,az])
 out[0]=x*fn+tx;out[1]=y*fn+ty;out[2]=z*fn+tz
 const mx=-r*(y*tz-z*ty),my=-r*(z*tx-x*tz),mz=-r*(x*ty-y*tx)
 torque[i]+=mx;torque[i+1]+=my;torque[i+2]+=mz
 torque[j]+=mx;torque[j+1]+=my;torque[j+2]+=mz
 return fn
}
