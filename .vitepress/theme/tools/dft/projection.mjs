import {bohr, transform,waveIndex} from './crystal.mjs'

// Real harmonics in conventional Cartesian axes. The extra components used
// internally are cyclic permutations of the eg pair, needed for star averages.
export const channels=['s','pₓ','pᵧ','p_z','d_yz','d_zx','d_xy','d_x²−y²','d_z²']
export const groups={spd:[0,1,2,3,4,5,6,7,8],s:[0],p:[1,2,3],d:[4,5,6,7,8],t2g:[4,5,6],eg:[7,8]}
export function siteOptions(material,c){
  const all=c.atoms.map((_,i)=>i)
  const result=[{label:material,ids:all}]
  if(material==='Fe4N')result.push({label:'Fe',ids:[0,1,2,3]},{label:'Fe II × 3',ids:[1,2,3]})
  if(material!=='Fe4N')for(const label of new Set(c.atoms.map(a=>a.symbol))){
    const ids=all.filter(i=>c.atoms[i].symbol===label)
    if(ids.length>1&&ids.length<all.length)result.push({label,ids})
  }
  if(all.length>1)for(const i of all){
    let label=c.atoms[i].symbol
    if(material==='Fe4N'&&i<4)label=['Fe I','Fe II (100)','Fe II (010)','Fe II (001)'][i]
    else if(material!=='Fe4N'&&c.atoms.filter(a=>a.symbol===label).length>1)label+=' '+(i+1)
    result.push({label,ids:[i]})
  }
  return result
}

// Use the same radius at all sites, 0.48 times the minimum periodic distance.
// In these cubic cells the nearest translations have components -1,0,1.
export function sphereRadius(c){
  let nearest=Infinity
  for(const a of c.atoms)for(const b of c.atoms){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
      const u=[i,j,k].map((t,d)=>t+a.p[d]-b.p[d])
      const length=Math.hypot(...transform(c.A,u,c.length))
      if(length>1e-9)nearest=Math.min(nearest,length)
    }
  }
  return .48*nearest
}

export function radialGrid(radius,cut){
  const n=Math.max(14,Math.ceil(radius*Math.sqrt(cut))+7)
  const grid=[]
  for(let i=0;i<n;i++){
    let z=Math.cos(Math.PI*(i+.75)/(n+.5)),dp
    for(let it=0;it<12;it++){
      let a=1,b=0
      for(let j=1;j<=n;j++)[a,b]=[((2*j-1)*z*a-(j-1)*b)/j,a]
      dp=n*(z*a-b)/(z*z-1)
      if(Math.abs(a/dp)<1e-15)break
      z-=a/dp
    }
    const r=radius*(1+z)/2
    grid.push({r,weight:radius*r*r/((1-z*z)*dp*dp)})
  }
  return grid
}

export function bessel(x){
  if(x<.04){
    const t=x*x
    return [1-t/6+t*t/120-t**3/5040,x*(1/3-t/30+t*t/840),t*(1/15-t/210+t*t/7560)]
  }
  const j0=Math.sin(x)/x,j1=(j0-Math.cos(x))/x
  return [j0,j1,3*j1/x-j0]
}

// sqrt(4π) times the angular basis. The common phase i^l cancels in |A|².
function harmonics([x,y,z]){
  const p=Math.sqrt(3),d=Math.sqrt(15),z2=Math.sqrt(5)/2
  return [1,p*x,p*y,p*z,d*y*z,d*z*x,d*x*y,
    d/2*(x*x-y*y),z2*(3*z*z-1),d/2*(y*y-z*z),z2*(3*x*x-1),d/2*(z*z-x*x),z2*(3*y*y-1)]
}

