<script setup>
import {downloadResult} from '../measure.mjs'
import { onMounted, onBeforeUnmount, ref, watch, computed } from 'vue'
import { useData } from 'vitepress'
const props=defineProps({result:Object, title:String})
const {isDark}=useData()
const canvas=ref(), focus=ref(null), point=ref(null), drag=ref(null)
const showCalc=ref(true),showBackground=ref(true),showMarks=ref(true),showGold=ref(true)
const bounds=computed(()=>focus.value??[props.result.x[0],props.result.x.at(-1)])
const left=62, right=18
let observer
function range(center){
  const {x}=props.result
  const a=Math.max(x[0],Math.min(x.at(-1)-2,center-1))
  focus.value=[a,a+2]
  point.value=null
}
function reset(){point.value=null;drag.value=null;focus.value=null}
function position(e){
  const rect=canvas.value.getBoundingClientRect()
  const [lo,hi]=bounds.value
  return lo+(hi-lo)*Math.min(1,Math.max(0,(e.clientX-rect.left-left)/(rect.width-left-right)))
}
function read(e){
  const {x}=props.result
  const t=position(e)
  let a=0,b=x.length-1
  while(b-a>1){const mid=(a+b)>>1;if(x[mid]<t)a=mid;else b=mid}
  point.value=t-x[a]<x[b]-t?a:b
}
function begin(e){
  if(e.button||!e.isPrimary)return
  canvas.value.setPointerCapture(e.pointerId)
  read(e)
  drag.value=position(e)
}
function end(e){
  if(drag.value==null)return
  const t=position(e),d=drag.value
  if(Math.abs(t-d)>.12 && Math.abs(t-d)>(bounds.value[1]-bounds.value[0])*.018){
    focus.value=[Math.min(t,d),Math.max(t,d)]
    point.value=null
  } else read(e)
  drag.value=null
}
function paint(){
  const el=canvas.value
  if(!el||!el.clientWidth)return
  const w=el.clientWidth,h=el.clientHeight,en=document.documentElement.lang==='en'
  el.width=w*2;el.height=h*2
  const ctx=el.getContext('2d')
  ctx.scale(2,2)
  const [bg,fg,grid,fit,diff,base]=isDark.value?
    ['#1b1c25','#e8eef8','#414451','#67cadd','#ffae78','#c3a2ff']:
    ['#fff','#20334b','#dfe4ee','#00738a','#b24208','#7952ba']
  const {x,y,calc,background,diff:res,ticks,calibrant}=props.result
  const gold=isDark.value?'#ffcf62':'#946205'
  const [lo,hi]=bounds.value
  let first=0,last=x.length-1
  while(x[first]<lo)first++
  while(x[last]>hi)last--
  const max=(a)=>Math.max(...a.slice(first,last+1).map(Math.abs))
  const ymax=Math.max(1,max(y),max(calc),max(background))*1.06
  const ymin=Math.min(0,...y.slice(first,last+1),...calc.slice(first,last+1),...background.slice(first,last+1))
  const limit=Math.max(max(res)*1.08,1)
  const bottom=h-(calibrant?194:176), mid=h-97
  const X=t=>left+(w-left-right)*(t-lo)/(hi-lo)
  const Y=v=>bottom-(v-ymin)*(bottom-45)/(ymax-ymin)
  const D=v=>mid-42*v/limit
  function line(x1,y1,x2,y2,c,width=1){
    ctx.beginPath();ctx.lineWidth=width;ctx.strokeStyle=c
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
  }
  function label(str,x,y,align='left',color=fg){
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(str,x,y)
  }
  const fmt=v=>Math.abs(v)>=1e4?(v/1000).toFixed(1)+'k':Number(v.toPrecision(3)).toString()
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
  ctx.font='12px system-ui'
  label(props.title,8,18)
  label(en?'Intensity':'強度',8,37)
  label(en?'○ Obs.':'○ 実測',left,37)
  if(showCalc.value)label(en?'━ Calc.':'━ 計算',left+58,37,'left',fit)
  if(showBackground.value)label(en?'┄ Bkg.':'┄ 背景',left+118,37,'left',base)
  for(let i=0;i<=4;i++){
    const v=ymin+(ymax-ymin)*i/4
    line(left,Y(v),w-right,Y(v),grid);label(fmt(v),left-7,Y(v)+4,'right')
  }
  for(const v of [-limit,0,limit]){
    line(left,D(v),w-right,D(v),grid);label(fmt(v),left-7,D(v)+4,'right')
  }
  label(en?'Observed − calculated':'差（実測 − 計算）',left,mid-50,'left',diff)
  const dx=(hi-lo)/(w<500?4:8), unit=10**Math.floor(Math.log10(dx))
  const step=[1,2,2.5,5,10].find(v=>v*unit>=dx)*unit
  for(let v=Math.ceil(lo/step)*step;v<=hi+1e-8;v+=step){
    line(X(v),45,X(v),mid+42,grid);label(+v.toFixed(4),X(v),h-34,'center')
  }
  label(en?'2θ (°)':'回折角 2θ (°)',(left+w-right)/2,h-9,'center')
  if(showMarks.value){
    label(calibrant?(en?'Sample':'試料'):'Kα₁',left-7,bottom+16,'right',base)
    if(calibrant)label('Au',left-7,bottom+33,'right',gold)
    for(const {angle,phase} of ticks)if(angle>=lo&&angle<=hi){
      const aux=phase==='Au', top=bottom+(aux?23:6)
      line(X(angle),top,X(angle),top+12,aux?gold:base,calibrant?2:1)
    }
  }
  function curve(a,scale,c,width){
    ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=width
    for(let i=first;i<=last;i++)ctx.lineTo(X(x[i]),scale(a[i]))
    ctx.stroke()
  }
  if(showBackground.value){ctx.setLineDash([5,4]);curve(background,Y,base,1.5);ctx.setLineDash([])}
  ctx.strokeStyle=fg;ctx.lineWidth=.9
  const radius=last-first>w?1.05:2.45
  for(let i=first;i<=last;i++){
    ctx.beginPath();ctx.arc(X(x[i]),Y(y[i]),radius,0,2*Math.PI);ctx.stroke()
  }
  if(calibrant&&showGold.value){
    label('┄ Au',w-7,w<280?18:37,'right',gold)
    ctx.setLineDash([3,3]);curve(calibrant,Y,gold,1.4);ctx.setLineDash([])
  }
  if(showCalc.value)curve(calc,Y,fit,1.85)
  curve(res,D,diff,1.4)
  if(point.value!=null){
    const a=X(x[point.value])
    line(a,45,a,mid+42,fg)
    if(drag.value!=null){
      ctx.fillStyle=fit+'28'
      ctx.fillRect(X(drag.value),45,a-X(drag.value),mid-3)
    }
  }
}
function png(){
  point.value=null
  paint()
  const a=document.createElement('a')
  a.href=canvas.value.toDataURL('image/png')
  a.download='rietveld-'+props.title+'.png'
  downloadResult(a)
}
onMounted(()=>{observer=new ResizeObserver(paint);observer.observe(canvas.value);paint()})
onBeforeUnmount(()=>observer?.disconnect())
watch(()=>props.result,()=>{reset();paint()},{flush:'post'})
watch([showCalc,showBackground,showMarks,showGold,focus,isDark,point,drag],paint,{flush:'post'})
defineExpose({range,png})
</script>

