<script setup>
import {downloadResult} from '../../../measure.mjs'
import {computed,ref,reactive,onMounted,watch} from 'vue'
import {crystal} from './atoms.mjs'
import {drawAtoms} from '../front/draw.mjs'
import {colors} from '../alloy/view.mjs'
import {fmt} from '../front/labels.mjs'
import Plot from '../front/Plot.vue'
const props=defineProps({p:Object,row:Object,rows:Array})
defineEmits(['expand','pick'])
const {p}=props,{ref:r0,N,L,types}=crystal(p)
const md=true,canvas=ref(),focus=ref(0),channel=ref('delta'),magnify=ref(1)
const view=reactive({yaw:-.44,pitch:.35,zoom:1,slice:100,cut:50,radius:11})
const fields={delta:['原子変位の [111] 成分','Å'],bond:['対の距離','Å'],speed:['速さ','km/s'],F:['力の大きさ','eV/Å'],site:['副格子','A / B']}
function value(frame,i){
 const {r,v,f}=frame,j=3*i,k=j-3*(i%2)
 switch(channel.value){
   case 'bond':return Math.hypot(r[k]-r[k+3],r[k+1]-r[k+4],r[k+2]-r[k+5])
   case 'speed':return 100*Math.hypot(v[j],v[j+1],v[j+2])
   case 'F':return Math.hypot(f[j],f[j+1],f[j+2])
   case 'site':return i%2
   default:return (r[j]-r0[j]+r[j+1]-r0[j+1]+r[j+2]-r0[j+2])/Math.sqrt(3)
 }
}
const values=computed(()=>Float64Array.from(types,(_,i)=>value(props.row.frame,i)))
const scale=computed(()=>colors(values.value,channel.value,channel.value==='delta'?.18:0))
const snapshots=computed(()=>props.rows.filter(r=>r.frame))
let hits=[],drag
function paint(){
 if(!canvas.value)return
 const r=r0.map((x,i)=>x+.125*p.a+(props.row.frame.r[i]-x)*magnify.value)
 hits=drawAtoms(canvas.value,p,{r},values.value,scale.value.limits,scale.value.ramp,view,focus.value,{N,box:[L,L,L],a:p.a,pairs:true})
}
watch([values,view,focus,magnify],paint,{flush:'post'})
onMounted(paint)
function pos(e){
 const b=canvas.value.getBoundingClientRect()
 return [(e.clientX-b.left)*1000/b.width,(e.clientY-b.top)*760/b.height]
}
function down(e){
  const [x,y]=pos(e)
  canvas.value.setPointerCapture(e.pointerId)
  drag={x,y,yaw:view.yaw,pitch:view.pitch}

}
function move(e){
  if(!drag)return
  const [x,y]=pos(e)
  if(md){
    view.yaw=drag.yaw+(x-drag.x)/175
    view.pitch=drag.pitch+(y-drag.y)/175
  }
}
function up(e){
  const [x,y]=pos(e)
  if(md&&drag&&Math.hypot(x-drag.x,y-drag.y)<7)
    focus.value=hits.findLast(a=>Math.hypot(a.x-x,a.y-y)<=a.size+3)?.i??focus.value
  drag=null
}

function png(){
 const a=document.createElement('a')
 a.href=canvas.value.toDataURL();a.download=p.material+'-'+props.row.stats.step+'.png';downloadResult(a)
}
</script>
<template>
 <section class="panel">
  <header><strong>MD</strong><h2>副格子の相対運動</h2>
   <button @click="png">PNG ↓</button><button @click="$emit('expand')">⤢ <span>拡大・復帰</span></button></header>
  <div class="tools"><select v-model="channel" id="atom-color"><option v-for="([name],k) in fields" :key="k" :value="k">{{name}}</option></select>
   <label>変位倍率 <select v-model="magnify"><option v-for="m in [1,2,3,5]" :key="m" :value="m">×{{m}}</option></select></label></div>
  <p>{{N}} atoms · ⟨d⟩ {{fmt(row.stats.bond)}} Å · σ {{fmt(row.stats.sigma)}} Å</p>
  <canvas ref="canvas" width="1000" height="760" aria-label="MD" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag=null"></canvas>
  <div class="legend">{{fmt(scale.limits[0])}} <i :style="{background:scale.gradient}"></i> {{fmt(scale.limits[1])}} {{fields[channel][1]}}</div>
  <div class="tools"><label>拡大率</label><input v-model.number="view.zoom" type="range" min=".5" max="3" step=".05">
   <label>厚み</label><input v-model.number="view.slice" type="range" min="2" max="100"></div>
  <p>ドラッグで回転、クリックで原子を追跡。線は [111] 方向の対です。</p>
  <p>#{{focus+1}} · {{types[focus]===1?'Si':'Ge'}} · {{focus%2?'B':'A'}} · {{fmt(values[focus])}} {{fields[channel][1]}}</p>
  <Plot :x="snapshots.map(r=>r.stats.time)" :y="snapshots.map(r=>value(r.frame,focus))" :selected="snapshots.indexOf(row)" :title="fields[channel][0]" :unit="fields[channel][1]" axis="MD (fs)" color="#0f9996" @pick="$emit('pick',snapshots[$event].stats.step)"/>
 </section>
</template>

<style scoped>
.tools select{max-width:100%;width:auto;flex:1;margin:0;appearance:auto;border:1px solid var(--line);padding:6px;border-radius:7px;background:var(--vp-c-bg)}.tools label select{width:auto}canvas{touch-action:none;cursor:grab}
.panel{padding:16px;min-width:0;border:1px solid var(--line);border-radius:14px;background:var(--vp-c-bg)}
header,.tools,.legend,label{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
header{margin-bottom:12px}
strong{color:var(--accent);font:650 16px var(--vp-font-family-mono)}
h2{font-weight:650;margin-right:auto;font-size:18px}
canvas{display:block;width:100%;border-radius:10px;touch-action:none;cursor:crosshair}
button{border:1px solid var(--line);border-radius:7px;padding:4px 9px;color:var(--vp-c-text-2)}
button[aria-pressed=true],button:hover{background:var(--vp-c-brand-soft);color:var(--accent)}
button,label,p,.legend{font-size:13px}
.tools{margin:10px 0}
input[type=range]{flex:1;width:80px;min-width:50px}
.legend{margin-top:6px;font-variant-numeric:tabular-nums}
i{flex:1;height:8px;border-radius:5px}
p{color:var(--muted)}
.plot{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
@media(max-width:700px){.panel{padding:12px}header,.tools{gap:6px}button{padding:4px 7px}h2{font-size:16px}}
</style>
