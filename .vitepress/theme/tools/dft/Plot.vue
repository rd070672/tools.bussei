<script setup>
import {ref, onMounted, onBeforeUnmount, watch} from 'vue'
import {colors} from './spectra.mjs'
import {slice} from './analysis.mjs'

const props=defineProps({kind:String,r:Object,rows:Array,history:Array,range:Array,side:Object,axis:Number,position:Number,magnetic:Boolean,title:String,graph:Object,legend:Array})
const canvas=ref(),readout=ref('')
let observer,theme,probe
const palette=['#3081e5','#ec7945']
const fmt=x=>Number(x.toPrecision(4))
function draw(){
  const el=canvas.value
  if(!el||!el.clientWidth)return
  const {r,kind,history,rows,side}=props
  const energy=kind==='total'
  const W=el.clientWidth,H=energy?Math.min(540,Math.max(415,W*.87)):kind==='density'?Math.min(W+58,440):side?Math.min(500,Math.max(340,W*.56)):Math.min(395,Math.max(280,W*.54))
  const scale=Math.max(2,window.devicePixelRatio||1)
  el.style.height=H+'px'
  el.width=W*scale;el.height=H*scale
  const ctx=el.getContext('2d')
  ctx.scale(scale,scale)
  const css=getComputedStyle(el)
  const ink=css.color,line=css.getPropertyValue('--line')
  ctx.fillStyle=css.getPropertyValue('--vp-c-bg')
  ctx.fillRect(0,0,W,H)
  ctx.font=(W<340?'11px':'13px')+' system-ui'
  const text=(s,x,y,align='center',color=ink)=>{
    ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y,align==='right'?x-1:align==='left'?W-x-2:2*Math.min(x,W-x)-1)
  }
  const segment=(x,y,t,u,color=line)=>{
    ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(t,u);ctx.stroke()
  }
  ctx.textAlign='left';ctx.fillStyle=ink
  ctx.fillText(props.title,8,18,W-16-((kind==='band'||kind==='dos')&&r.p.spin?58:0))
  readout.value=''
  if(kind==='density'){
    const {px,plane,axes,n,nx,ny}=slice(r,props.axis,props.position,props.magnetic)
    const side=Math.min(W-43,H-108),L=(W-side)/2,T=38
    const max=Math.max(1e-15,...px.map(Math.abs))
    const color=t=>{
      const u=Math.sqrt(Math.abs(t))
      const rgb=props.magnetic?(t<0?[41,87,193]:[202,51,21]):u<.5?[18,23+335*u,70+225*u]:[18+454*(u-.5),191+90*(u-.5),183-236*(u-.5)]
      return 'rgb('+rgb.map(x=>props.magnetic?245+(x-245)*u:x).join(',')+')'
    }
    for(let i=0;i<nx*ny;i++){
      ctx.fillStyle=color(px[i]/max)
      ctx.fillRect(L+(i%nx)*side/nx,T+(ny-1-Math.floor(i/nx))*side/ny,side/nx+.4,side/ny+.4)
    }
    text(axes[0]+' →',W/2,T+side+17)
    text(axes[1]+' ↑',L-3,T+side/2,'right')
    text('uvw'[props.axis]+' = '+fmt(plane/n),L+side,T-6,'right')
    for(let i=0;i<180;i++){
      ctx.fillStyle=color(props.magnetic?2*i/179-1:i/179)
      ctx.fillRect(L+side*i/180,H-32,side/180+.5,9)
    }
    text(props.magnetic?-fmt(max):0,L,H-6,'left')
    text('e/Å³',W/2,H-6)
    text(fmt(max),L+side,H-6,'right')
    probe=(x,y)=>{
      const a=Math.floor((x-L)/side*nx),b=ny-1-Math.floor((y-T)/side*ny)
      return a<0||b<0||a>=nx||b>=ny?'':axes[0]+' = '+fmt(a/nx)+'　'+axes[1]+' = '+fmt(b/ny)+'　'+fmt(px[b*nx+a])+' e/Å³'
    }
    return
  }
  let tracks=[],xticks=[],xlabel='',ylabel='',reference=null,vertical=false
  const graph=props.graph
  if(graph){
    tracks=graph.tracks;xticks=graph.xticks||[]
    xlabel=graph.xlabel;ylabel=graph.ylabel
    reference=graph.reference??null;vertical=!!graph.vertical
  }else if(kind==='phonon'){
    const path=r.dispersion
    xticks=path.filter(x=>x.label).map(x=>[x.distance,x.label])
    for(let i=0;i<path[0].frequencies.length;i++)tracks.push({s:i<3?0:1,points:path.map(x=>[x.distance,x.frequencies[i]*r.scale])})
    reference=0;ylabel='ν ('+r.unit+')'
  }else if(kind==='band'){
    const path=r.dispersion
    xticks=path.filter(x=>x.label).map(x=>[x.distance,x.label])
    for(let s=0;s<(r.p.spin?2:1);s++)for(let i=0;i<r.nb;i++)
      tracks.push({s,points:path.map(x=>[x.distance,x.energies[s][i]-r.step.mu])})
    reference=0;ylabel='E − μ (eV)'
  }else if(kind==='volume'){
    const min=Math.min(...rows.map(x=>x.step.free))
    tracks=[{s:0,points:rows.map(x=>[x.volume,x.step.free-min])}]
    xlabel='V (Å³)';ylabel='ΔF (eV)'
  }else{
    const residual=kind==='residual',total=kind==='total'
    const min=Math.min(...history.map(x=>x.free))
    tracks=[{s:0,points:history.map(x=>[x.it,total?x.energy:residual?Math.log10(Math.max(1e-15,x.residual)):x.free-min])}]
    xlabel='SCF';ylabel=total?'↑ E (eV/cell)':residual?'log₁₀ R':'ΔF (eV)'
  }
  const L=(kind==='total'||kind==='alloy')?Math.min(102,W*.32):W<460?(kind==='transport'?56:43):61,end=W-(side?12:24),T=50,B=energy?Math.round(H*.51):H-42,range=props.range||graph?.range
  const D=end-Math.max(64,(end-L)*.27),R=side?D-(W<460?10:18):end
  let lo=Infinity,hi=-Infinity,min=Infinity,max=-Infinity
  // Avoid spreading hundreds of thousands of DOS samples as call arguments.
  for(const t of tracks)for(const [x,y] of t.points){
    lo=Math.min(lo,x);hi=Math.max(hi,x)
    min=Math.min(min,y);max=Math.max(max,y)
  }
  if(graph?.xBounds)[lo,hi]=graph.xBounds
  if(hi===lo)hi=lo+1
  if(range)[min,max]=range
  else if(side)for(const t of side.tracks)for(const [e] of t.points){
    min=Math.min(min,e);max=Math.max(max,e)
  }
  const isDos=['dos','pdos','phdos','overlay'].includes(kind)
  if(isDos){
    min=Math.min(0,min)
    if(max===min)max=1
  }
  const pad=range||isDos?0:Math.max((max-min)*.06,1e-6)
  const X=x=>L+(x-lo)/(hi-lo)*(R-L),Y=y=>B-(B-T)*(y-min+pad)/(max-min+2*pad)
  const tick=(v,span)=>span<1?Number(v.toFixed(3)):fmt(v)
  text(ylabel,9,T-11,'left')
  const energyDigits=min===max?6:Math.max(2,Math.min(9,Math.ceil(-Math.log10((max-min)/4))+1))
  for(let i=0;i<=4;i++){
    const v=min+(max-min)*i/4
    segment(L,Y(v),R,Y(v));text(kind==='total'||kind==='alloy'?v.toFixed(energyDigits):kind==='transport'&&Math.abs(v)>=1e5?v.toExponential(1):range?tick(v,max-min):fmt(v),L-6,Y(v)+4,'right')
    if(side)segment(D,Y(v),end,Y(v))
    if(min===max)break
  }
  if(xlabel==='SCF'&&history.length===1)xticks.push([lo,lo])
  if(!xticks.length){
    for(let i=0;i<=4;i++){
      const t=lo+i*(hi-lo)/4
      if(xlabel==='SCF'&&i>0&&Math.round(t)===xticks.at(-1)[0])continue
      const v=xlabel==='SCF'?Math.round(t):t
      xticks.push([v,isDos?tick(v,hi-lo):fmt(v)])
    }
  }
  for(const [x,label] of xticks){
    segment(X(x),B,X(x),T);text(label,X(x),B+17)
  }
  let changeProbe
  if(energy){
    const top=B+52,bottom=H-42
    text('↑ |ΔE| (eV/cell) · log',9,top-12,'left',palette[1])
    const changes=history.slice(1).map(({it,energy},i)=>[it,Math.abs(energy-history[i].energy)])
    const logs=changes.map(([,d])=>Math.log10(Math.max(1e-14,d)))
    const low=Math.floor(Math.min(-6,...logs)),high=Math.ceil(Math.max(0,...logs))
    const DY=v=>bottom-(bottom-top)*(v-low)/(high-low)
    for(const [x,label] of xticks){
      segment(X(x),bottom,X(x),top);text(label,X(x),bottom+17)
    }
    for(let i=0;i<=3;i++){
      const exponent=Math.round(low+(high-low)*i/3)
      segment(L,DY(exponent),R,DY(exponent))
      text((exponent===-14?'≤ ':'')+'1e'+exponent,L-6,DY(exponent)+4,'right')
    }
    changes.forEach(([it],i)=>{
      const x=X(it),y=DY(logs[i])
      if(i)segment(X(changes[i-1][0]),DY(logs[i-1]),x,y,palette[1])
      ctx.beginPath();ctx.arc(x,y,3,0,2*Math.PI);ctx.fillStyle=palette[1];ctx.fill()
    })
    changeProbe=x=>{
      if(!changes.length)return ''
      const [it,d]=changes.reduce((a,b)=>Math.abs(X(a[0])-x)<Math.abs(X(b[0])-x)?a:b)
      return 'SCF '+it+'　|ΔE| = '+d.toExponential(5)+' eV'
    }
  }
  text(xlabel,(L+R)/2,H-4)
  if(graph&&vertical&&min<0&&max>0)segment(L,Y(0),R,Y(0),ink)
  ctx.save()
  ctx.beginPath();ctx.rect(L,T,R-L,B-T);ctx.clip()
  if(reference!==null){
    ctx.setLineDash([4,4])
    if(vertical)segment(X(0),T,X(0),B,ink)
    else segment(L,Y(0),R,Y(0),ink)
    ctx.setLineDash([])
  }
  for(const {points,s,color,dashed,fat,emphasis} of tracks){
    ctx.strokeStyle=ctx.fillStyle=color||palette[s];ctx.lineWidth=fat?1:emphasis?2.5:1.65
    ctx.globalAlpha=fat ? .56:emphasis===false ? .58 : 1
    ctx.setLineDash(dashed?[5,4]:[]);ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(X(x),Y(y))
    ctx.stroke()
    if(fat){
      ctx.globalAlpha=.84
      for(const [x,y,w,parts] of points){
        if(w<1e-8)continue
        const radius=Math.sqrt(w)*7,px=X(x),py=Y(y)
        if(!parts){
          ctx.beginPath();ctx.arc(px,py,radius,0,2*Math.PI);ctx.fill()
          continue
        }
        let start=-Math.PI/2
        for(let i=0;i<3;i++){
          const end=start+parts[i]/w*2*Math.PI
          ctx.fillStyle=colors[['s','p','d'][i]]
          ctx.beginPath();ctx.moveTo(px,py);ctx.arc(px,py,radius,start,end);ctx.closePath();ctx.fill()
          start=end
        }
      }
    }
    if(['volume','residual','energy','total','alloy'].includes(kind))for(const [x,y] of points){
      ctx.beginPath();ctx.arc(X(x),Y(y),3,0,Math.PI*2);ctx.fill()
    }
  }
  ctx.restore()
  // DOS points are [energy or frequency, density]. Reuse Y for both panels.
  let densityProbe
  if(side){
    let lower=0,upper=0
    for(const t of side.tracks)for(const [,v] of t.points){
      lower=Math.min(lower,v);upper=Math.max(upper,v)
    }
    if(lower===upper)upper=1
    const DX=v=>D+(end-D)*(v-lower)/(upper-lower)
    text(kind==='band'?'DOS (eV⁻¹)':side.ylabel,end,T-11,'right')
    const digits=end-D<100?2:3
    ctx.fillStyle=ink;ctx.textAlign='left'
    ctx.fillText(Number(lower.toPrecision(digits)),D,B+17,(end-D)/2-1)
    ctx.textAlign='right'
    ctx.fillText(Number(upper.toPrecision(digits)),end,B+17,(end-D)/2-1)
    ctx.save()
    ctx.beginPath();ctx.rect(D,T,end-D,B-T);ctx.clip()
    if(lower<0&&upper>0)segment(DX(0),T,DX(0),B,ink)
    if(reference!==null){
      ctx.setLineDash([4,4]);segment(D,Y(0),end,Y(0),ink);ctx.setLineDash([])
    }
    for(const {points,color,dashed} of side.tracks){
      ctx.strokeStyle=color;ctx.lineWidth=dashed?1.9:1.6
      ctx.setLineDash(dashed?[5,3]:[]);ctx.beginPath()
      for(const [e,v] of points)ctx.lineTo(DX(v),Y(e))
      ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle=line;ctx.strokeRect(D,T,end-D,B-T);ctx.strokeRect(L,T,R-L,B-T)
    densityProbe=(x,y)=>{
      let best=Infinity,label=''
      for(const t of side.tracks)for(const [e,v] of t.points){
        const d=(DX(v)-x)**2+(Y(e)-y)**2
        if(d<best){
          best=d
          label=ylabel+' = '+fmt(e)+'　'+(t.name||'DOS')+' = '+fmt(Math.abs(v))+' '+(kind==='phonon'?'1/'+r.unit:'eV⁻¹')
        }
      }
      return label
    }
  }
  if((!graph||kind==='dos')&&kind!=='phonon'&&tracks.some(t=>t.s===1)){
    text('↑',end-24,20,'right',palette[0]);text('↓',end,20,'right',palette[1])
  }
  probe=(x,y)=>{
    if(changeProbe&&y>B+24)return changeProbe(x)
    if(side&&x>R)return densityProbe(x,y)
    let best=Infinity,label=''
    for(const {points,s,name} of tracks)for(const [a,b,w,parts] of points){
      if(range&&(b<min||b>max))continue
      const d=(X(a)-x)**2+(Y(b)-y)**2
      if(d<best){
        const prefix=graph?(name?name+'  ':''):(s?'↓ ':'↑ ')
        if(graph){
          best=d
          if(parts){
            label=prefix+'  '+fmt(b)+' eV  '+parts.map((v,i)=>'spd'[i]+' '+(v*100).toFixed(1)+'%').join(' · ')
            continue
          }
          label=prefix+(xlabel||'k')+' = '+fmt(a)+'　'+ylabel+' = '+fmt(b)+(w===undefined?'':'　'+fmt(w*100)+'%')
          continue
        }
        best=d;label=(kind==='phonon'?'':tracks.some(t=>t.s===1)?(s?'↓ ':'↑ '):'')+(xlabel||(kind==='phonon'?'q':'k'))+' = '+fmt(a)+'　'+ylabel+' = '+(kind==='total'?b.toFixed(6):fmt(b))
      }
    }
    return label
  }
}
function imageCanvas(){
  let image=canvas.value
  if(props.legend?.length){
    const out=document.createElement('canvas')
    const scale=image.width/image.clientWidth,ctx=out.getContext('2d')
    const css=getComputedStyle(image)
    out.width=image.width
    const cols=Math.min(props.legend.length,Math.max(2,Math.floor(image.clientWidth/95)))
    out.height=image.height+Math.ceil(props.legend.length/cols)*25*scale
    ctx.fillStyle=css.getPropertyValue('--vp-c-bg');ctx.fillRect(0,0,out.width,out.height)
    ctx.drawImage(image,0,0)
    ctx.translate(0,image.height);ctx.scale(scale,scale);ctx.font='13px system-ui'
    props.legend.forEach((t,i)=>{
      const x=12+i%cols*Math.min(130,image.clientWidth/cols),y=16+25*Math.floor(i/cols)
      ctx.fillStyle=t.color
      if(t.dashed)for(const start of [0,6,12])ctx.fillRect(x+start,y-7,4,3)
      else ctx.fillRect(x,y-7,15,4)
      ctx.fillStyle=css.color;ctx.fillText(t.name,x+20,y,Math.min(130,image.clientWidth/cols)-23)
    })
    image=out
  }
  return image
}
function save(){
  imageCanvas().toBlob(blob=>{
    if(!blob)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download='dft-'+props.r.p.material+'-'+props.r.p.xc+'-'+props.kind+'.png'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  })
}
onMounted(()=>{
  observer=new ResizeObserver(draw);observer.observe(canvas.value.parentElement)
  theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  draw()
})
watch(()=>({...props,steps:props.history?.length}),draw,{flush:'post'})
onBeforeUnmount(()=>{observer?.disconnect();theme?.disconnect()})
defineExpose({save,imageCanvas})
</script>
<template>
  <div class="figure">
    <canvas ref="canvas" :aria-label="title" role="img" @pointermove="readout=probe?.($event.offsetX,$event.offsetY)" @pointerdown="readout=probe?.($event.offsetX,$event.offsetY)"/>
    <div class="tip">{{readout}}</div>
  </div>
</template>
<style scoped>
.figure{min-width:0}
canvas{display:block;width:100%;cursor:crosshair}
.tip{min-height:24px;text-align:center;font-size:13px;font-variant-numeric:tabular-nums}
</style>
