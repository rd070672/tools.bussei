import { add, sub, scale, dot, cross, norm, unit, cart } from './cell.mjs'

// Orthographic projection. The eye is on the positive side of the viewing vector.
const palette={
  H:'#eeeeee',C:'#576178',N:'#4d80f4',O:'#f04448',F:'#99e678',Na:'#9773e7',Cl:'#46c989',
  K:'#7853ca',Mg:'#6ac264',Ca:'#60b74a',Fe:'#df7541',Co:'#327fc4',Ni:'#50b993',
  Cu:'#d9814d',Zn:'#72a1b9',Ag:'#aabacc',Au:'#efbc37',Si:'#559bd7',Mn:'#bb68bb',
  Ga:'#e98384',Ge:'#32bcaf',Te:'#777bbb',Sb:'#ecaa36',
  Ti:'#609dcc',Ba:'#63bd7c',S:'#f8cb38',P:'#fa9933',Br:'#b34334',I:'#9458b2',Al:'#96abbc'
}
const fallback=['#4bb5bd','#e98384','#777bbb','#ecaa36','#66a376','#c883bb','#5489d3','#aa8e6a']
const radii={H:.52,O:.82,F:.79,Na:.86,Cl:1.16,Si:1.05,Ti:.89,Ba:1.19,S:1.08,C:.86}
const corners=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,(i>>2)&1])
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
const gray=[161,174,196]
const vacancyColor=[255,255,255]

function geometry(model,options) {
  const {base,atoms}=model
  const colors=new Map(),points=[]
  const origin=cart(base,[.5,.5,.5])
  const point=f=>sub(cart(base,f),origin)
  // Keep Si distinct from blue Co in Co₂MnSi, including after depletion.
  const blueCo=atoms.some(a=>a.s==='Co')||model.vacancies?.some(a=>a.s==='Co')
  const box=corners.map(point)
  const holes=options.markers?model.vacancies.map(a=>point(a.p)):[]
  for(const {s,p,occ=1} of atoms){
    if(!colors.has(s))colors.set(s,s==='Si'&&blueCo?'#e9b862':palette[s]??fallback[colors.size%fallback.length])
    const c=rgb(colors.get(s))
    const copies=[p]
    if(options.boundary) for(let d=0;d<3;d++){
      if(p[d]===0)for(const v of copies.slice()){ const next=v.slice();next[d]=1;copies.push(next) }
    }
    for(const f of copies)points.push({s,c,occ,q:point(f)})
  }
  const volume=Math.abs(dot(base[0],cross(base[1],base[2])))
  let near=Math.min(...base.map(norm),Math.cbrt(volume/atoms.length)*1.4)
  // The closest pair sets a visual distance scale, not a chemical bond order.
  const sample=Math.min(points.length,1400)
  for(let i=0;i<sample;i++){
    const [x,y,z]=points[i].q
    for(let j=0;j<i;j++){
      const q=points[j].q
      const d=(x-q[0])**2+(y-q[1])**2+(z-q[2])**2
      if(d>1e-12 && d<near*near)near=Math.sqrt(d)
    }
  }
  const bonds=[],cutoff=options.cutoff||near*1.12
  let overflow=false
  const dense=points.length>1800
  if(options.bonds&&!dense){
    outer: for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i].q
      for(let j=0;j<i;j++){
        const q=points[j].q
        if((x-q[0])**2+(y-q[1])**2+(z-q[2])**2<=cutoff*cutoff){
          bonds.push([i,j])
          if(bonds.length>20000){bonds.length=0;overflow=true;break outer}
        }
      }
    }
  }
  return {points,box,colors,base,bonds,near,cutoff,dense,overflow,holes}
}

