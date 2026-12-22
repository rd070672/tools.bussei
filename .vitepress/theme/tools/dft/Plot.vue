<script setup>
import {ref, onMounted, onBeforeUnmount, watch} from 'vue'
import {dos, slice} from './analysis.mjs'

const props=defineProps({kind:String,r:Object,rows:Array,history:Array,sigma:Number,axis:Number,position:Number,magnetic:Boolean,title:String})
const canvas=ref(),readout=ref('')
let observer,theme,probe
const palette=['#3081e5','#ec7945']
const fmt=x=>Number(x.toPrecision(4))
function draw(){
  const el=canvas.value
  if(!el||!el.clientWidth)return
  const {r,kind,history,rows}=props
  const W=el.clientWidth,H=kind==='density'?Math.min(W+58,440):Math.min(395,Math.max(280,W*.54))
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
    ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y)
  }
  const segment=(x,y,t,u,color=line)=>{
    ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(t,u);ctx.stroke()
  }
  text(props.title,8,18,'left')
  readout.value=''
  if(kind==='density'){
    const {px,plane,axes}=slice(r,props.axis,props.position,props.magnetic)
    const n=r.n,side=Math.min(W-43,H-108),L=(W-side)/2,T=38
    const max=Math.max(1e-15,...px.map(Math.abs))
    const color=t=>{
      const u=Math.sqrt(Math.abs(t))
      const rgb=props.magnetic?(t<0?[41,87,193]:[202,51,21]):u<.5?[18,23+335*u,70+225*u]:[18+454*(u-.5),191+90*(u-.5),183-236*(u-.5)]
      return 'rgb('+rgb.map(x=>props.magnetic?245+(x-245)*u:x).join(',')+')'
    }
    for(let i=0;i<n*n;i++){
      ctx.fillStyle=color(px[i]/max)
      ctx.fillRect(L+(i%n)*side/n,T+(n-1-Math.floor(i/n))*side/n,side/n+.4,side/n+.4)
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
      const a=Math.floor((x-L)/side*n),b=n-1-Math.floor((y-T)/side*n)
      return a<0||b<0||a>=n||b>=n?'':axes[0]+' = '+fmt(a/n)+'　'+axes[1]+' = '+fmt(b/n)+'　'+fmt(px[b*n+a])+' e/Å³'
    }
    return
  }
  let tracks=[],xticks=[],xlabel='',ylabel='',reference=null,vertical=false
  if(kind==='phonon'){
    const path=r.dispersion
    xticks=path.filter(x=>x.label).map(x=>[x.distance,x.label])
    for(let i=0;i<6;i++)tracks.push({s:i<3?0:1,points:path.map(x=>[x.distance,x.frequencies[i]*r.scale])})
    reference=0;ylabel='ν ('+r.unit+')'
  }else if(kind==='band'){
    const path=r.dispersion
    xticks=path.filter(x=>x.label).map(x=>[x.distance,x.label])
    for(let s=0;s<(r.p.spin?2:1);s++)for(let i=0;i<r.nb;i++)
      tracks.push({s,points:path.map(x=>[x.distance,x.energies[s][i]-r.step.mu])})
    reference=0;ylabel='E − μ (eV)'
  }else if(kind==='dos'){
    const values=dos(r,props.sigma)
    tracks=[{s:0,points:values.map(x=>[x[0],x[1]])}]
    if(r.p.spin)tracks.push({s:1,points:values.map(x=>[x[0],-x[2]])})
    vertical=true;reference=0;ylabel='DOS (eV⁻¹)';xlabel='E − μ (eV)'
  }else if(kind==='volume'){
    const min=Math.min(...rows.map(x=>x.step.free))
    tracks=[{s:0,points:rows.map(x=>[x.volume,x.step.free-min])}]
    xlabel='V (Å³)';ylabel='ΔF (eV)'
  }else{
    const residual=kind==='residual'
    const min=Math.min(...history.map(x=>x.free))
    tracks=[{s:0,points:history.map(x=>[x.it,residual?Math.log10(Math.max(1e-15,x.residual)):x.free-min])}]
    xlabel='SCF';ylabel=residual?'log₁₀ R':'ΔF (eV)'
  }
  const L=61,R=W-24,T=50,B=H-42,U=tracks.flatMap(t=>t.points)
  const xs=U.map(x=>x[0]),ys=U.map(x=>x[1])
  const lo=Math.min(...xs),hi=Math.max(...xs)===lo?lo+1:Math.max(...xs)
  const min=Math.min(...ys),max=Math.max(...ys)
  const pad=Math.max((max-min)*.06,1e-6)
  const X=x=>L+(x-lo)/(hi-lo)*(R-L),Y=y=>B-(B-T)*(y-min+pad)/(max-min+2*pad)
  text(ylabel,9,T-11,'left')
  for(let i=0;i<=4;i++){
    const v=min+(max-min)*i/4
    segment(L,Y(v),R,Y(v));text(fmt(v),L-7,Y(v)+4,'right')
    if(min===max)break
  }
  if(!xticks.length){
    for(let i=0;i<=4;i++){
      const t=lo+i*(hi-lo)/4
      if(xlabel==='SCF'&&i>0&&Math.round(t)===xticks.at(-1)[0])continue
      const v=xlabel==='SCF'?Math.round(t):t
      xticks.push([v,fmt(v)])
    }
  }
  for(const [x,label] of xticks){
    segment(X(x),B,X(x),T);text(label,X(x),B+17)
  }
  text(xlabel,(L+R)/2,H-4)
  if(reference!==null){
    ctx.setLineDash([4,4])
    if(vertical)segment(X(0),T,X(0),B,ink)
    else segment(L,Y(0),R,Y(0),ink)
    ctx.setLineDash([])
  }
  for(const {points,s} of tracks){
    ctx.strokeStyle=ctx.fillStyle=palette[s];ctx.lineWidth=1.65;ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(X(x),Y(y))
    ctx.stroke()
    if(['volume','residual','energy'].includes(kind))for(const [x,y] of points){
      ctx.beginPath();ctx.arc(X(x),Y(y),3,0,Math.PI*2);ctx.fill()
    }
  }
  if(kind!=='phonon'&&tracks.some(t=>t.s===1)){
    text('↑',R-38,20,'right',palette[0]);text('↓',R-8,20,'right',palette[1])
  }
  probe=(x,y)=>{
    let best=Infinity,label=''
    for(const {points,s} of tracks)for(const [a,b] of points){
      const d=(X(a)-x)**2+(Y(b)-y)**2
      if(d<best){
        best=d;label=(kind==='phonon'?'':tracks.some(t=>t.s===1)?(s?'↓ ':'↑ '):'')+(xlabel||(kind==='phonon'?'q':'k'))+' = '+fmt(a)+'　'+ylabel+' = '+fmt(b)
      }
    }
    return label
  }
}
function save(){
  canvas.value.toBlob(blob=>{
    if(!blob)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download='dft-'+props.r.p.material+'-'+(props.kind==='phonon'?'PBEsol':props.r.p.xc)+'-'+props.kind+'.png'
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
defineExpose({save})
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
