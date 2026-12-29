// M is in A/m, B = mu0 H_d in T. Keep the diagonal self term exact.
// Only accepted Heun states can become anchors, never provisional states.
export const intervals=[1,2,4,8]
export const tolerance=2e-5

export function demagSurrogate(full,grid,self,interval,flip,probe){
 const size=grid.initial.length
 const vector=()=>new Float64Array(size)
 const diag=vector(),threshold=new Float64Array(grid.cells.length)
 const byThickness=new Map()
 for(let a=0;a<grid.cells.length;a++){
  const {t,Ms}=grid.local[a]
  if(!byThickness.has(t))byThickness.set(t,self(t))
  diag.set(byThickness.get(t),3*a)
  threshold[a]=(tolerance*Ms)**2
 }
 let old=vector(),last=vector(),prev=vector(),field=vector()
 let older=vector(),prior=vector(),first=-1,before=-1,at=-1
 const out=vector(),stats={full:0,predicted:0,fallback:0}
 function evaluate(M,step,accepted){
  // Restart the history at an applied field discontinuity.
  if(step===flip&&accepted)first=before=at=-1
  if(first>=0&&(!accepted||step-at<interval)){
   // Quadratic Lagrange extrapolation on possibly unevenly spaced anchors.
   const g=(step-at)*(step-before)/((before-first)*(at-first))
   const f=(step-at+g*(before-first))/(at-before)
   let safe=true
   for(let a=0,i=0;i<size;a++,i+=3){
    let residual=0
    for(let j=i;j<i+3;j++){
     const d=M[j]-last[j]-f*(last[j]-old[j])-g*(older[j]-old[j])
     residual+=d*d
     out[j]=field[j]+f*(field[j]-prev[j])+g*(prior[j]-prev[j])+diag[j]*d
    }
    if(!(residual<=threshold[a])){safe=false;break}
   }
   if(safe){
    stats.predicted++
    if(probe)probe(step,accepted,M,out,full)
    return out
   }
   stats.fallback++
  }
  stats.full++
  const B=full(M)
  if(accepted){
   first=before;before=at;at=step
   const swapM=older,swapB=prior
   older=old;old=last;last=swapM;last.set(M)
   prior=prev;prev=field;field=swapB;field.set(B)
  }
  return B
 }
 return {evaluate,stats}
}
