import {downloadResult} from '../measure.mjs'
const safe=value=>{
 const s=String(value??'')
 return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s
}
export function* csvLines(rows){
 let first=true
 for(const row of rows){
  yield (first?'\ufeff':'')+row.map(safe).join(',')
  first=false
 }
}

export function download(name,blob){
 const a=document.createElement('a')
 a.download=name
 a.href=URL.createObjectURL(blob)
 downloadResult(a)
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function csvBlob(rows){
 return new Blob([[...csvLines(rows)].join('\r\n')],{type:'text/csv;charset=utf-8'})
}
export function canvasPng(canvas){
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG を作成できません。')),'image/png'))
}

// Standalone SVG images do not inherit the page's CSS. Use a white background
// and explicit text and line styling, including when the browser is in dark mode.
export async function chartPng({svg,title,legend},stamp){
 const copy=svg.cloneNode(true)
 const {width,height}=svg.viewBox.baseVal
 copy.setAttribute('width',width*3)
 copy.setAttribute('height',height*3)
 copy.setAttribute('style','font:13px sans-serif;color:#233146;fill:currentColor;--accent:#2978ac;--vp-c-text-1:#233146;--line:#adbbcc')
 for(const line of copy.querySelectorAll('polyline')){
  line.setAttribute('fill','none')
  if(!line.hasAttribute('stroke-width'))line.setAttribute('stroke-width','2.4')
 }
 for(const node of copy.querySelectorAll('.field'))node.setAttribute('color','#586477')
 for(const node of copy.querySelectorAll('circle'))node.setAttribute('stroke','white')
 const source=new XMLSerializer().serializeToString(copy)
 const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}))
 try{
  const img=new Image()
  img.src=url
  await img.decode()
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  const font='12px sans-serif'
  ctx.font=font
  let x=20,y=height+58
  const entries=legend.map(({label,color,dash})=>{
   const size=ctx.measureText(label).width+42
   if(x+size>width+20){x=20;y+=20}
   const entry={x,y,label,color,dash}
   x+=size
   return entry
  })
  canvas.width=(width+40)*3
  canvas.height=(y+19)*3
  ctx.scale(3,3)
  ctx.fillStyle='white';ctx.fillRect(0,0,width+40,y+19)
  ctx.fillStyle='#17283c';ctx.font='bold 15px sans-serif'
  ctx.fillText(title,20,24,stamp==null?width:width-95)
  ctx.font=font;ctx.textAlign='right';if(stamp!=null)ctx.fillText('t = '+Number(stamp.toPrecision(6))+' ps',width+20,24)
  ctx.textAlign='left'
  ctx.drawImage(img,20,36,width,height)
  for(const item of entries){
   ctx.strokeStyle=item.color;ctx.lineWidth=2;ctx.setLineDash(item.dash||[])
   ctx.beginPath();ctx.moveTo(item.x,item.y-4);ctx.lineTo(item.x+19,item.y-4);ctx.stroke()
   ctx.fillText(item.label,item.x+24,item.y)
  }
  return canvasPng(canvas)
 }finally{URL.revokeObjectURL(url)}
}


export const file=(name,label,read)=>({name,label,read})
export const jsonFile=(name,label,get)=>file(name,label,()=>JSON.stringify(get(),(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v,2))
export const plotFile=(name,label,get,title,legend=[])=>file(name,label,()=>chartPng({svg:get(),title,legend}))

export async function singleFile(entry){
 const data=await entry.read()
 const type=entry.name.endsWith('.json')?'application/json':typeof data==='string'?'text/plain;charset=utf-8':'application/octet-stream'
 return data instanceof Blob?data:entry.name.endsWith('.csv')&&typeof data!=='string'?csvBlob(data):new Blob([data],{type})
}

// Read live views synchronously at the click. Large immutable tables can stay
// lazy until the ZIP writer consumes their rows.
export function prepareFiles(entries){
 const snapshot=entries.map(({name,read})=>{
  // Image encoders run concurrently. Observe failures even if a user cancels
  // the export before this file reaches the writer.
  const data=Promise.resolve(read()).then(value=>({value}),error=>({error}))
  return {name,data}
 })
 return async({add})=>{
  for(const {name,data} of snapshot){
   const {value,error}=await data
   if(error)throw error
   await add(name,value instanceof Blob?new Uint8Array(await value.arrayBuffer()):
    name.endsWith('.csv')&&typeof value!=='string'?csvLines(value):value)
  }
 }
}
