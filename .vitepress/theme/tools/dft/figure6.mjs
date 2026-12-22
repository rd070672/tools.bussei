// García-Díez et al., arXiv:2502.07420 Fig. 6, black curve. Absolute AHC only.
import points from './fgt-fig6.json' with {type:'json'}
export function figure6(e){
  if(!Number.isFinite(e)||e< -1||e>1)throw RangeError()
  const j=Math.max(1,points.findIndex(([x])=>x>=e))
  const [x,y]=points[j-1],[u,v]=points[j]
  return Math.round(y+(e-x)*(v-y)/(u-x))
}
