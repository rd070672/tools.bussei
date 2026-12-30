import {geometry,elements,assemble,fields,mises,prod} from './plate.mjs'
import {tensor,unit,cell} from './cells.mjs'
import {predict} from './bulk.mjs'

// Midpoint energy slopes form the stress curve. Subtract the reference
// pressure and symmetrize the two deviatoric branches by cubic symmetry.
export function branch(bank,m,h){
 const factor=unit/bank.h0.volume,base=bank.h0.energy
 const E=[0]
 for(let i=1;bank[m+i]&&bank[m+(-i)];i++)E.push(((bank[m+i].energy+bank[m+(-i)].energy)*.5-base)*factor)
 const knots=[0],s=[0],w=[0],k=[]
 for(let i=1;i<E.length;i++){
   const x=(i-.5)*h,F=(E[i]-E[i-1])/h,dx=x-knots[i-1]
   const c=(F-s[i-1])/dx
   if(!Number.isFinite(c)||c<=0)throw Error('unstable')
   k.push(c);w.push(w[i-1]+.5*dx*(F+s[i-1]));s.push(F);knots.push(x)
 }
 function response(v){
   const x=Math.abs(v),i=Math.max(0,Math.min(k.length-1,Math.floor(x/h+.5))),dx=x-knots[i]
   const f=s[i]+k[i]*dx
   return {force:Math.sign(v)*f,tangent:k[i],W:w[i]+.5*(s[i]+f)*dx}
 }
 return {response,K:k[0],end:knots.at(-1),n:k.length}
}
export function constitutive(p,bank){
 const [h,d,s]=['h','d','s'].map(m=>branch(bank,m,p.h))
 const D=d.K/2,K=h.K/9,c11=K+2*D/3,c12=K-D/3,c44=s.K/4
 const a=p.angle*Math.PI/90,cs=Math.cos(a),sn=Math.sin(a)
 const bd=[cs/2,-cs/2,sn/2],bt=[-sn/2,sn/2,cs/2]
 const S11=(c11+c12)/(D*3*K),S12=-c12/(D*3*K)
 const young=1/(S11-.5*(S11-S12-1/(2*c44))*sn*sn)
 function material(e){
   const inplane=e[0]+e[1],v=prod(bd,e),t=prod(bt,e)
   let z=-c12/c11*inplane,b,H,r
   for(let it=0;it<15;it++){
     b=(inplane+z)/3;r=inplane-2*z
     H=h.response(b)
     const sz=(H.force-D*r)/3
     if(Math.abs(sz)<1e-10)break
     if(it===14)throw Error('balance')
     z-=sz/(H.tangent/9+2*D/3)
   }
   const V=d.response(v),T=s.response(t),P=H.force/3+D*r/6
   const k=H.tangent/9,A=k+D/6-(k-D/3)**2/(k+2*D/3)
   const stress=bd.map((x,i)=>(i<2?P:0)+x*V.force+bt[i]*T.force)
   const C=new Float64Array(9)
   for(let i=0;i<3;i++)for(let j=0;j<3;j++)C[3*i+j]=(i<2&&j<2?A:0)+bd[i]*bd[j]*V.tangent+bt[i]*bt[j]*T.tangent
   const normal=D*r*r/12
   return {s:stress,C,z,b,v,t,energy:H.W+normal+V.W+T.W,hydro:H.W,ortho:V.W+normal,shear:T.W,
    stiff:C[0],pressure:H.force/3}
 }
 return {h,d,s,material,K,c11,c12,c44,young,anisotropy:2*c44/D}
}
export function resolved(s,theta){
 const c=Math.cos(theta),b=Math.sin(theta),[a,d,t]=s
 const xx=c*c*a+b*b*d+2*b*c*t,yy=b*b*a+c*c*d-2*b*c*t,xy=b*c*(d-a)+(c*c-b*b)*t
 let rss=0,plane=0
 for(const i of [-1,1])for(const j of [-1,1]){
   const X=xx*i+xy*j,Y=xy*i+yy*j
   plane=Math.max(plane,(i*X+j*Y)/3)
   rss=Math.max(rss,Math.abs(j*X-i*Y)/Math.sqrt(6),Math.abs(X)/Math.sqrt(6),Math.abs(Y)/Math.sqrt(6))
 }
 return {rss,plane}
}
function equilibrium(p,g,el,load,start,target,calc){
 const fixed=new Map(),u=start.slice(),right=[]
 const du=p.length*(target-load)
 g.nodes.forEach(([x],i)=>{
   u[2*i]+=du*x/p.length
   if(x===0||x===p.length)fixed.set(2*i,0)
   if(x===p.length)right.push(2*i)
 })
 fixed.set(1,0)
 let prev=Infinity,delta
 for(let it=1;it<=p.limit;it++){
   const r=assemble(g,el,fixed,u,calc.material)
   if(r.residual<=p.tol){
     const reaction=right.reduce((sum,i)=>sum+r.forces[i],0)
     return {...r,u,it,reaction}
   }
   if(r.residual>prev&&delta){
     for(let i=0;i<u.length;i++){delta[i]*=.5;u[i]-=delta[i]}
   }else{
     delta=r.K.factor()(r.forces.map(x=>-x))
     for(let i=0;i<u.length;i++)u[i]+=delta[i]
     prev=r.residual
   }
 }
 throw Error('balance')
}
export function* tension(p,{nep,wasm,cache,notify=()=>{}}={}){
 const bank={},samples=[],g=geometry(p),el=elements(g)
 let calls=0
 function ensure(m,i){
   const key=i?m+i:'h0'
   if(bank[key])return
   const e=tensor(m,i*p.h)
   if(!cache?.[key])calls++
   const c=cache?.[key]??(nep?predict(nep,p,key,e):cell(wasm,p,key,e,notify))
   bank[key]=c;samples.push(c)
 }
 ensure('h',0)
 for(const m of ['h','d','s']){ensure(m,1);ensure(m,-1)}
 let u=new Float64Array(2*g.nodes.length),last=0,work=0,force=0
 for(let step=0;step<=p.steps;step++){
   const strain=p.load*.01*step/p.steps
   let r,calc,iterations=0
   for(;;){
     calc=constitutive(p,bank)
     r=equilibrium(p,g,el,last,u,strain,calc)
     iterations+=r.it
     let changed=false
     for(const [m,name] of [['h','b'],['d','v'],['s','t']]){
       const k=calc[m]
       if(r.results.some(a=>Math.abs(a[name])>k.end+1e-10)){
         if(k.n>=p.bins)throw Error('range')
         ensure(m,k.n+1);ensure(m,-k.n-1)
         changed=true
       }
     }
     if(!changed)break
   }
   const {K,c11,c12,c44,anisotropy,young}=calc
   let peak=0,tip=0,maxSlip=0
   r.results.forEach((a,i)=>{
     Object.assign(a,resolved(a.s,p.angle*Math.PI/180))
     if(mises(a.s)>peak){peak=mises(a.s);tip=i}
     maxSlip=Math.max(maxSlip,a.rss)
   })
   const nominal=r.reaction/p.height
   work+=.5*(force+r.reaction)*(strain-last)*p.length
   force=r.reaction;last=strain;u=r.u
   const stats={step,load:strain*100,nominal,peak,tip,maxSlip,concentration:nominal?peak/nominal:0,energy:r.energy,
    work,defect:work-r.energy,res:r.residual,iter:iterations,K,c11,c12,c44,anisotropy,young,calls,points:Object.keys(bank).length}
   if(!Object.values(stats).every(Number.isFinite))throw Error('numeric')
   const row={stats,fields:fields(u,r.results,{ez:r=>r.z*100,b:r=>r.b*100,d:r=>r.v*100,s:r=>r.t*100,
    rss:r=>r.rss,plane:r=>r.plane,hydro:r=>1000*r.hydro,ortho:r=>1000*r.ortho,shear:r=>1000*r.shear,
    stiff:r=>r.stiff,pressure:r=>r.pressure})}
   yield {row,samples:samples.splice(0)}
 }
}
