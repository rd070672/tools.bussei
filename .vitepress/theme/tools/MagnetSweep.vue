<script setup>
import {computed,ref} from 'vue'
const props=defineProps({rows:Array,series:Array,amplitude:Number,index:Number,kind:String,title:String,unit:String})
const mx=props.kind==='mx'
const items=mx?[{key:'mx',label:'平均 mₓ',color:'#008778'}]:props.series
const selected=ref(items.some(s=>s.key==='magnetoelastic')
 ?items.filter(s=>['magnetoelastic','elastic'].includes(s.key)).map(s=>s.key)
 :items.filter(s=>s.key!=='total').map(s=>s.key))
const active=computed(()=>items.filter(s=>selected.value.includes(s.key)))
const value=(i,key)=>props.rows[i][props.kind][key]
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(4)):'—'
const x=h=>270+192*h/props.amplitude
const chart=computed(()=>{
 const values=active.value.flatMap(s=>props.rows.map((_,i)=>value(i,s.key))).filter(Number.isFinite)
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
   const h0=props.rows[i-1].hx,h1=props.rows[i].hx,branch=h1<h0?1:0
   if(branch!==last)paths[branch]+='M'+x(h0)+' '+y(a)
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
  <div v-if="!mx" class="choices" role="group" :aria-label="title">
   <label v-for="s in items" :key="s.key">
    <input type="checkbox" v-model="selected" :value="s.key" :style="{accentColor:s.color}">
    <i :style="{borderColor:s.color}"/>{{s.label}}
    <span v-if="selected.includes(s.key)">{{fmt(value(index,s.key))}}</span>
   </label>
  </div>
  <svg v-if="chart" viewBox="0 0 492 229" role="img" :aria-label="title">
   <g v-for="(v,i) in chart.ticks" :key="i">
    <path :d="'M78 '+chart.y(v)+'h384'" stroke="currentColor" opacity=".13"/>
    <text x="70" :y="chart.y(v)+4" text-anchor="end">{{fmt(v)}}</text>
   </g>
   <path d="M78 18V182H462 M270 18V182" stroke="currentColor" fill="none" opacity=".45"/>
   <path v-if="chart.lo<0&&chart.hi>0" :d="'M78 '+chart.y(0)+'h384'" stroke="currentColor" opacity=".35"/>
   <text v-for="v in [-1,-.5,0,.5,1]" :key="v" :x="x(v*amplitude)" y="201" text-anchor="middle">{{fmt(v*amplitude)}}</text>
   <text x="270" y="224" text-anchor="middle">μ₀Hₓ (mT)</text>
   <g v-for="s in chart.curves" :key="s.key" :stroke="s.color" stroke-width="2.2" stroke-linejoin="round" fill="none">
    <path :d="s.paths[0]"/><path :d="s.paths[1]" stroke-dasharray="6 3"/>
    <circle v-if="Number.isFinite(value(index,s.key))" :cx="x(rows[index].hx)" :cy="chart.y(value(index,s.key))" r="4" :fill="s.color"/>
   </g>
  </svg>
  <p v-else>{{active.length?'微分に必要なデータがありません。':'表示する項を選択してください。'}}</p>
 </section>
</template>
<style scoped>
.sweep{border-top:1px solid var(--line);margin-top:18px}
small{font-weight:400;color:var(--muted)}
.choices{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0}
label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:13px}
input{appearance:auto;width:16px;height:16px;cursor:pointer;margin:0}
i{width:13px;border-top:3px solid}
span{color:var(--muted);font-variant-numeric:tabular-nums}
svg{display:block;width:100%;font-size:13px;fill:currentColor;font-variant-numeric:tabular-nums}
</style>
