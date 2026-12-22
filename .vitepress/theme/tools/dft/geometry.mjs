import {lattice, transform} from './crystal.mjs'

const identity=[[1,0,0],[0,1,0],[0,0,1]]
// Rows are the displayed cell vectors in primitive fractional coordinates.
export function displayBasis(p,primitive=false){
  const c=lattice(p.material,p.structure)
  const alternate=['fcc','bcc','rhombo'].includes(c.type)
  const map=primitive||!alternate?identity:c.type==='rhombo'?
    [[1,-1,0],[0,1,-1],[1,1,1]]:identity.map(e=>transform(c.B,e))
  const axes=map.map(v=>transform(c.A,v))
  return {c,alternate,axes,map,origin:c.sites[0][1]}
}

export function geometry(p,primitive=false,asInput=false){
  const {c,axes,origin:corner,alternate,map}=displayBasis(p,primitive),sites=[],lines=[]
  // Preserve the actual origin (including slab vacuum) in file previews.
  const origin=asInput?[0,0,0]:corner
  const corners=Array.from({length:8},(_,i)=>transform(axes,[i&1,i>>1&1,i>>2&1]))
  for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))lines.push([corners[i],corners[i|bit]])
  // Put the first site at a corner for viewing. Relative positions
  // and the solver coordinates are unchanged.
  for(const [symbol,pos] of c.sites){
    if(asInput&&c.sites.length>24){
      const frac=pos.map(x=>x-Math.floor(x))
      sites.push({symbol,xyz:transform(c.A,frac),frac,weight:1})
      continue
    }
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      const u=[i,j,k].map((v,d)=>v+pos[d]-origin[d])
      const xyz=transform(c.A,u)
      const f=primitive||!alternate?u:c.type==='rhombo'?
        [xyz[0]+xyz[1]/Math.sqrt(3),2*xyz[1]/Math.sqrt(3),xyz[2]/axes[2][2]]:xyz
      const frac=f.map(t=>Math.abs(t)<1e-9?0:Math.abs(t-1)<1e-9?1:t)
      if(frac.some(x=>x<0||x>1))continue
      const weight=frac.reduce((v,x)=>v*(x===0||x===1 ? .5 : 1),1)
      sites.push({symbol,xyz,frac,weight})
    }
  }
  const pairs=[]
  for(let i=0;i<sites.length;i++)for(let j=i+1;j<sites.length;j++){
    const a=sites[i].xyz,b=sites[j].xyz
    const length=Math.hypot(...a.map((x,d)=>x-b[d]))
    pairs.push({a,b,length})
  }
  const nearest=Math.min(...pairs.map(q=>q.length))
  const bonds=pairs.filter(x=>x.length<nearest+1e-6)
  return {sites,lines,bonds,axes,map,origin,alternate,center:corners[7].map(x=>x/2),corners,count:sites.reduce((s,t)=>s+t.weight,0)}
}
