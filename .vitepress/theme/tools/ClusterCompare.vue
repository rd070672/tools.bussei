<script setup>
import {computed,ref,onBeforeUnmount,watch} from 'vue'
import {colors} from './gst/render.mjs'
const props=defineProps({model:Object,cut:Number})
const angle=ref(-.38),tilt=ref(.38),mode=ref('両端'),frame=ref(0)
const length=(a,b)=>Math.hypot(...a.map((x,d)=>x-b[d]))
const bonds=computed(()=>{
  const [a,b]=props.model.positions,edges=[]
  for(let i=0;i<a.length;i++)for(let j=0;j<i;j++){
    const from=length(a[i],a[j]),to=length(b[i],b[j])
    if(Math.min(from,to)<=props.cut)edges.push({i,j,from,to,type:from>props.cut?'生成':to>props.cut?'消失':''})
  }
  return edges
})
const changes=computed(()=>bonds.value.filter(e=>e.type))
const label=i=>props.model.members[i].el+' #'+props.model.members[i].key
const projected=computed(()=>{
  const {positions,members}=props.model
  const scale=92/Math.max(1,...positions.flat().map(r=>Math.hypot(...r)))
  const c=Math.cos(angle.value),s=Math.sin(angle.value),u=Math.cos(tilt.value),v=Math.sin(tilt.value)
  return positions.map(points=>points.map(([x,y,z],i)=>({
    x:124+scale*(x*c-y*s),y:118-scale*(z*u+(x*s+y*c)*v),i,el:members[i].el
  })))
})
const panels=computed(()=>{
  const [a,b]=projected.value
  if(mode.value==='両端')return [a,b]
  if(mode.value==='変位')return [b]
  return [a.map((p,i)=>({...p,x:p.x+(b[i].x-p.x)*frame.value,y:p.y+(b[i].y-p.y)*frame.value}))]
})
let drag,timer
const playing=ref(false)
function move(e){
  if(!drag)return
  angle.value+=(e.clientX-drag[0])*.013;tilt.value+=(e.clientY-drag[1])*.013
  drag=[e.clientX,e.clientY]
}
function pause(){clearInterval(timer);playing.value=false}
function play(){
  if(playing.value)return pause()
  playing.value=true
  timer=setInterval(()=>frame.value=frame.value>=1?0:Math.min(1,frame.value+.015),40)
}
watch([mode,()=>props.model],()=>{pause();frame.value=0})
onBeforeUnmount(pause)
</script>
<template>
 <div class="compare">
  <div class="row">
   <button v-for="s in ['両端','変位','補間']" :key="s" class="action" :aria-pressed="mode===s" @click="mode=s">{{s}}</button>
   <template v-if="mode==='補間'">
    <button class="action" @click="play">{{playing?'停止':'再生'}}</button>
    <input type="range" min="0" max="1" step=".005" v-model.number="frame" aria-label="補間位置" @input="pause">
   </template>
  </div>
  <div class="pair">
   <svg v-for="(points,k) in panels" :key="k" viewBox="0 0 248 236"
    @pointerdown="drag=[$event.clientX,$event.clientY];$event.currentTarget.setPointerCapture($event.pointerId)"
    @pointermove="move" @lostpointercapture="drag=null">
    <text x="8" y="16">{{mode==='両端'?(k?'終状態':'初状態'):mode==='変位'?'初 → 終':Math.round(100*frame)+'%'}}</text>
    <template v-for="e in bonds" :key="e.i+'-'+e.j">
     <line v-if="mode!=='両端'||(k?e.to:e.from)<=cut" :x1="points[e.i].x" :y1="points[e.i].y" :x2="points[e.j].x" :y2="points[e.j].y"
      :stroke="e.type==='生成'?'#38de97':e.type?'#ff736e':'#698098'" :stroke-width="e.type?3:1.4"/>
    </template>
    <g v-for="p in points" :key="p.i">
     <title>{{label(p.i)}}</title>
     <template v-if="mode==='変位'">
      <circle :cx="projected[0][p.i].x" :cy="projected[0][p.i].y" r="5" stroke="white" fill="none"/>
      <line :x1="projected[0][p.i].x" :y1="projected[0][p.i].y" :x2="p.x" :y2="p.y" stroke="#fff" stroke-width="2"/>
     </template>
     <circle :cx="p.x" :cy="p.y" :r="p.i?5:7" :fill="colors[p.el]||'#f0d67b'" :stroke="model.mobile[p.i]?'none':'white'" stroke-width="2"/>
     <text v-if="points.length<=24" :x="p.x+6" :y="p.y-5">{{model.members[p.i].key}}</text>
    </g>
   </svg>
  </div>
  <p class="minor">ドラッグで回転 · 緑は生成、赤は消失 · {{cut}} Å 以下を結合と仮定。{{mode==='変位'?'白丸が始点、色付きが終点。':mode==='補間'?'直線補間です。':'白縁は固定原子です。'}}</p>
  <details :open="changes.length>0&&changes.length<=6"><summary>結合の変化 {{changes.length}} 件</summary>
   <div class="changes"><div v-for="e in changes" :key="e.i+'-'+e.j">{{e.type}}　{{label(e.i)}} – {{label(e.j)}}　{{e.from.toFixed(3)}} → {{e.to.toFixed(3)}} Å</div></div>
  </details>
  <details><summary>中心距離と変位（Å）</summary>
   <div class="changes"><div v-for="(a,i) in model.members" :key="a.key">{{label(i)}}　{{a.distance.toFixed(2)}} → {{length(model.positions[1][i],model.positions[1][0]).toFixed(2)}}　{{model.mobile[i]?'変位 '+length(a.start,model.positions[1][i]).toFixed(3):'固定'}}</div></div>
  </details>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.pair{display:flex;gap:4px;margin:10px 0}
svg{flex:1;min-width:0;max-height:340px;background:#152436;border-radius:8px;touch-action:none;cursor:grab}
text{font-size:10px;fill:white;user-select:none}
.changes{font-size:13px;max-height:180px;overflow:auto}
</style>