// A shared depth buffer for spheres, frame and rods keeps occlusion correct under rotation.
export function raster(ctx,W,H,dark) {
  const image=ctx.createImageData(W,H), px=image.data
  const depth=new Float32Array(W*H)
  depth.fill(-Infinity)
  const bg=dark?[23,30,45]:[244,248,254]
  for(let k=0;k<px.length;k+=4){
    px[k]=bg[0];px[k+1]=bg[1];px[k+2]=bg[2];px[k+3]=255
  }
  function paint(i,z,c,light,spec){
    if(z<=depth[i])return
    depth[i]=z
    const j=4*i
    for(let k=0;k<3;k++)px[j+k]=c[k]*light+spec
  }
  function sphere([x,y,z],r,c,occ=1){
    // Measure the vacant sector clockwise from screen up, independent of crystal orientation.
    const angle=2*Math.PI*(1-occ)
    const sin=Math.sin(angle),cos=Math.cos(angle)
    const left=Math.max(0,Math.floor(x-r)),right=Math.min(W-1,Math.ceil(x+r))
    const top=Math.max(0,Math.floor(y-r)),bottom=Math.min(H-1,Math.ceil(y+r))
    for(let j=top;j<=bottom;j++){
      const v=(j-y)/r
      for(let i=left;i<=right;i++){
        const u=(i-x)/r, d=1-u*u-v*v
        if(d<0)continue
        const w=Math.sqrt(d)
        const diffuse=Math.max(0,-.45*u-.63*v+.632*w)
        const shine=Math.max(0,-.25*u-.35*v+.903*w)
        const rim=(1-w)**3
        let color=c,light=.37+.67*diffuse+.08*w+.09*v
        if(occ<1){
          // A sector wider than 180° covers the union of the two half-planes.
          const end=-cos*u-sin*v
          const inside=occ<.5?Math.max(u,end):Math.min(u,end)
          if(inside>=0){
            color=vacancyColor
            // A fine seam keeps the sector visible even on nearly white atoms.
            light*=.68+.32*Math.min(1,inside*r)
          }
        }
        paint(j*W+i,z+r*w,color,light,145*shine**46+24*shine**8+37*rim)
      }
    }
  }
  function rod(a,b,r,c,wire=false){
    const [x,y,z]=a, dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
    const length=Math.hypot(dx,dy)
    if(length<.2)return
    // Scan across the shorter dimension at each step along the projected axis.
    const hor=Math.abs(dx)>=Math.abs(dy)
    const start=hor?x:y, step=hor?dx:dy, width=r*length/Math.abs(step)
    const sign=(dy*.45-dx*.63)/length
    for(let i=Math.max(0,Math.floor(Math.min(start,start+step)-r));i<=Math.min((hor?W:H)-1,Math.ceil(Math.max(start,start+step)+r));i++){
      const center=(hor?y:x)+(i-start)/step*(hor?dy:dx)
      for(let j=Math.max(0,Math.floor(center-width));j<=Math.min((hor?H:W)-1,Math.ceil(center+width));j++){
        const u=(hor?i:j)-x,v=(hor?j:i)-y
        const t=(u*dx+v*dy)/(length*length)
        if(t<0||t>1)continue
        const offset=(v*dx-u*dy)/(r*length)
        if(Math.abs(offset)>1)continue
        const q=Math.sqrt(1-offset*offset)
        const light=wire?1:.55+.47*q+.23*offset*sign
        paint(hor?j*W+i:i*W+j,z+t*dz+r*q,c,light,wire?0:42*q**12)
      }
    }
  }
  return {sphere,rod,show:()=>ctx.putImageData(image,0,0)}
}

