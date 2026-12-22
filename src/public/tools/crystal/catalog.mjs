import {basis,cell,groupName,numeric,standard,systemOf} from './cell.mjs'
import {samples,metrics} from './samples.mjs'
import {jarvisSamples,jarvisCredit} from './jarvis.mjs'

export const catalog=[...samples,...jarvisSamples]

export function sampleCell(index){
  const [name,n,values,sites,description,record]=catalog[index]
  const metric=metrics[systemOf(n)]
  const keys=[...new Set(metric.filter(k=>typeof k==='string'))]
  const base=basis(metric.map(k=>typeof k==='string'?values[keys.indexOf(k)]:k))
  const group=standard[n-1]
  const note=groupName(group)+'・'+(description??'格子定数は説明用の近似値です。')
  const model=cell(base,sites.map(([s,...p])=>({s,p:p.map(numeric)})),group.ops,name,note)
  if(record)model.credit=jarvisCredit(record.jid)
  return model
}
