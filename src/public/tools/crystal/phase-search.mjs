import {referencesFor} from './phase-library.mjs'
import {measured,matcher,strongest} from './phase-match.mjs'
import {sitesOf} from './rietveld.mjs'
import {powder} from './powder.mjs'

function fromSample(sample){
  const {a,b=a,c=a,pos}=sample.initial
  return {name:sample.name+'（'+sample.group+'）',base:[[a,0,0],[0,b,0],[0,0,c]],
    atoms:sitesOf(sample,pos).flatMap(({s,occ,points})=>points.map(p=>({s,p,occ})))}
}

export function searchPhases({data,low,high,wave,samples,favorites,onlySaved,filter=[]},progress=()=>{}){
  low=Math.max(low,data.x[0],1)
  high=Math.min(high,data.x.at(-1),150,360/Math.PI*Math.asin(Math.min(.999,wave/2)))
  if(!(high-low>=5&&wave>=.2&&wave<=5))throw Error('range')
  const trace=measured(data,low,high),compare=matcher(trace)
  const top=[]
  let count=0,skipped=0
  const key=values=>[...new Set(values)].sort().join('-'),required=key(filter)
  function add(model,extra={}){
    if(required&&key(model.atoms.map(a=>a.s))!==required)return
    let pattern
    try{pattern=powder(model,{wave,width:.15,low,high})}
    catch{skipped++;return}
    const fit=compare(pattern)
    if(++count%25===0)progress(count)
    if(top.length===10&&fit.score<=top.at(-1).score)return
    top.push({name:model.name,...extra,...fit,max:strongest(pattern).angle,curve:pattern.curve})
    top.sort((a,b)=>b.score-a.score)
    if(top.length>10)top.pop()
  }
  if(!onlySaved){
    samples.forEach((s,i)=>add(fromSample(s),{index:i}))
    for(const {model} of referencesFor())add(model)
  }
  for(const [i,model] of favorites.entries())add(model,{favorite:i+1})
  if(!count)throw Error('empty')
  return {count,skipped,low,high,top,curve:trace.curve}
}
