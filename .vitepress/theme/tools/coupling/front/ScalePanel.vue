<script setup>
import {downloadResult} from '../../../measure.mjs'
import {computed,ref,reactive,watch,onMounted} from 'vue'
import {plan} from './settings.mjs'
import {lattice,derived} from './phase.mjs'
import {palette,bounds,drawAtoms,drawField} from './draw.mjs'
import {atomFields,pfFields,layers,fmt} from './labels.mjs'
import Plot from './Plot.vue'

const props=defineProps({tracked:Object,md:Boolean,p:Object,row:Object,initial:Float32Array,expanded:Boolean})
defineEmits(['expand'])
const md=props.md
const fields=md?atomFields:pfFields,channel=ref(md?'q':'phi')
const data=computed(()=>props.row.snapshot),meta=computed(()=>plan(props.p))
const canvas=ref(),contour=ref(true),axis=ref(0),section=ref(1)
const focus=ref(-1),probe=ref(0)
const start=()=>({yaw:.24,pitch:-.32,zoom:1,radius:26,slice:100,cut:50})
const view=reactive(start())
function reset(){
  Object.assign(view,start())
  focus.value=-1
  probe.value=Math.floor(props.p.n/2)*props.p.n+Math.floor(props.p.n/2)
}
watch(()=>props.p,reset,{immediate:true})
watch(()=>props.tracked,v=>{focus.value=v?.id??-1})
const grid=computed(()=>md?null:lattice(props.p))
const values=computed(()=>md?data.value.atoms[channel.value]:derived(props.p,{...data.value,initial:props.initial,stats:props.row.stats},channel.value,grid.value))
const colors=computed(()=>palette(channel.value))
const limits=computed(()=>bounds(values.value,channel.value))
const gradient=computed(()=>'linear-gradient(90deg,'+[0,64,128,192,255].map(i=>'rgb('+colors.value[i].join(',')+')').join(',')+')')
let hits=[],drag
function paint(){
  if(!canvas.value)return
  if(md)hits=drawAtoms(canvas.value,props.p,data.value.atoms,values.value,limits.value,colors.value,view,focus.value)
  else drawField(canvas.value,props.p,data.value.phi,values.value,limits.value,colors.value,contour.value,probe.value,axis.value)
}
onMounted(paint)
watch([values,view,focus,probe,contour,axis],paint,{flush:'post'})
function pos(e){
  const b=canvas.value.getBoundingClientRect()
  return [(e.clientX-b.left)*1000/b.width,(e.clientY-b.top)*760/b.height]
}
function down(e){
  const [x,y]=pos(e)
  canvas.value.setPointerCapture(e.pointerId)
  drag={x,y,yaw:view.yaw,pitch:view.pitch}
  if(!md)move(e)
}
function move(e){
  if(!drag)return
  const [x,y]=pos(e)
  if(md){
    view.yaw=drag.yaw+(x-drag.x)/175
    view.pitch=drag.pitch+(y-drag.y)/175
  }else{
    const n=props.p.n
    const at=x=>Math.min(n-1,Math.max(0,Math.floor(n*x/710)))
    probe.value=at(x-145)+n*at(y-25)
  }
}
function up(e){
  const [x,y]=pos(e)
  if(md&&drag&&Math.hypot(x-drag.x,y-drag.y)<7)
    focus.value=hits.findLast(a=>Math.hypot(a.x-x,a.y-y)<=a.size+3)?.i??-1
  drag=null
}
const center=computed(()=>{
  const {p}=props,n=p.n
  return [(probe.value%n+.5)*p.length/n,(Math.floor(probe.value/n)+.5)*p.length/n]
})
const line=computed(()=>{
  const {n,length,bins,rdfBins,rdfMax}=props.p
  if(md) {
    const radial=section.value===5,size=radial?rdfBins:bins,L=radial?rdfMax:meta.value.box[2]
    return {x:Array.from({length:size},(_,i)=>(i+.5)*L/size),y:radial?data.value.rdf:
      Array.from(data.value.profile[section.value],(v,i)=>data.value.profile[0][i]?v:null),
      label:layers[section.value],axis:radial?'r (Å)':'Z (Å)',index:radial||focus.value<0?0:
      Math.floor((data.value.atoms.r[3*focus.value+2]/L%1+1)%1*size)}
  }
  return {x:Array.from({length:n},(_,i)=>(i+.5)*length/n),
    y:Array.from({length:n},(_,i)=>values.value[axis.value?i*n+probe.value%n:Math.floor(probe.value/n)*n+i]),
    label:fields[channel.value],axis:axis.value?'Y (nm)':'X (nm)',index:axis.value?Math.floor(probe.value/n):probe.value%n}
})
function pick(i){
  if(md)return
  const n=props.p.n
  probe.value=axis.value?i*n+probe.value%n:Math.floor(probe.value/n)*n+i
}
function image(){
  const a=document.createElement('a')
  a.download=props.p.metal+'-'+channel.value+'-'+props.row.stats.index+'.png'
  a.href=canvas.value.toDataURL()
  downloadResult(a)
}
</script>