<template>
  <div class="overlay-options" role="group" aria-label="回折図に重ねる項目" data-playback>
    <b>実測に重ねる</b>
    <label class="plot-check"><input type="checkbox" v-model="showCalc">計算</label>
    <label class="plot-check"><input type="checkbox" v-model="showBackground">背景</label>
    <label class="plot-check"><input type="checkbox" v-model="showMarks">反射位置</label>
    <label class="plot-check" v-if="result.calibrant"><input type="checkbox" v-model="showGold">Au</label>
  </div>
  <p v-if="!showCalc||!showBackground||!showGold" class="read">下段の差曲線は、実測から背景を含む全計算強度を引いた値です。</p>
  <div class="zoom">
    <span>{{bounds[0].toFixed(2)}}–{{bounds[1].toFixed(2)}}°</span>
    <button @click="range((bounds[0]+bounds[1])/2)">中央を拡大</button>
    <button @click="reset">全範囲</button>
  </div>
  <canvas ref="canvas" role="img" :aria-label="title+' の実測と計算、反射位置、差曲線。数値はCSVから取得できます。'"
    @pointerdown="begin" @pointermove="read" @pointerup="end" @pointercancel="drag=null"/>
  <div class="read">
    <template v-if="point!=null">{{result.x[point].toFixed(4)}}°　実測 {{result.y[point]}}　計算 {{result.calc[point].toFixed(1)}}　差 {{result.diff[point].toFixed(1)}}</template>
    <template v-else>タップで数値を表示し、横にドラッグすると拡大します。</template>
  </div>
</template>
<style scoped>
.overlay-options{display:flex;flex-wrap:wrap;gap:0 14px;align-items:center;font-size:14px}
canvas{display:block;width:100%;height:440px;touch-action:pan-y;cursor:crosshair;border-radius:10px}
.zoom,.read{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px;line-height:1.6;font-variant-numeric:tabular-nums;margin:8px 0}
.zoom span{margin-right:auto}
.zoom button{color:var(--accent);padding:6px 10px;background:var(--vp-c-brand-soft);border-radius:8px;font-weight:600}
.read{min-height:25px}
@media(max-width:540px){canvas{height:400px}.read{min-height:44px}.zoom button{padding:6px}}
</style>