export class Viewer {
  constructor(canvas){
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.zoom=1
    this.pointers=new Map()
    this.reset()
    const separation=()=>{const [a,b]=this.pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
    canvas.addEventListener('pointerdown',e=>{
      canvas.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId,e)
    })
    canvas.addEventListener('pointermove',e=>{
      const prev=this.pointers.get(e.pointerId)
      if(!prev)return
      if(this.pointers.size===2){
        const dist=separation()
        this.pointers.set(e.pointerId,e)
        if(dist>1)this.magnify(separation()/dist)
      }else{
        this.pointers.set(e.pointerId,e)
        const dx=(e.x-prev.x)*.011,dy=(e.y-prev.y)*.011
        const z=sub(scale(this.front,Math.cos(dx)),scale(this.right,Math.sin(dx)))
        this.front=unit(add(scale(z,Math.cos(dy)),scale(this.up,Math.sin(dy))))
        this.right=unit(cross(this.up,z))
        this.up=unit(cross(this.front,this.right))
      }
      this.redraw()
    })
    for(const type of ['lostpointercapture','pointercancel','pointerup'])canvas.addEventListener(type,e=>{
      this.pointers.delete(e.pointerId);this.redraw()
    })
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      this.magnify(Math.exp(-Math.sign(e.deltaY)*.11))
    },{passive:false})
    new ResizeObserver(()=>this.redraw()).observe(canvas)
  }
  set(model,opts){
    this.options=opts
    this.scene=geometry(model,opts)
    this.redraw()
    return this.scene
  }
  orient(dir,vertical=[0,0,1]){
    this.front=unit(dir)
    if(Math.abs(dot(this.front,unit(vertical)))>.999)vertical=[0,1,0]
    if(Math.abs(dot(this.front,vertical))>.999*norm(vertical))vertical=[1,0,0]
    this.right=unit(cross(vertical,this.front))
    this.up=cross(this.front,this.right)
    this.redraw()
  }
  reset(){this.zoom=1;this.orient([1.65,-2.8,1.55])}
  magnify(k){this.zoom=Math.max(.3,Math.min(6,this.zoom*k));this.redraw()}
  redraw(){
    if(!this.pending)this.pending=requestAnimationFrame(()=>{this.pending=0;this.draw()})
  }
  draw(){
    if(!this.scene)return
    const {canvas,ctx,front,right,up,scene,options}=this
    const {points,box,base,near,bonds}=scene
    const ratio=this.pointers.size?1:Math.min(2.5,Math.max(2,window.devicePixelRatio))
    const W=Math.round(canvas.clientWidth*ratio),H=Math.round(canvas.clientHeight*ratio)
    if(!W||!H)return
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const dark=options.dark??(document.documentElement.dataset.theme==='dark')
    const rasterizer=raster(ctx,W,H,dark)
    const radius=near*.216*options.size
    const extent=Math.max(...box.map(norm))+radius*1.2
    const compact=W/ratio<540
    const k=Math.min(W,compact?H-137*ratio:H)*.457*this.zoom/extent
    const project=q=>[W/2+k*dot(q,right),H/2-(compact?18*ratio:0)-k*dot(q,up),k*dot(q,front)]
    const vertices=box.map(project), centers=points.map(a=>project(a.q))
    if(options.edges)for(let i=0;i<8;i++)for(const shift of [1,2,4])if(!(i&shift)){
      rasterizer.rod(vertices[i],vertices[i+shift],.76*ratio,dark?[166,184,215]:[90,110,145],true)
    }
    for(const [i,j] of bonds)rasterizer.rod(centers[i],centers[j],Math.max(.72*ratio,.044*k*near),gray)
    const minRadius=(options.minRadiusPx??.95)*ratio
    for(const [i,a] of points.entries())rasterizer.sphere(centers[i],Math.max(minRadius,radius*k*(radii[a.s]||1)),a.c,a.occ)
    rasterizer.show()
    if(options.plane){
      const h=options.plane
      // Intersect the central plane parallel to (hkl) with the 12 cell edges.
      const corners=Array.from({length:8},(_,i)=>[1,2,4].map(m=>(i&m) ? .5:-.5))
      const pts=[]
      for(let i=0;i<8;i++)for(const m of [1,2,4])if(!(i&m)){
        const a=corners[i],b=corners[i+m],x=dot(a,h),y=dot(b,h)
        if(x*y>0||x===y)continue
        const q=project(cart(base,add(a,scale(sub(b,a),x/(x-y)))))
        pts.push(q)
      }
      pts.sort((a,b)=>Math.atan2(a[1]-project([0,0,0])[1],a[0]-W/2)-Math.atan2(b[1]-project([0,0,0])[1],b[0]-W/2))
      ctx.save();ctx.beginPath()
      for(const [x,y] of pts)ctx.lineTo(x,y)
      ctx.closePath();ctx.fillStyle='rgba(16,175,185,.24)';ctx.fill()
      ctx.strokeStyle='#00a3ae';ctx.lineWidth=1.6*ratio;ctx.stroke();ctx.restore()
    }
    ctx.save()
    ctx.scale(ratio,ratio)
    // Screen-space annotation of each missing site, without boundary replicas.
    if(scene.holes.length){
      ctx.save()
      const r=Math.max(scene.holes.length<80?6:4,Math.min(22,radius*k/ratio))
      ctx.beginPath()
      for(const q of scene.holes){
        const [x,y]=project(q)
        ctx.moveTo(x/ratio+r,y/ratio)
        ctx.arc(x/ratio,y/ratio,r,0,2*Math.PI)
      }
      ctx.lineWidth=3.8;ctx.strokeStyle=dark?'#131c2e':'#fff';ctx.stroke()
      ctx.setLineDash([Math.PI*r/4,Math.PI*r*3/20])
      ctx.lineWidth=2.3;ctx.strokeStyle=dark?'#ffd766':'#a74900';ctx.stroke()
      ctx.restore()
    }
    ctx.textAlign='center';ctx.textBaseline='middle'
    if(options.labels&&points.length<=300){
      ctx.font='600 13px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#162133';ctx.fillStyle='white'
      const used=[]
      centers.map((q,i)=>({q,s:points[i].s})).sort((a,b)=>b.q[2]-a.q[2]).forEach(({q:[x,y],s})=>{
        x/=ratio;y/=ratio
        if(used.some(([u,v])=>Math.abs(x-u)<22&&Math.abs(y-v)<16))return
        used.push([x,y]);ctx.strokeText(s,x,y);ctx.fillText(s,x,y)
      })
    }
    const x=compact?44:51,y=H/ratio-(compact?43:52)
    const axes=[]
    ctx.font='bold 14px sans-serif';ctx.lineWidth=2.2
    for(const [i,v] of base.entries()){
      const u=unit(v),dx=dot(u,right),dy=-dot(u,up)
      ctx.strokeStyle=ctx.fillStyle=(dark?['#ff9382','#65dcb0','#88bbff']:['#bc382b','#00724d','#275bcb'])[i]
      const len=compact?22:28, projection=Math.hypot(dx,dy)
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx*len,y+dy*len);ctx.stroke()
      ctx.beginPath();ctx.arc(x+dx*len,y+dy*len,2.6,0,Math.PI*2);ctx.fill()
      axes.push({dx,dy,projection,len,color:ctx.fillStyle})
    }
    const placed=[]
    for(const [i,{dx,dy,projection,len,color}] of axes.entries()){
      const angle=projection<.1 ? Math.PI/2 : Math.atan2(dy,dx)
      const r=len*projection+13
      // Keep nearly coincident axis labels clear of all three projected lines.
      for (const offset of [0,.55,-.55,1,-1,1.6,-1.6,2.2,-2.2,Math.PI]) {
        const tx=r*Math.cos(angle+offset),ty=r*Math.sin(angle+offset)
        if(placed.some(([a,b])=>Math.abs(a-tx)<13&&Math.abs(b-ty)<16))continue
        if(axes.some(a=>{
          const t=Math.min(a.len,Math.max(0,(tx*a.dx+ty*a.dy)/Math.max(.001,a.projection**2)))
          return Math.hypot(tx-t*a.dx,ty-t*a.dy)<10
        }))continue
        placed.push([tx,ty])
        ctx.fillStyle=color
        ctx.fillText('abc'[i],x+tx,y+ty)
        break
      }
    }
    ctx.restore()
  }
}
