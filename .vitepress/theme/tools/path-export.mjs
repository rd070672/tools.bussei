export function download(name,content){
 const a=document.createElement('a')
 const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}))
 a.href=url
 a.download=name
 a.click()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
}
export const csv=(name,rows)=>download(name+'.csv',rows.map(r=>r.join(',')).join('\n')+'\n')
