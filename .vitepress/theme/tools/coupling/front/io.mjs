import {downloadResult} from '../../../measure.mjs'
import {pack,unpack} from './archive.mjs'
import {measured} from './labels.mjs'
import {plan} from './settings.mjs'
import {lattice,derived} from './phase.mjs'

export function save(name,data,type='application/octet-stream') {
  const url=URL.createObjectURL(new Blob([data],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(url),1500)
}
export async function loadArchive(input){
  const reader=input.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks=[]
  let length=0
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    length+=value.length
    if(length>440*1048576){await reader.cancel();throw Error('memory')}
    chunks.push(value)
  }
  return unpack(await new Blob(chunks).arrayBuffer())
}
export async function exportData(kind,p,rows,row) {
  const base='MD-PF-'+p.metal+'-'+row.stats.index
  if(kind==='archive'){
    const stream=new Blob([pack(p,rows)]).stream().pipeThrough(new CompressionStream('gzip'))
    return save(base+'.mdpf',await new Response(stream).blob())
  }
  const lines=[],{box,h,N}=plan(p),s=row.snapshot
  const add=(...v)=>lines.push(v.join(','))
  if(kind==='history'){
    const keys=Object.keys(rows[0].stats)
    add(...keys)
    for(const r of rows)add(...keys.map(k=>measured(r.stats,k,p.window)))
  }
  if(kind==='trials'){
    add('step','iteration','MD_target_K','PF_midpoint_K','residual_K','velocity_m_s')
    for(const r of rows)for(const t of r.trials)add(r.stats.index,t.iter,t.target,t.mid,t.residual,t.speed)
  }
  if(kind==='atoms'){
    add('id','x_A','y_A','z_A','vx_A_fs','vy_A_fs','vz_A_fs','Q','CN','U_eV','F_eV_A','speed_km_s','displacement_A')
    const a=s.atoms
    for(let i=0;i<N;i++)add(i+1,...a.r.subarray(3*i,3*i+3),...a.v.subarray(3*i,3*i+3),a.q[i],a.cn[i],a.U[i],a.F[i],a.speed[i],a.disp[i])
  }
  if(kind==='layers'){
    add('z_A','atoms','Q','T_K','U_eV','CN')
    for(let i=0;i<p.bins;i++)add((i+.5)*box[2]/p.bins,...s.profile.map(a=>a[i]))
  }
  if(kind==='rdf'){
    add('r_A','g_r')
    for(let i=0;i<p.rdfBins;i++)add((i+.5)*p.rdfMax/p.rdfBins,s.rdf[i])
  }
  if(kind==='field'){
    const g=lattice(p)
    const channels=['phi','difference','T','under','front','slope','gradient','delta','source','velocity']
    const arrays=channels.map(k=>derived(p,{...s,initial:rows[0].snapshot.phi,stats:row.stats},k,g))
    add('x_nm','y_nm','phi','delta_phi_from_initial','T_K','undercooling_K','interface_weight','grad_phi_nm-1','grad_T_K_nm','dphi_ps-1','latent_K_ps','weighted_v_m_s')
    for(let i=0;i<p.n*p.n;i++)add((i%p.n+.5)*h,(Math.floor(i/p.n)+.5)*h,...arrays.map(a=>a[i]))
  }
  save(base+'-'+kind+'.csv',lines.join('\r\n'),'text/csv;charset=utf-8')
}
