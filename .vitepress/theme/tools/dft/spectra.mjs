import {weight,groups,channels} from './projection.mjs'

export const orbitalNames={...Object.fromEntries(channels.map((v,i)=>[i,v])),
  ...Object.fromEntries(Object.keys(groups).map(key=>[key,key])),split:'s / p / d',spd:'s + p + d',eg:'e_g',t2g:'t₂g'}
export const colors={total:'#8792a5',s:'#247fda',p:'#dc782b',d:'#0f9b86'}
const spinLabel=(r,s)=>r.p.spin?(s?' ↓':' ↑'):''
const orbitals=key=>key==='split'?['s','p','d']:[key]

// Include extrema on the path as well as the SCF mesh and its Gaussian tails.
export function energyLimits(r,sigma){
  let low=Infinity,high=-Infinity
  for(const {e} of r.levels){
    low=Math.min(low,e-r.step.mu-5*sigma)
    high=Math.max(high,e-r.step.mu+5*sigma)
  }
  for(const k of r.dispersion||[])for(const channel of k.energies)for(const e of channel){
    low=Math.min(low,e-r.step.mu)
    high=Math.max(high,e-r.step.mu)
  }
  return [Math.floor(low),Math.ceil(high)]
}
const bounds=window=>Array.isArray(window)?window:window?[-window,window]:null

export function pdos(r,ids,key,sigma,window,spin,showTotal,limit=6000){
  const cols=orbitals(key)
  if(showTotal&&key!=='total')cols.unshift('total')
  const tracks=[]
  const [low,high]=bounds(window)||energyLimits(r,sigma)
  const n=Math.min(limit,Math.max(400,Math.ceil(5*(high-low)/sigma)))
  for(let s=0;s<(r.p.spin?2:1);s++){
    if(spin>=0&&spin!==s)continue
    for(const orbital of cols){
      const y=new Float64Array(n+1)
      for(const x of r.levels){
        if(x.s!==s)continue
        const e=x.e-r.step.mu
        const w=x.w*(orbital==='total'?1:weight(x.weights,ids,orbital))/(Math.sqrt(2*Math.PI)*sigma)
        const start=Math.max(0,Math.floor((e-low-7*sigma)*n/(high-low)))
        const end=Math.min(n,Math.ceil((e-low+7*sigma)*n/(high-low)))
        for(let j=start;j<=end;j++)y[j]+=w*Math.exp(-.5*((low+j*(high-low)/n-e)/sigma)**2)
      }
      tracks.push({s,name:(orbitalNames[orbital]||'DOS')+spinLabel(r,s),
        color:key==='total'?(s?'#ec7945':'#3081e5'):colors[orbital]||'#9771e4',dashed:orbital==='total'&&key!=='total',
        points:Array.from(y,(v,i)=>[low+i*(high-low)/n,s&&spin<0?-v:v])})
    }
  }
  return {tracks,reference:0,vertical:true,xlabel:'E − μ (eV)',ylabel:key==='total'?'DOS (eV⁻¹)':'PDOS (eV⁻¹)'}
}

export function fatBands(r,ids,key,window,spin){
  const path=r.dispersion,tracks=[]
  const xticks=path.filter(x=>x.label).map(x=>[x.distance,x.label])
  for(let s=0;s<(r.p.spin?2:1);s++){
    if(spin>=0&&spin!==s)continue
    for(let i=0;i<r.nb;i++){
      const points=path.map(x=>{
        const w=x.weights[s][i]
        const parts=key==='split'?['s','p','d'].map(t=>weight(w,ids,t)):null
        return [x.distance,x.energies[s][i]-r.step.mu,weight(w,ids,parts?'spd':key),parts]
      })
      tracks.push({s,points,dashed:s===1,color:key==='split'?'#76849b':s?'#ed803e':'#3081e5',name:'#'+(i+1)+spinLabel(r,s),fat:true})
    }
  }
  return {tracks,xticks,ylabel:'E − μ (eV)',xlabel:'',reference:0,range:bounds(window)}
}

export function spinDOS(r,sigma){
  if(!r.p.spin||!r.converged||!(sigma>0))return null
  const values=[0,0]
  for(const {s,e,w} of r.levels){
    const x=(e-r.step.mu)/sigma
    if(Math.abs(x)<=7)values[s]+=w*Math.exp(-.5*x*x)/(Math.sqrt(2*Math.PI)*sigma)
  }
  const [up,down]=values
  return {up,down,percent:up+down>1e-8?100*(up-down)/(up+down):null}
}

export function pdosRows(graph){
  // The down-spin channel is mirrored only on screen.
  const tracks=graph.tracks
  return [['E_minus_mu_eV',...tracks.map(t=>t.name+'_per_eV')],...tracks[0].points.map(([e],i)=>[e,...tracks.map(t=>Math.abs(t.points[i][1]))])]
}
