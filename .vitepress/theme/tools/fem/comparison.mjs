// Keep only the load history and fields used in the two agreement plots.
export function comparisonData(direct,predicted){
 const history=direct.map(({metrics:m},i)=>[m.strain,m.nominal,predicted[i].metrics.nominal])
 const a=direct.at(-1).values,b=predicted.at(-1).values
 const data={history,mises:[a.mises,b.mises]}
 if(a.plastic)data.plastic=[a.plastic,b.plastic]
 return data
}

export function fieldStats([direct,predicted]){
 let norm=0,sum=0,maxError=0,peak=0
 for(let i=0;i<direct.length;i++){
  const diff=predicted[i]-direct[i]
  norm+=direct[i]**2
  sum+=diff**2
  maxError=Math.max(maxError,Math.abs(diff))
  peak=Math.max(peak,direct[i],predicted[i])
 }
 return {relative:norm?100*Math.sqrt(sum/norm):null,maxError,peak,count:direct.length}
}
