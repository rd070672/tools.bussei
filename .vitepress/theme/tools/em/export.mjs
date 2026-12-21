import {download} from '../md/outputs.mjs'
export function saveGrid(kind,grid,data,key){
 const {n,h,dx}=grid
 if(kind==='npy'){
  let header="{'descr': '<f8', 'fortran_order': False, 'shape': ("+h+", "+n+"), }"
  header=header.padEnd(Math.ceil((header.length+11)/64)*64-11)+'\n'
  const bytes=new Uint8Array(10+header.length+8*data.length)
  bytes.set([147,78,85,77,80,89,1,0,header.length%256,header.length>>8])
  bytes.set(new TextEncoder().encode(header),10)
  const view=new DataView(bytes.buffer,10+header.length)
  data.forEach((v,i)=>view.setFloat64(i*8,v,true))
  download(key+'.npy',bytes)
 }else{
  const delta=dx*(grid.dt?grid.dt*299792458/.65/dx:1e-3)
  const rows=['# vtk DataFile Version 3.0',key,'ASCII','DATASET STRUCTURED_POINTS','DIMENSIONS '+n+' '+h+' 1','ORIGIN '+[delta/2,delta/2,0].join(' '),'SPACING '+[delta,delta,1].join(' '),'POINT_DATA '+data.length,'SCALARS '+key+' double 1','LOOKUP_TABLE default']
  for(let j=h-1;j>=0;j--)rows.push(data.subarray(n*j,n*(j+1)).join(' '))
  download(key+'.vtk',rows.join('\n')+'\n')
 }
}
export function saveImage(canvas,title,limits){
 const c=document.createElement('canvas')
 c.width=canvas.width;c.height=canvas.height+70
 const ctx=c.getContext('2d')
 ctx.fillStyle='#101e3c';ctx.fillRect(0,0,c.width,c.height)
 ctx.drawImage(canvas,0,0)
 ctx.fillStyle='white';ctx.font='21px sans-serif'
 ctx.fillText(title,14,c.height-41,c.width-28)
 ctx.fillText(limits,14,c.height-12,c.width-28)
 c.toBlob(blob=>download('field.png',blob))
}