<template>
  <section class="scale" :class="{wide:expanded}">
    <header>
      <div><b :class="{pf:!md}">{{md?'MD':'PF'}}</b><h2>{{md?'原子配置':'凝固組織'}}</h2></div>
      <button @click="image">PNG ↓</button>
      <button @click="$emit('expand')">{{expanded?'並列表示':'拡大'}}</button>
    </header>
    <div class="top">
      <select v-model="channel" :aria-label="md?'原子の着色':'表示する場'">
        <option v-for="([label,unit],key) in fields" :key="key" :value="key">{{label}} {{unit}}</option>
      </select>
      <small v-if="md">{{meta.box.map(x=>(x/10).toFixed(2)).join(' × ')}} nm</small>
      <small v-else>{{p.length}} × {{p.length}} nm · Δx {{fmt(meta.h)}} nm</small>
    </div>
    <div class="motion">
      <span v-if="md"><span>MD 一界面の推定移動量</span> <b>{{fmt(row.stats.mdShift)}} nm</b></span>
      <span v-else><span>PF 平均法線移動量</span> <b class="pf">{{fmt(row.stats.pfShift)}} nm</b></span>
      <span>{{md?'Q':'⟨φ⟩'}} {{fmt(md?row.stats.Q:row.stats.solid)}}</span>
    </div>
    <canvas ref="canvas" width="1000" height="760" :aria-label="fields[channel][0]" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag=null"></canvas>
    <div class="scale-key">{{fmt(limits[0])}} <i :style="{background:gradient}"></i> {{fmt(limits[1])}} {{fields[channel][1]}}</div>
    <div class="controls" v-if="md">
      <button @click="reset">視点を戻す</button>
      <button @click="view.yaw=view.pitch=0">XZ</button>
      <button @click="view.yaw=Math.PI/2;view.pitch=0">XY</button>
      <button @click="view.pitch=Math.PI/2;view.yaw=0">YZ</button>
      <button @click="view.zoom=Math.max(.5,view.zoom/1.2)" aria-label="縮小">−</button>
      <button @click="view.zoom=Math.min(6,view.zoom*1.2)" aria-label="拡大">＋</button>
    </div>
    <div class="controls" v-else>
      <label><input type="checkbox" v-model="contour"> φ = 0.5</label>
      <button :aria-pressed="!axis" @click="axis=0">X 断面</button>
      <button :aria-pressed="!!axis" @click="axis=1">Y 断面</button>
      <button @click="reset">中央</button>
    </div>
    <div class="probe" v-if="md">
      <template v-if="focus>=0">
        #{{focus+1}} · Q {{fmt(data.atoms.q[focus])}} · CN {{data.atoms.cn[focus]}} · {{fmt(data.atoms.U[focus])}} eV · Δr {{fmt(data.atoms.disp[focus])}} Å
        <br>{{fields[channel][0]}} {{fmt(values[focus])}} {{fields[channel][1]}}
      </template>
      <span v-else>ドラッグで回転、原子をクリックして局所状態を表示します。</span>
    </div>
    <div class="probe" v-else>
      ({{center.map(fmt).join(', ')}}) nm · φ {{fmt(data.phi[probe])}} · {{fmt(data.T[probe])}} K<br>
      {{fields[channel][0]}} {{fmt(values[probe])}} {{fields[channel][1]}}
    </div>
    <details v-if="md">
      <summary>原子半径と Y 方向の切断面</summary>
      <label>描画半径 / 格子定数 {{view.radius}}% <input type="range" min="5" max="46" v-model.number="view.radius"></label>
      <label>スライスの厚さ {{view.slice}}% <input type="range" min="1" max="100" v-model.number="view.slice"></label>
      <label>スライスの中心 {{view.cut}}% <input type="range" min="0" max="100" v-model.number="view.cut"></label>
    </details>
    <details v-else>
      <summary>断面位置と界面の読み方</summary>
      <p>組織図の点を動かすと、破線上の分布を下図に表示します。白い実線は φ = 0.5 の境界です。左上を原点とし、下向きが Y 正方向です。</p>
    </details>
    <div class="profile">
      <select v-if="md" v-model="section" aria-label="MD 解析項目">
        <option v-for="([title],i) in layers" :key="i" :value="i">{{title}}</option>
      </select>
      <div v-else class="cross"><span>断面位置</span>
        <input type="range" aria-label="断面位置" :min="0" :max="p.n-1" :value="axis?probe%p.n:Math.floor(probe/p.n)"
         @input="probe=axis?Math.floor(probe/p.n)*p.n+Number($event.target.value):probe%p.n+p.n*Number($event.target.value)">
      </div>
      <Plot :x="line.x" :y="line.y" :title="line.label[0]" :unit="line.label[1]" :axis="line.axis" :selected="line.index" @pick="pick" :color="md?'':'#0c9b95'"/>
    </div>
  </section>
