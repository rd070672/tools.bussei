import {projector,radialGrid,sphereRadius} from '../../dft/projection.mjs'
import {dimensions,transform} from '../../dft/crystal.mjs'

// One spin per primitive cell. All entries in the sum are directed bonds
// FROM this atom; H = -1/2 sum_i sum_j J_ij e_i.e_j (unit vectors).
export function stiffness(rows,volume,count=rows.length,eta=0){
 if(!(volume>0&&Number.isFinite(volume))||!(eta>=0)||!rows.length)throw Error('jij')
 const sum=[0,0,0],series=[]
 let selected
 for(const [i,r] of rows.entries()){
   const {J,z,d}=r
   const rr=r.rr??[d*d/3,d*d/3,d*d/3]
   if(!Number.isFinite(J)||!Number.isInteger(z)||z<1||!(d>0)||!Number.isFinite(d)||!rr.every(x=>Number.isFinite(x)&&x>=0)||Math.abs(rr.reduce((s,x)=>s+x,0)-d*d)>1e-5*d*d)throw Error('jij')
   // 1 meV/Å = 1.602176634 pJ/m
   const scale=1.602176634*J*z*Math.exp(-eta*d)/(4*volume)
   const contribution=rr.map((x,k)=>{sum[k]+=x*scale;return scale*x})
   const item={...r,rr,contribution,xyz:sum.slice(),A:(sum[0]+sum[1]+sum[2])/3}
   series.push(item)
   if(i<count)selected=item
 }
 if(!selected)throw Error('jij')
 return {series,xyz:selected.xyz,A:selected.A}
}
export function parseShells(raw){
 if(typeof raw!=='string'||raw.length>100000)throw Error('jij')
 const lines=raw.trim().split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'))
 if(/^r_A[,\s]/i.test(lines[0]))lines.shift()
 const rows=lines.map(s=>{
   const vals=s.split(/\s*,\s*|\s+/)
   if(![3,6].includes(vals.length)||vals.some(v=>v===''))throw Error('jij')
   const [d,z,J,...rr]=vals.map(Number)
   if(!Number.isFinite(J)||Math.abs(J)>1e5||d>1e4||z>1e6)throw Error('jij')
   return rr.length?{d,z,J,rr}:{d,z,J}
 }).sort((a,b)=>a.d-b.d)
 stiffness(rows,1)
 return rows
}

// Spherical average of the spin-dependent potential within a nonoverlapping
// sphere. Use a partition of unity on the radial quadrature points.
function radialSplit({c,n,spinIntegral},grid,radius){
 const dim=dimensions(n),M=dim.reduce((a,b)=>a*b),nr=grid.length
 const width=2*radius/Math.min(...dim)*2
 const weights=Array.from({length:nr},()=>new Float64Array(M))
 for(let i=0;i<M;i++){
   const h=[Math.floor(i/dim[2]/dim[1]),Math.floor(i/dim[2])%dim[1],i%dim[2]].map((x,k)=>x/dim[k])
   // Primitive fcc/bcc Wigner-Seitz cells can cross a primitive-cell face.
   let r=Infinity
   for(let u=0;u<8;u++){
     const a=transform(c.A,[h[0]-(u&1),h[1]-((u>>1)&1),h[2]-(u>>2)],c.length)
     r=Math.min(r,Math.hypot(...a))
   }
   if(r>radius)continue
   for(let j=0;j<nr;j++)weights[j][i]=Math.exp(-.5*((r-grid[j].r)/width)**2)
 }
 return weights.map(w=>spinIntegral(w)/w.reduce((a,b)=>a+b,0))
}
export function response(data,p){
 const {c,n,nb,jobs,levels,states}=data
 const radius=sphereRadius(c),local=projector(c,p.cut),grid=radialGrid(radius,p.cut),split=radialSplit(data,grid,radius)
 const size=9*grid.length,mesh=p.mesh,N=mesh**3
 if(c.complex||c.atoms.length!==1||jobs.length!==2*N)throw Error('grid')
 const bands=jobs.map((b,index)=>{
   const a=new Float64Array(size*nb)
   local.project(b.k,b.indices,n,states(b),nb,null,(i,site,t,l,x)=>{a[i*size+9*t+l]=x*(b.s?1:split[t])})
   return {a,k:b.k.map(t=>Math.round(mesh*t)),levels:levels.slice(index*nb,(index+1)*nb)}
 })
 const mod=t=>(t+2*mesh)%mesh
 const jq=new Float64Array(N)
 // Static transverse Kohn-Sham response. A spin-flip vertex is ΔV/2.
 // Comparing θ²/2 [J(0)-J(q)] gives the prefactor 1/2 for single-count bonds.
 for(let i=0;i<bands.length;i+=2)for(let j=1;j<bands.length;j+=2){
   const u=bands[i],v=bands[j],q=u.k.map((t,k)=>mod(v.k[k]-t))
   let sum=0
   for(let r=0;r<nb;r++)for(let s=0;s<nb;s++){
     const a=u.levels[r],b=v.levels[s],de=b.e-a.e
     const weight=Math.abs(de)<1e-7?a.occ*(1-a.occ)/p.smear:(a.occ-b.occ)/de
     if(weight<1e-12)continue
     let f=0
     for(let l=0;l<size;l++)f+=u.a[r*size+l]*v.a[s*size+l]
     sum+=weight*f*f
   }
   jq[(q[0]*mesh+q[1])*mesh+q[2]]+=500*sum/N
 }
 return {rows:inverse(jq,mesh,c.A,p.a),split,jq:Array.from(jq)}
}

// Each residue class corresponds to one periodic image sum. Divide equally
// over shortest tied images, including the boundary of the sampled supercell.
export function inverse(jq,m,A,a){
 const groups=new Map(),N=m**3
 const coords=Array.from({length:N},(_,i)=>[Math.floor(i/m/m),Math.floor(i/m)%m,i%m])
 for(const r of coords.slice(1)){
   let J=0
   for(let k=0;k<N;k++){
     const q=coords[k]
     J+=jq[k]*Math.cos(2*Math.PI*(q[0]*r[0]+q[1]*r[1]+q[2]*r[2])/m)/N
   }
   let min=Infinity,ties=[]
   for(let x=-2;x<=1;x++)for(let y=-2;y<=1;y++)for(let z=-2;z<=1;z++){
     const v=transform(A,[r[0]+m*x,r[1]+m*y,r[2]+m*z],a),d=Math.hypot(...v)
     if(d<min-1e-7){min=d;ties=[]}
     if(d<min+1e-7)ties.push(v)
   }
   const key=min.toFixed(6)
   if(!groups.has(key))groups.set(key,{d:min,z:0,J:0,rr:[0,0,0]})
   const row=groups.get(key)
   row.J+=J;row.z+=ties.length
   for(const v of ties)for(let k=0;k<3;k++)row.rr[k]+=v[k]**2
 }
 return Array.from(groups.values(),r=>({...r,J:r.J/r.z,rr:r.rr.map(v=>v/r.z)})).sort((a,b)=>a.d-b.d)
}

export function shellCSV(rows){
 return ['r_A,z,J_meV,xx_A2,yy_A2,zz_A2',...rows.map(r=>[r.d,r.z,r.J,...r.rr].join(','))].join('\n')
}