// Rotate the real harmonics and map sites back to the full k star. Cubic
// signed permutations preserve squared Cartesian components up to permutations.
// Squaring each rotated eg pair before averaging retains its cross terms.
function maps(c,ops){
  if(!ops||ops.length===1)return [{sites:c.atoms.map((_,i)=>i),indices:channels.map((_,i)=>i)}]
  return ops.map(({rows,shift,permutation:p})=>{
    const sites=c.atoms.map(a=>{
      const v=shift.map((s,i)=>s+rows.reduce((sum,row,j)=>sum+row[i]*a.p[j],0))
      const j=c.atoms.findIndex(b=>b.symbol===a.symbol&&b.p.every((x,i)=>Number.isInteger(x-v[i])))
      if(j<0)throw Error('site symmetry')
      return j
    })
    const pair=[9,11,7][p[2]]
    return {sites,indices:[0,...p.map(i=>i+1),...p.map(i=>i+4),pair,pair+1]}
  })
}
export function projector(c,cut,ops,maxRadius=Infinity){
  const radius=Math.min(maxRadius,sphereRadius(c)), grid=radialGrid(radius,cut), rotations=maps(c,ops)
  const components=ops?13:9
  function project(k,indices,n,states,nb,amplitude,partial){
    const size=indices.length
    const radial=Array.from({length:grid.length},()=>new Float64Array(components*size))
    const sites=c.atoms.map(({p})=>({p,re:new Float64Array(size),im:new Float64Array(size),complex:false}))
    for(let j=0;j<size;j++){
      const id=indices[j]
      const h=waveIndex(id,n)
      const q=transform(c.B,h.map((t,i)=>t+k[i]),2*Math.PI/c.length)
      const length=Math.hypot(...q), y=harmonics(q.map(x=>x/(length||1)))
      for(const s of sites){
        // exp(ik·R_i) drops out independently on every site.
        const phase=2*Math.PI*h.reduce((sum,x,i)=>sum+x*s.p[i],0)
        s.re[j]=Math.cos(phase);s.im[j]=Math.sin(phase)
        if(Math.abs(s.im[j])>1e-12)s.complex=true
      }
      for(let t=0;t<grid.length;t++){
        const f=bessel(length*grid[t].r)
        for(let m=0;m<components;m++)radial[t][m*size+j]=f[m===0?0:m<=3?1:2]*y[m]
      }
    }
    const re=new Float64Array(size),im=new Float64Array(size)
    return Array.from({length:nb},(_,band)=>{
      const weights=new Float64Array(9*sites.length)
      sites.forEach((s,i)=>{
        const norm=new Float64Array(components)
        for(let j=0;j<size;j++){
          const at=band*size*(c.complex?2:1)+j
          const a=states[at],b=c.complex?states[at+size]:0
          re[j]=a*s.re[j]-b*s.im[j]
          im[j]=a*s.im[j]+b*s.re[j]
        }
        for(let t=0;t<grid.length;t++){
          const f=radial[t],scale=4*Math.PI*grid[t].weight/c.volume
          for(let m=0;m<components;m++){
            let a=0,b=0
            const at=m*size
            for(let j=0;j<size;j++)a+=f[at+j]*re[j]
            if(c.complex||s.complex)for(let j=0;j<size;j++)b+=f[at+j]*im[j]
            if(partial&&m<9)partial(band,i,t,m,Math.sqrt(scale)*a,Math.sqrt(scale)*b)
            if(amplitude&&m>=4&&m<=8)amplitude(band,i,t,m-4,Math.sqrt(scale)*a,Math.sqrt(scale)*b)
            norm[m]+=scale*(a*a+b*b)
          }
        }
        for(const op of rotations)for(let m=0;m<9;m++)
          weights[op.sites[i]*9+m]+=norm[op.indices[m]]/rotations.length
      })
      const sum=weights.reduce((s,v)=>s+v,0)
      if(!Number.isFinite(sum)||sum>1.00001)throw Error('numeric')
      return weights
    })
  }
  return {project,radius:radius*bohr}
}
export function weight(weights,sites,orbital){
  const indices=groups[orbital]??[Number(orbital)]
  let w=0
  for(const i of sites)for(const m of indices)w+=weights[i*9+m]
  return w
}
export function projectionRows(r,band){
  const labels=r.sites.filter(x=>x.ids.length===1).slice(-r.sites[0].ids.length)
  const columns=labels.flatMap(x=>['s','px','py','pz','dyz','dzx','dxy','dx2-y2','dz2'].map(s=>x.label+'_'+s))
  const header=['k1','k2','k3','spin','band','E_minus_mu_eV','radius_A',...columns]
  if(band)return [['distance_2pi_over_a','label',...header],...r.dispersion.flatMap(x=>
    x.energies.flatMap((es,s)=>es.map((e,i)=>[x.distance,x.label,...x.k,r.p.spin?(s?'down':'up'):'both',i+1,e-r.step.mu,r.radius,...x.weights[s][i]])))]
  return [[...header,'k_weight_incl_spin','occupation'],...r.levels.map(x=>
    [...x.k,r.p.spin?(x.s?'down':'up'):'both',x.band,x.e-r.step.mu,r.radius,...x.weights,x.w,x.occ])]
}