</template>
<style scoped>
.motion{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;font-size:13px;margin:0 0 9px}
.scale{padding:18px;min-width:0;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:14px}
.wide{grid-column:1/-1;max-width:1000px;width:100%;margin:auto}
header,header div,.top,.scale-key,.controls,.cross,label{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
header div{margin-right:auto}
h2{font-size:18px;font-weight:650}
b{font:650 15px var(--vp-font-family-mono);color:var(--accent)}
b.pf{color:#109d93}
button{font-size:13px;color:var(--vp-c-text-2);border:1px solid var(--line);border-radius:7px;padding:4px 10px;min-height:32px}
button:hover,button[aria-pressed=true]{color:var(--accent);background:var(--vp-c-brand-soft)}
.top{justify-content:space-between;margin:12px 0}
select{appearance:auto;padding:7px 8px;border:1px solid var(--vp-c-border);background:var(--vp-c-bg);border-radius:7px;font-size:14px;min-width:0;max-width:100%;height:38px}
small,.scale-key{font-size:12px;color:var(--muted)}
canvas{width:100%;display:block;aspect-ratio:1000/760;touch-action:none;border-radius:9px;cursor:crosshair}
.scale-key{margin:7px 0 12px;font-variant-numeric:tabular-nums}
i{height:7px;border-radius:5px;flex:1}
.controls{min-height:38px;gap:6px}
.probe,.controls,details,.cross{font-size:13px;color:var(--muted);line-height:1.65}
.probe{min-height:49px;padding:5px 0;font-variant-numeric:tabular-nums}
details{margin:4px 0 12px}
summary{cursor:pointer;color:var(--accent)}
label{padding:5px 3px}
input[type=range]{flex:1;min-width:80px}
.profile{border-top:1px solid var(--line);padding-top:14px}
.profile select,.cross{width:100%;margin-bottom:14px;height:38px}
@media(max-width:660px){.scale{padding:12px}button{padding:3px 7px}.top{gap:4px}h2{font-size:16px}}
</style>
