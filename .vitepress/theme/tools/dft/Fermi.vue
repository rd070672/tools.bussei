<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref,toRefs,watch,onMounted,onBeforeUnmount} from 'vue'
import {cell} from './crystal.mjs'
import {extent,plane,interpolator,wedge,boundary,contours,planeCSV} from './fermi.mjs'
const props=defineProps({r:Object,en:Boolean})
const {kz,offset,spin,div}=toRefs(props.r.analysis.view.fermi)
const canvas=ref()
const precise=computed(()=>{
  const stored=props.r.analysis.plane
  return stored?.kz===kz.value&&stored.div===div.value?stored.result:null
})
const status=ref(''),busy=ref(false),probe=ref(''),crossing=ref(false)
const limit=computed(()=>extent(props.r.p))
const preview=computed(()=>interpolator(props.r))
const grid=computed(()=>plane(props.r,kz.value,div.value,precise.value,preview.value))
const reduced=computed(()=>Array.isArray(cell(props.r.p).A[0]))
const count=computed(()=>reduced.value?(2*div.value+1)**2:(div.value+1)*(div.value+2)/2)
let worker,theme,resize
function cancel(){
  worker?.terminate();worker=null;busy.value=false;status.value=''
}
function reset(){cancel();probe.value=''}
watch([kz,div],reset,{flush:'sync'})
function refine(){
  reset()
  const {p,density}=props.r.scf||props.r
  const fail=()=>{cancel();status.value=props.en?'Calculation failed. Check the cutoff and empty bands.':'計算できませんでした。カットオフと空バンド数を確認してください。'}
  try{
    const w=new Worker(new URL('./dft.worker.mjs',import.meta.url),{type:'module'})
    worker=w;busy.value=true
    w.onerror=()=>{if(worker===w)fail()}
    w.onmessage=({data:d})=>{
      if(w!==worker)return
      if(d.stage==='error')return fail()
      if(d.stage==='band')status.value='k · '+d.index+' / '+d.count
      if(d.stage==='plane'){
        cancel();props.r.analysis.plane={kz:kz.value,div:div.value,result:d.result}
        status.value='max ‖Hψ − εψ‖ = '+d.result.pathError.toExponential(2)+' eV'
      }
    }
    w.postMessage({p,fixed:{density,route:wedge(p,kz.value,div.value)}})
  }catch{fail()}
}
const enabled=b=>spin.value<0||Math.floor(b/props.r.nb)===spin.value
const nearest=values=>{
  let b=-1,distance=Infinity
  for(let i=0;i<values.length;i++){
    const d=Math.abs(values[i]-offset.value)
    if(enabled(i)&&d<distance){b=i;distance=d}
  }
  return b
}
let locate
function draw(){
  const el=canvas.value,g=grid.value
  if(!el?.clientWidth||!g)return
  const {size:n,limit:l,values}=g,W=el.clientWidth,side=Math.min(W-76,440),H=side+118
  const x0=W/2-side/2+9,y0=60,step=side/(n-1)
  const xy=(i,j)=>[x0+i*step,y0+side-j*step]
  const coord=i=>l*(2*i/(n-1)-1)
  el.width=W*2;el.height=H*2;el.style.height=H+'px'
  const ctx=el.getContext('2d'),css=getComputedStyle(el)
  ctx.scale(2,2);ctx.fillStyle=css.getPropertyValue('--vp-c-bg');ctx.fillRect(0,0,W,H)
  ctx.fillStyle=css.color;ctx.font='12px system-ui';ctx.textAlign='center'
  const r=props.r
  ctx.fillText(r.p.material+' · '+r.p.xc+(g.reduced?'    k₃ = ':'    kz = ')+kz.value.toFixed(2)+'    E − μ = '+offset.value.toFixed(2)+' eV',W/2,17)
  ctx.fillText((g.precise?'NSCF':(r.scf?'NSCF':'SCF')+' · '+r.p.mesh+'³')+'    '+n+' × '+n+(g.reduced?'    [b₁,b₂,b₃]':'    [2π/a]'),W/2,36)
  ctx.save();ctx.beginPath();ctx.rect(x0,y0,side,side);ctx.clip()
  const raster=document.createElement('canvas')
  raster.width=raster.height=n
  const bg=raster.getContext('2d'),pixels=bg.createImageData(n,n)
  for(let m=0;m<values.length;m++){
    const a=values[m],band=nearest(a)
    const w=Math.exp(-Math.abs(a[band]-offset.value)/.22)
    const idx=((n-1-Math.floor(m/n))*n+m%n)*4
    pixels.data.set([13+26*w,27+76*w,54+116*w,255],idx)
  }
  bg.putImageData(pixels,0,0)
  ctx.drawImage(raster,x0-step/2,y0-step/2,side+step,side+step)
  ctx.strokeStyle='#ffffff40';ctx.lineWidth=1;ctx.beginPath()
  ctx.moveTo(x0,y0+side/2);ctx.lineTo(x0+side,y0+side/2)
  ctx.moveTo(x0+side/2,y0);ctx.lineTo(x0+side/2,y0+side);ctx.stroke()
  const poly=g.reduced?[]:boundary(cell(r.p).type,kz.value)
  ctx.beginPath()
  for(const [x,y] of poly)ctx.lineTo(x0+side*(1+x/l)/2,y0+side*(1-y/l)/2)
  ctx.closePath();ctx.setLineDash([5,4]);ctx.strokeStyle='#e9eef8bb';ctx.lineWidth=1.8;ctx.stroke();ctx.setLineDash([])
  let found=false
  for(let i=0;i<values[0].length;i++){
    if(!enabled(i))continue
    const lines=contours(g,i,offset.value)
    if(!lines.length)continue
    found=true
    ctx.strokeStyle=i<r.nb?'#5cfde3':'#ffad64'
    ctx.lineWidth=2.2;ctx.beginPath()
    for(const [a,b] of lines){ctx.moveTo(...xy(...a));ctx.lineTo(...xy(...b))}
    ctx.stroke()
  }
  crossing.value=found
  ctx.restore()
  for(let i=0;i<=4;i++){
    const t=Number((l*(i/2-1)).toFixed(2))
    ctx.textAlign='center';ctx.fillText(t,x0+side*i/4,y0+side+17)
    ctx.textAlign='right';ctx.fillText(t,x0-6,y0+side-side*i/4+4)
  }
  ctx.textAlign='center';ctx.fillText(g.reduced?'k₁':'kₓ',x0+side/2,H-14);ctx.fillText(g.reduced?'k₂':'kᵧ',x0-22,y0-6)
  locate=(x,y)=>{
    const i=Math.round((x-x0)/step),j=Math.round((y0+side-y)/step)
    if(i<0||i>=n||j<0||j>=n)return ''
    const a=values[j*n+i],b=nearest(a)
    return 'k = ('+[i,j].map(v=>coord(v).toFixed(3)).join(', ')+')  '+(r.p.spin?(b<r.nb?'↑':'↓'):'')+' #'+(b%r.nb+1)+'   E − μ = '+a[b].toFixed(4)+' eV'
  }
}
function save(){
  if(!grid.value)return
  const a=document.createElement('a')
  a.download=props.r.p.material+'-kz-'+kz.value+'.png';a.href=canvas.value.toDataURL();downloadResult(a)
}
function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([planeCSV(grid.value,props.r.nb)],{type:'text/csv'}))
  a.download=props.r.p.material+'-kz-'+kz.value+'.csv';downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
