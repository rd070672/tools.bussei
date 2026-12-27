// Direct lattice directions, not reciprocal plane normals.
export const axisViews=[[1,0,0],[0,0,1],[1,1,1]].map(indices=>({indices,label:'['+indices.join('')+']'}))
export function axisVector(indices,base){
  return base?[0,1,2].map(k=>base.reduce((sum,v,j)=>sum+indices[j]*v[k],0)):indices
}
export function angles([x,y,z],degrees=false){
  const unit=degrees?180/Math.PI:1
  return [Math.atan2(x,y)*unit,Math.atan2(z,Math.hypot(x,y))*unit]
}
