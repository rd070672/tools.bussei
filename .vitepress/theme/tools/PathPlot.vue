<script setup>
import {computed} from 'vue'
const props=defineProps({series:Array,xlabel:String,ylabel:String,cursor:Number,selectable:Boolean})
const emit=defineEmits(['pick'])
const bounds=computed(()=>{
 const all=props.series.flatMap(s=>s.data)
 const span=i=>{const a=all.map(r=>r[i]),lo=Math.min(...a,0),hi=Math.max(...a,0)
  return [lo,hi===lo?1:hi-lo]}
 return [span(0),span(1)]
})
const X=x=>64+510*(x-bounds.value[0][0])/bounds.value[0][1]
const Y=y=>201-167*(y-bounds.value[1][0])/bounds.value[1][1]
function tick(k,i){
 const value=Number((bounds.value[k][0]+bounds.value[k][1]*i/4).toPrecision(3))
 // Keep the sign visible for small density changes and force residuals.
 return String(value).length>7?value.toExponential(1).replace('e+','e'):value
}
function pick(e){
 const r=e.currentTarget.getBoundingClientRect()
 emit('pick',Math.round(((e.clientX-r.left)/r.width*600-64)/510*bounds.value[0][1]+bounds.value[0][0]))
}
</script>
<template>
 <svg viewBox="0 0 600 251" :style="{cursor:selectable?'crosshair':''}" @click="pick" role="img" :aria-label="ylabel+' / '+xlabel">
  <text x="6" y="18">{{ylabel}}</text>
  <g v-for="i in [0,1,2,3,4]" :key="i">
   <path :d="'M64 '+(201-i*167/4)+'h510'" stroke="currentColor" opacity=".18"/>
   <text text-anchor="end" x="58" :y="206-i*167/4" :font-size="String(tick(1,i)).length>6?12:14">{{tick(1,i)}}</text>
   <text text-anchor="middle" :x="64+510*i/4" y="221">{{tick(0,i)}}</text>
  </g>
  <text x="318" y="245" text-anchor="middle">{{xlabel}}</text>
  <g v-for="(s,j) in series" :key="j" :stroke="s.color">
   <polyline fill="none" :points="s.data.map(([x,y])=>X(x)+','+Y(y)).join(' ')" stroke-width="2.2"/>
   <template v-if="s.dots"><circle v-for="([x,y],i) in s.data" :key="i" :cx="X(x)" :cy="Y(y)" r="4" :fill="s.color"><title>{{x}} · {{y}}</title></circle></template>
  </g>
  <path v-if="cursor!=null" :d="'M'+X(cursor)+' 28v178'" stroke="currentColor" stroke-dasharray="4 3" stroke-width="2"/>
 </svg>
</template>
<style scoped>
svg{display:block;width:100%;font:14px system-ui;fill:currentColor;font-variant-numeric:tabular-nums}
</style>