onMounted(()=>{
  resize=new ResizeObserver(draw);resize.observe(canvas.value.parentElement)
  theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  window.addEventListener('pagehide',cancel);draw()
})
watch([grid,spin,offset],()=>{probe.value='';draw()},{flush:'post'})
onBeforeUnmount(()=>{reset();resize?.disconnect();theme?.disconnect();window.removeEventListener('pagehide',cancel)})
defineExpose({busy,save,download,table:()=>planeCSV(grid.value,props.r.nb),hasGrid:computed(()=>!!grid.value)})
</script>
<template>
  <div class="plane">
    <div class="settings">
      <label>{{reduced?'k₃':'kz'}} = {{kz.toFixed(2)}} {{reduced?'':'× 2π/a'}}<input type="range" :min="-limit" :max="limit" step="0.01" v-model.number="kz"></label>
      <label>E − μ = {{offset.toFixed(2)}} eV<input type="range" min="-3" max="3" step=".01" v-model.number="offset"></label>
      <label v-if="r.p.spin">スピン<select v-model="spin"><option :value="-1">↑ + ↓</option><option :value="0">↑</option><option :value="1">↓</option></select></label>
    </div>
    <div class="buttons">
      <button class="action" @click="kz=0">{{reduced?'k₃':'kz'}} = 0</button>
      <button class="action" @click="offset=0">E = μ</button>
      <select aria-label="kx × ky" v-model="div"><option v-for="v in [4,6,10,16]" :key="v" :value="v">{{2*v+1}} × {{2*v+1}}</option></select>
      <button class="action" :disabled="busy" @click="refine">断面の固有値を計算</button>
      <button v-if="busy" class="action" @click="cancel">停止</button>
    </div>
    <p class="hint"><span>断面の計算点数</span> {{count}} · {{precise?'断面上の固有値（NSCF）':preview?'選択中のk点から補間':'断面の計算が必要です。'}}</p>
    <p role="status">{{status}}</p>
    <p v-if="precise?.pathError>.001" class="problem">断面上の一部の固有値に大きな残差があります。</p>
    <canvas v-show="grid" ref="canvas" role="img" aria-label="kx – ky" @pointermove="probe=locate?.($event.offsetX,$event.offsetY)" @pointerdown="probe=locate?.($event.offsetX,$event.offsetY)"/>
    <div v-if="grid" class="legend"><span v-if="r.p.spin"><b>● ↑</b>　<strong>● ↓</strong>　</span>{{probe}}</div>
    <p v-if="grid&&!crossing" class="hint">この断面とエネルギーでは、標本点の間に交差が見つかりません。</p>
    <p v-if="reduced" class="hint">逆格子の分率座標で表示します。実線は指定エネルギーの等高線です。</p>
    <p v-else class="hint">実線は指定エネルギーの等高線、破線は第一ブリルアンゾーンの境界です。明るい部分ほど近くに固有値があります。kz を動かすと補間表示に戻ります。</p>
    <p class="hint">粗い格子では交差を見落とす場合があります。断面の再計算では電子密度と化学ポテンシャルを固定します。磁性材料や高密度の格子では数分以上かかることがあります。</p>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.settings,.buttons{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;margin-bottom:8px}
.settings label{flex:1;min-width:125px}
input[type=range]{padding:0;accent-color:var(--accent)}
.buttons select{width:115px;height:36px}
canvas{display:block;width:100%;cursor:crosshair}
.hint{margin-top:7px}
.legend{min-height:24px;text-align:center;font-size:13px}
.legend span{background:#0d1b36;padding:4px 8px;border-radius:8px}
b{color:#5cfde3}strong{color:#ffad64}
</style>
