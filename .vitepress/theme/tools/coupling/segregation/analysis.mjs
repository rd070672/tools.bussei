export function profile(frame,width){
  const {r,types,cn}=frame, shells=[],byCN=[]
  function add(list,k,i){
    const bin=list[k]??={k,n:0,cu:0}
    bin.n++
    bin.cu+=1-types[i]
    bin.x=100*bin.cu/bin.n
  }
  for(let i=0;i<types.length;i++){
    add(shells,Math.floor(Math.hypot(r[3*i],r[3*i+1],r[3*i+2])/width),i)
    add(byCN,cn[i],i)
  }
  return {shells:shells.filter(Boolean),byCN:byCN.filter(Boolean)}
}

export function summary(frames,start){
  const sample=frames.slice(Math.max(1,start))
  const mean=(a,key)=>a.length&&a.every(f=>Number.isFinite(f[key]))?
    a.reduce((s,f)=>s+f[key],0)/a.length:null
  const mid=Math.floor(sample.length/2)
  return {n:sample.length,surface:mean(sample,'surface'),core:mean(sample,'core'),temp:mean(sample,'temp'),
    first:mean(sample.slice(0,mid),'surface'),last:mean(sample.slice(mid),'surface'),
    residual:Math.max(...frames.map(f=>Math.abs(f.residual)))}
}

export function csv(frames){
  const keys=['index','ps','ns','cs','surface','core','temp','energy','alpha','accepted','uphill','rate','du','residual','mdCu','mcCu','isolated']
  return ['block,md_ps,surface_N,surface_Cu_N,surface_Cu_pct,interior_Cu_pct,T_K,U_eV_per_atom,alpha1,accepted,uphill,accept_pct,mc_dU_eV,residual_eV,md_delta_pp,mc_delta_pp,isolated',
    ...frames.map(f=>keys.map(k=>f[k]).join(','))].join('\n')
}
export function xyz(frames){
  return frames.map(f=>{
    const lines=[f.types.length,'Properties=species:S:1:pos:R:3:coord:I:1:energy:R:1:before:S:1 block='+f.index+' pbc="F F F"']
    for(let i=0;i<f.types.length;i++){
      lines.push([f.types[i]?'Ni':'Cu',...f.r.subarray(3*i,3*i+3),f.cn[i],f.u[i],f.preTypes[i]?'Ni':'Cu'].join(' '))
    }
    return lines.join('\n')+'\n'
  })
}
