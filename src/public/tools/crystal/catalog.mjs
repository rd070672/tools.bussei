import {basis,cell,groupName,numeric,standard,systemOf} from './cell.mjs'
import {spaceSymbol,withSpaceGroup} from './space-symbol.mjs'
import {samples,metrics} from './samples.mjs'
import {jarvisSamples,jarvisCredit} from './jarvis.mjs'

export const catalog=[...samples,...jarvisSamples]

// JARVIS cells list all sites explicitly in P1. Use the source symmetry for labels only.
export function sampleGroup(index){
  const [,n,,,,record]=catalog[index]
  return record?.sg??n
}

export function sampleLabel(index){
  const hm=spaceSymbol(sampleGroup(index))
  // Some phase names already give the symbol before the formula.
  return withSpaceGroup(catalog[index][0].replace(' '+hm+' ',' '),hm)
}

export function sampleCell(index){
  const [,n,values,sites,description,record]=catalog[index]
  const metric=metrics[systemOf(n)]
  const keys=[...new Set(metric.filter(k=>typeof k==='string'))]
  const base=basis(metric.map(k=>typeof k==='string'?values[keys.indexOf(k)]:k))
  const group=standard[n-1]
  const note=(record?'':groupName({...group,hm:spaceSymbol(n)})+'・')+(description??'格子定数は説明用の近似値です。')
  const model=cell(base,sites.map(([s,...p])=>({s,p:p.map(numeric)})),group.ops,sampleLabel(index),note)
  if(record)model.credit=jarvisCredit(record.jid)
  return model
}
