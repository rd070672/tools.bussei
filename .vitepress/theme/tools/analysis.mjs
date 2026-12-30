import {downloadResult} from '../measure.mjs'
export function number(value, name, min=-Infinity, max=Infinity) {
  const n=Number(value)
  if (value == null || String(value).trim()==='' || !Number.isFinite(n) || n<min || n>max)
    throw Error(name+'の入力値を確認してください。')
  return n
}
export function positive(v, name) {
  const n=number(v,name)
  if (n<=0) throw Error(name+'は正の値にしてください。')
  return n
}
export function evaluate(calculate) {
  try {
    const r=calculate()
    if (r.rows?.some(([,v])=>typeof v==='number' && !Number.isFinite(v))) throw Error('入力値の桁を確認してください。')
    return r
  } catch(e) { return {error:e.message} }
}

export function csv(name,rows) {
  const a=document.createElement('a')
  a.download=name+'.csv'
  a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
