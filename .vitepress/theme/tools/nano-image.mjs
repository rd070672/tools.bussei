// Palette entries are packed in the browser's native byte order.
function color(r,g,b){
  return new Uint32Array(Uint8ClampedArray.of(r,g,b,255).buffer)[0]
}
function hue(h,s,l){
  const f=n=>{
    const k=(n+h*12)%12
    return 255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)))
  }
  return color(f(0),f(8),f(4))
}
function ramp(f){
  return f<.5?color(56-10*f,83+238*f,188+36*f):color(51+402*(f-.5),202+26*(f-.5),206-246*(f-.5))
}
const matrix=color(24,35,54),boundary=color(4,10,24),white=color(255,255,255),black=color(0,0,0)
export function range(grains,view){
  let max=0
  for(const s of grains)max=Math.max(max,s[view]||0)
  return max
}
function pixel(s,view,max){
  if(view==='id')return hue((s.id*.618034)%1,.56,.59+(s.id%5)*.036)
  if(view==='phase')return color(77,205,193)
  if(view==='gray'){const c=115+s.id*53%131;return color(c,c,c)}
  if(view==='angle')return hue(s.angle/360,.64,.62)
  if(view==='edges')return color(200,211,226)
  if(view==='binary')return white
  return ramp(s[view]/(max||1))
}
export function paint(canvas,m,t,stats,view,markers,showEdges){
  const {nx,ny}=m.g
  if(canvas.width!==nx||canvas.height!==ny){canvas.width=nx;canvas.height=ny}
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(nx,ny)
  const pixels=new Uint32Array(img.data.buffer),palette=new Uint32Array(m.sites.length+1)
  const max=range(stats.grains,view)
  for(const s of stats.grains)palette[s.id]=pixel(s,view,max)
  const binary=view==='binary',base=binary?black:view==='gray'?color(57,57,57):matrix
  const edge=binary?black:view==='edges'?color(25,35,52):view==='phase'?color(253,192,101):boundary
  for(let i=0;i<pixels.length;i++){
    if(m.owner[i]<0)continue
    pixels[i]=m.arrival[i]>t?base:showEdges&&m.contact[i]<=t?edge:palette[m.owner[i]]
  }
  ctx.putImageData(img,0,0)
  if(markers==='off')return
  const scale=Math.max(nx,ny)/512
  ctx.strokeStyle='#0a1428';ctx.fillStyle='white';ctx.lineWidth=1.6*scale
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+11*scale+'px sans-serif'
  for(const s of m.sites){
    const x=s.x+.5,y=s.y+.5
    if(s.birth>Math.max(0,t)||m.owner[s.y*nx+s.x]!==s.id)continue
    if(markers==='id'){
      ctx.strokeText(s.id,x,y);ctx.fillText(s.id,x,y)
    }else{
      ctx.beginPath();ctx.arc(x,y,2.2*scale,0,Math.PI*2);ctx.fill();ctx.stroke()
    }
  }
}

// Map codes: -1 outside, 0 untransformed, -2 boundary, positive grain ID.
export function labels(m,t){
  const map=new Int32Array(m.owner.length)
  for(let i=0;i<map.length;i++)map[i]=m.owner[i]<0?-1:m.arrival[i]>t?0:m.contact[i]<=t?-2:m.owner[i]
  return map
}
export function npy(data,g){
  const header="{'descr': '<i4', 'fortran_order': False, 'shape': ("+g.ny+', '+g.nx+"), }"
  const n=Math.ceil((header.length+11)/64)*64
  const bytes=new Uint8Array(n)
  bytes.set([147,78,85,77,80,89,1,0,(n-10)&255,(n-10)>>8])
  bytes.set(new TextEncoder().encode(header.padEnd(n-11)+'\n'),10)
  return new Blob([bytes,data],{type:'application/octet-stream'})
}
