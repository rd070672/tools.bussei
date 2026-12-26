<script setup>
import {computed,ref} from 'vue'
import {frameIndex} from './plot-position.mjs'
const emit=defineEmits(['seek'])
const props=defineProps({steps:Number,axis:String,rows:Array,series:Array,amplitude:Number,duration:Number,flipTime:Number,index:Number,kind:String,title:String,unit:String})
const mx=props.kind==='mx'
const timeAxis=props.duration!=null
const stepAxis=computed(()=>timeAxis&&props.axis==='step')
const items=mx?[{key:'mx',label:'平均 mₓ',color:'#008778'}]:props.series
const mechanical=items.filter(s=>['magnetoelastic','elastic'].includes(s.key)).map(s=>s.key)
const selected=ref(!timeAxis&&mechanical.length?mechanical:items.filter(s=>s.key!=='total'||items.length===1).map(s=>s.key))
const active=computed(()=>items.filter(s=>selected.value.includes(s.key)))
const svg=ref()
const legend=computed(()=>timeAxis?[
 ...active.value,...(props.flipTime!=null?[{label:'磁場切替',color:'#e78c25',dash:[4,3]}]:[])
]:[...active.value,{label:'増磁',color:'#4c5563'},{label:'減磁',color:'#4c5563',dash:[6,3]}])
defineExpose({svg,legend,title:computed(()=>props.title+(props.unit?' ('+props.unit+')':''))})
const value=(i,key)=>props.rows[i][props.kind][key]
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(4)):'—'
const x=v=>timeAxis?78+384*v/props.duration:270+192*v/props.amplitude
const horizontal=row=>timeAxis?row.time:row.hx
const xTicks=computed(()=>[0,.25,.5,.75,1].map(t=>timeAxis?t*props.duration:(2*t-1)*props.amplitude))
const chart=computed(()=>{
 const values=active.value.flatMap(s=>props.rows.map((_,i)=>value(i,s.key))).filter(Number.isFinite)
 if(timeAxis)for(const row of props.rows)if(row.before){
  for(const {key} of active.value)if(key in row.before)values.push(row.before[key])
 }
 if(!values.length)return null
 let lo=mx?-1:Math.min(...values),hi=mx?1:Math.max(...values)
 if(lo===hi){const pad=Math.abs(lo)*.05||1;lo-=pad;hi+=pad}
 const y=v=>182-164*(v-lo)/(hi-lo)
 const ticks=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4)
 const curves=active.value.map(({key,color})=>{
  // Keep chronological order. Start a new path at every turn or missing slope.
  const paths=['','']
  let last=-1
  for(let i=1;i<props.rows.length;i++){
   const a=value(i-1,key),b=value(i,key)
   if(!Number.isFinite(a)||!Number.isFinite(b)){last=-1;continue}
   const h0=horizontal(props.rows[i-1]),h1=horizontal(props.rows[i]),branch=h1<h0?1:0
   if(branch!==last)paths[branch]+='M'+x(h0)+' '+y(a)
   const before=props.rows[i].before?.[key]
   if(timeAxis&&Number.isFinite(before))paths[branch]+='L'+x(h1)+' '+y(before)
   paths[branch]+='L'+x(h1)+' '+y(b)
   last=branch
  }
  return {key,color,paths}
 })
 return {lo,hi,ticks,y,curves}
})
</script>
<template>
 <section class="sweep">
  <h3>{{title}} <small v-if="unit">({{unit}})</small></h3>
  <div v-if="timeAxis" class="selection">
   <button type="button" @click="selected=items.map(s=>s.key)">全選択</button>
   <button type="button" @click="selected=[]">全解除</button>
   <button v-if="mechanical.length===2" type="button" @click="selected=mechanical">磁気弾性・弾性のみ</button>
   <span>{{fmt(rows[index].time)}} ps</span>
  </div>
  <div v-if="!mx" class="choices" role="group" :aria-label="title">
   <label v-for="s in items" :key="s.key">
    <input type="checkbox" v-model="selected" :value="s.key" :style="{accentColor:s.color}">
    <i :style="{borderColor:s.color}"/>{{s.label}}
    <span v-if="selected.includes(s.key)">{{fmt(value(index,s.key))}}</span>
   </label>
  </div>
  <svg v-if="chart" :class="{seek:timeAxis}" @click="timeAxis&&emit('seek',frameIndex($event,rows,duration,78,384,'time'))" ref="svg" :viewBox="timeAxis?'0 0 540 229':'0 0 492 229'" role="img" :aria-label="title">
   <g v-for="(v,i) in chart.ticks" :key="i">
    <path :d="'M78 '+chart.y(v)+'h384'" stroke="currentColor" opacity=".13"/>
    <text x="70" :y="chart.y(v)+4" text-anchor="end">{{fmt(v)}}</text>
   </g>
   <path d="M78 18V182H462" stroke="currentColor" fill="none" opacity=".45"/>
   <path v-if="!timeAxis" d="M270 18V182" stroke="currentColor" opacity=".45"/>
   <path v-if="flipTime!=null" :d="'M'+x(flipTime)+' 18V182'" stroke="#e78c25" stroke-width="2" stroke-dasharray="4 3"/>
   <path v-if="timeAxis" :d="'M'+x(rows[index].time)+' 18V182'" stroke="currentColor" stroke-dasharray="3 2"/>
   <path v-if="chart.lo<0&&chart.hi>0" :d="'M78 '+chart.y(0)+'h384'" stroke="currentColor" opacity=".35"/>
   <text v-for="v in xTicks" :key="v" :x="x(v)" y="201" text-anchor="middle">{{fmt(stepAxis?v*steps/duration:v)}}</text>
   <text x="270" y="224" text-anchor="middle">{{stepAxis?'ステップ':timeAxis?'時間 (ps)':'μ₀Hₓ (mT)'}}</text>
   <g v-for="s in chart.curves" :key="s.key" :stroke="s.color" stroke-width="2.2" stroke-linejoin="round" fill="none">
    <path :d="s.paths[0]"/><path :d="s.paths[1]" stroke-dasharray="6 3"/>
    <circle v-if="Number.isFinite(value(index,s.key))" :cx="x(horizontal(rows[index]))" :cy="chart.y(value(index,s.key))" r="4" :fill="s.color"/>
   </g>
  </svg>
  <p v-else>{{active.length?'微分に必要なデータがありません。':'表示する項を選択してください。'}}</p>
 </section>
</template>
<style scoped>
.sweep{border-top:1px solid var(--line);margin-top:18px}
small{font-weight:400;color:var(--muted)}
.selection{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px}
.selection button{padding:3px 8px;border:1px solid var(--line);border-radius:6px;cursor:pointer;color:var(--accent);background:var(--vp-c-bg)}
.selection button:hover{border-color:var(--accent)}
.selection span{margin-left:auto}
.choices{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0}
label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:13px}
input{appearance:auto;width:16px;height:16px;cursor:pointer;margin:0}
i{width:13px;border-top:3px solid}
span{color:var(--muted);font-variant-numeric:tabular-nums}
.seek{cursor:crosshair}
svg{display:block;width:100%;font-size:13px;fill:currentColor;font-variant-numeric:tabular-nums}
</style>
