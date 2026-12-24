<script setup>
import {computed,ref} from 'vue'
const props=defineProps({result:Object,index:Number})
const emit=defineEmits(['select'])
const metric=ref('delta')
const start=computed(()=>props.result.rows[0].label)
const graph=computed(()=>{
  const rows=props.result.rows
  const total=metric.value==='energy',offset=total?rows[0].energy:0
  const ys=rows.map(r=>total?r.relative:r[metric.value])
  const lo=Math.min(...ys),span=Math.max(...ys)-lo||1
  const left=total?170:92
  const points=rows.map((r,i)=>({...r,x:left+(546-left)*r.angle/rows.at(-1).angle,y:224-186*(ys[i]-lo)/span}))
  const decimals=Math.max(3,Math.min(11,8-Math.floor(Math.log10(span))))
  const ticks=Array.from({length:5},(_,i)=>{
    const value=lo+i*span/4
    return {y:224-46.5*i,text:total?(offset+value/1e6).toFixed(decimals):Number(value.toPrecision(4))}
  })
  const tight=points.filter(p=>p.label).some((p,i,a)=>i&&p.x-a[i-1].x<80)
  return {points,left,total,ticks,tight}
})
function select(e){
  const box=e.currentTarget.getBoundingClientRect()
  const x=580*(e.clientX-box.left)/box.width
  const dist=graph.value.points.map(p=>Math.abs(p.x-x))
  emit('select',dist.indexOf(Math.min(...dist)))
}
</script>
<template>
 <div class="switch">
  <button v-for="(label,id) in {delta:'異方性 ΔE',relative:start+' 基準',energy:'全エネルギー'}" :key="id" :aria-pressed="metric===id" @click="metric=id">{{label}}</button>
 </div>
 <svg viewBox="0 0 580 294" role="img" aria-label="磁化方向とエネルギー" @pointerdown="select" @pointermove="e=>{if(e.buttons)select(e)}">
  <text x="15" y="21">{{graph.total?'E (eV/cell)':metric==='relative'?'E − E'+start+' (µeV/cell)':'E − Eₘᵢₙ (µeV/cell)'}}</text>
  <g v-for="t in graph.ticks" :key="t.y">
   <line :x1="graph.left" x2="546" :y1="t.y" :y2="t.y"/>
   <text :x="graph.left-9" :y="t.y+5" text-anchor="end" :style="graph.total?'font-size:15px':''">{{t.text}}</text>
  </g>
  <g v-for="(p,i) in graph.points.filter(p=>p.label)" :key="p.angle">
   <line :x1="p.x" :x2="p.x" y1="32" y2="230" stroke-dasharray="4 4"/>
   <text :x="p.x" :y="graph.tight&&i%2?273:249" text-anchor="middle" font-weight="bold">{{p.label}}</text>
   <text v-if="!graph.tight" :x="p.x" y="271" text-anchor="middle">{{p.angle.toFixed(1)}}°</text>
  </g>
  <polyline :points="graph.points.map(p=>[p.x,p.y].join(',')).join(' ')" fill="none" stroke="var(--accent)" stroke-width="3"/>
  <circle v-for="(p,i) in graph.points" :key="i" :cx="p.x" :cy="p.y" :r="index===i?7:graph.points.length>50?2:4.5" :fill="index===i?'#dc3859':'var(--accent)'" stroke="var(--vp-c-bg)" stroke-width="1.5">
   <title>{{p.label||p.angle.toFixed(2)+'°'}} · {{p.energy.toFixed(10)}} eV · ΔE {{p.delta.toFixed(5)}} µeV</title>
  </circle>
 </svg>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.switch{margin:12px 0}
svg{display:block;width:100%;background:var(--vp-c-bg);border-radius:12px;cursor:crosshair;touch-action:pan-y}
text{fill:currentColor;font:16px system-ui;font-variant-numeric:tabular-nums}
line{stroke:var(--vp-c-divider)}
@media(max-width:550px){text{font-size:19px}.switch button{font-size:12px}}
</style>
