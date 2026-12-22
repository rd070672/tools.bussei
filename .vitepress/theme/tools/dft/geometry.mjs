import {lattice, transform} from './crystal.mjs'

export function geometry(p,primitive=false){
  const c=lattice(p.material,p.structure), sites=[], lines=[]
  primitive=primitive||Array.isArray(c.A[0])
  const axes=primitive?c.A:[1,0,0]
  const corners=Array.from({length:8},(_,i)=>transform(axes,[i&1,i>>1&1,i>>2&1]))
  for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))lines.push([corners[i],corners[i|bit]])
  // Put the first site at a corner for viewing. Relative positions
  // and the solver coordinates are unchanged.
  const origin=c.sites[0][1]
  for(const [symbol,pos] of c.sites){
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      const u=[i,j,k].map((v,d)=>v+pos[d]-origin[d])
      const xyz=transform(c.A,u)
      const frac=(primitive?u:xyz).map(t=>Math.abs(t)<1e-9?0:Math.abs(t-1)<1e-9?1:t)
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
  return {sites,lines,bonds,center:corners[7].map(x=>x/2),corners,count:sites.reduce((s,t)=>s+t.weight,0)}
}
