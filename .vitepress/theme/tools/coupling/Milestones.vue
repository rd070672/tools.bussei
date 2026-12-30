<script setup>
import {computed} from 'vue'
import {milestones,transfer} from './milestones.mjs'
const props=defineProps({id:String,p:Object,rows:Array,index:Number,calc:Object})
const emit=defineEmits(['pick'])
const data=computed(()=>milestones(props.id,props.rows,props.p))
const fmt=x=>Math.abs(x)<1e-12?'0':Number(x.toPrecision(4)).toString()
function seek(event,points){
 const box=event.currentTarget.getBoundingClientRect()
 const x=100*(event.clientX-box.left)/box.width
 emit('pick',points.reduce((a,b,i)=>Math.abs(b[0]-x)<Math.abs(points[a][0]-x)?i:a,0))
}
</script>
<template>
 <section v-if="data && rows[index]" class="trace-panel">
  <div class="trace-head">
   <b>連成応答</b>
   <span>初期値 → 選択時点</span>
   <div class="trace-links">
    <button v-for="e in data.links" :key="e.i" type="button" :aria-pressed="index===e.i" @click="emit('pick',e.i)"><span>{{e.label}}</span> · {{rows[e.i].stats.step??rows[e.i].stats.index}}</button>
   </div>
  </div>
  <div class="traces">
   <div v-for="v in data.series" :key="v.key" class="trace">
    <div><span>{{v.label}}</span>
     <strong>{{fmt(v.values[0])}} → {{fmt(v.values[index])}} <small>{{v.unit}}</small></strong>
    </div>
    <div class="curve" @click="seek($event,v.points)">
     <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 28H100 M0 4H100" stroke="currentColor" opacity=".14" vector-effect="non-scaling-stroke"/>
      <polyline :points="v.path" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
     </svg>
     <i :style="{left:v.points[index][0]+'%'}"><em :style="{top:v.points[index][1]/32*100+'%'}"/></i>
    </div>
   </div>
  </div>
  <p>{{data.note}}</p>
  <details class="transfer">
   <summary>物性値と計算条件の内訳</summary>
   <div class="sources">
    <div v-for="(line,j) in transfer(id,p,rows[index].stats,calc)" :key="j">
     <b>{{j?'別途与える量':'計算で求める量'}}</b>
     <span>{{line.description}}</span>
     <div>{{line.numbers.join(' · ')}}</div>
    </div>
   </div>
  </details>
 </section>
</template>
<style scoped>
.trace-panel{padding:12px 18px;border:1px solid var(--line);border-radius:13px;background:var(--vp-c-bg);margin:0 0 14px;font-size:13px;line-height:1.55;color:var(--vp-c-text-1)}
.trace-head,.trace-links{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}
.trace-head b{font-size:15px}
.trace-head>span,.trace-panel p,.trace span{color:var(--vp-c-text-2)}
.trace-links{margin-left:auto;gap:5px}
.trace-links button{font:inherit;color:var(--accent,var(--vp-c-brand-1));background:var(--vp-c-bg-soft);border-radius:6px;padding:4px 9px;min-height:30px}
.trace-links button[aria-pressed=true],.trace-links button:hover{background:var(--vp-c-brand-soft);box-shadow:inset 0 0 0 1px currentColor}
.traces,.trace{display:grid;gap:12px 28px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center}
.traces{margin:10px 0 7px}
.trace{grid-template-columns:minmax(0,1fr) 46%;gap:10px;color:var(--vp-c-brand-1)}
.trace+.trace{color:#0f9286}
.trace strong,.trace span{display:block;overflow-wrap:anywhere}
.trace strong{font-size:15px;font-variant-numeric:tabular-nums;color:var(--vp-c-text-1)}
.trace-panel p{font-size:13px;line-height:1.55;margin:0}
.curve{height:42px;cursor:crosshair;position:relative;margin:0 5px}
.curve svg{display:block;width:100%;height:100%}
.curve i,.curve em{position:absolute;background:currentColor}
.curve i{top:0;bottom:0;width:1px}
.curve em{border-radius:50%;width:8px;height:8px;transform:translate(-50%,-50%);box-shadow:0 0 0 2px var(--vp-c-bg)}
.transfer{margin:7px 0 0;padding:0;border:none;background:none}
.transfer summary{color:var(--vp-c-brand-1);cursor:pointer;font-size:13px;font-weight:600;padding:3px 0}
.sources{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin-top:6px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.sources>div{padding:9px 12px;border-radius:7px;background:var(--vp-c-bg-soft)}
.sources b{display:block;color:var(--vp-c-brand-1)}
.sources>div+div b{color:var(--vp-c-text-2)}
@media(max-width:900px){.traces,.sources{grid-template-columns:1fr}.trace-links{margin-left:0}.trace-panel{padding:12px}.trace{grid-template-columns:minmax(0,1fr) 38%}.trace strong{font-size:14px}}
</style>