import {alloys,fraction,compositionLabel} from './composition.mjs'
import {pdos,spinDOS} from './spectra.mjs'

export const widths=[.05,.1,.15,.2,.3,.4,.5,.6,.7,.8,.9,1]
export function summaries(rows,sigma){
  const ref=rows[0]?.converged?rows[0].step.energy:null
  return rows.map((r,i)=>{
    const {p,converged,step}=r
    const {up,down,percent}=spinDOS(r,sigma)||{}
    return {i,x:fraction(p),name:compositionLabel(p),up,down,percent,
      moment:converged&&p.spin?step.moment:null,mu:converged?step.mu:null,
      energy:converged?step.energy:null,delta:converged&&ref!==null?step.energy-ref:null}
  })
}
export function propertyGraph(p,data,key){
  const ylabel={moment:p.material==='FeCo'?'M (μB/atom)':'M (μB/f.u.)',energy:'E (eV/cell)',
    delta:'ΔE (eV/cell)',mu:'μ (eV)',percent:'P(μ) (%)'}[key]
  const tracks=[]
  // Do not connect across an unconverged or undefined composition.
  let segment
  for(const row of data){
    if(!Number.isFinite(row[key])){segment=null;continue}
    if(!segment){
      segment={color:'#7655cc',points:[]}
      tracks.push(segment)
    }
    segment.points.push([row.x,row[key]])
  }
  return {xlabel:alloys[p.material].label,ylabel,tracks,xBounds:[data[0].x,data.at(-1).x]}
}

// Align each DOS to its own chemical potential, using the same grid and width.
// Keep at most 1201 points per curve even for a 101-composition sweep.
export function overlayDOS(rows,sigma,window,mode){
  const tracks=[]
  rows.forEach((r,index)=>{
    if(!r.converged)return
    const channels=pdos(r,[],'total',sigma,window,mode==='up'?0:mode==='down'?1:-1,true,1200).tracks
    if(mode==='sum'&&channels.length===2){
      const second=channels.pop()
      channels[0].points.forEach((point,i)=>point[1]-=second.points[i][1])
    }
    const hue=245-235*index/Math.max(rows.length-1,1)
    for(const t of channels){
      const sign=mode==='sum'||!r.p.spin?'':t.s?' ↓':' ↑'
      tracks.push({...t,index,name:compositionLabel(r.p)+sign,color:'hsl('+hue+' 74% 49%)'})
    }
  })
  return {tracks,xlabel:'E − μ (eV)',ylabel:'DOS (eV⁻¹/cell)',vertical:true,reference:0}
}
export function comparisonCSV(rows,sigma){
  const data=summaries(rows,sigma)
  const name=rows[0].p.material==='FeCo'?'Co_at_percent':'Ga_on_GeGa_site_percent'
  return [['material',name,'xc','a_A','volume_A3','E_eV_cell','delta_E_from_start_eV_cell','F_eV_cell',
    'moment_muB_cell','mu_eV','sigma_eV','DOS_up_per_eV','DOS_down_per_eV','P_percent','converged'],
    ...rows.map(({p,volume,step,converged},i)=>{
      const x=data[i]
      return [p.material,x.x,p.xc,p.a,volume,step.energy,x.delta,step.free,x.moment,step.mu,sigma,
        x.up,x.down,x.percent,converged]
    })]
}
export function overlayCSV(graph,sigma){
  const {tracks}=graph
  return [['E_minus_mu_eV','sigma_eV',...tracks.map(t=>t.name+' (1/eV/cell)')],
    ...tracks[0].points.map(([e],i)=>[e,sigma,...tracks.map(t=>Math.abs(t.points[i][1]))])]
}
