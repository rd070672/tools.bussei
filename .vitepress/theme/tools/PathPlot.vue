<script setup>
import {computed} from 'vue'
const props=defineProps({series:Array,xlabel:String,ylabel:String,cursor:Number,selectable:Boolean,continuous:Boolean,vectors:Boolean,selectedIndex:Number})
const emit=defineEmits(['pick'])
const bounds=computed(()=>{
 const all=props.series.flatMap(s=>s.data)
 const span=i=>{const a=all.map(r=>r[i]),origin=!a.length||i===1&&!props.vectors?[0]:[],lo=Math.min(...a,...origin),hi=Math.max(...a,...origin)
  return hi===lo?[lo-.5,1]:[lo,hi-lo]}
 const xy=[span(0),span(1)]
 if(props.vectors){
  // Keep directions and lengths faithful to the projected geometry.
  const units=Math.max(xy[0][1]/510,xy[1][1]/167)*1.08
  return xy.map(([lo,d],i)=>{const w=units*(i?167:510);return [lo+(d-w)/2,w]})
 }
 return xy
})
const X=x=>64+510*(x-bounds.value[0][0])/bounds.value[0][1]
const Y=y=>201-167*(y-bounds.value[1][0])/bounds.value[1][1]
function tick(k,i){
 const value=Number((bounds.value[k][0]+bounds.value[k][1]*i/4).toPrecision(3))
 // Keep the sign visible for small density changes and force residuals.
 return String(value).length>7?value.toExponential(1).replace('e+','e'):value
}
function vector(s){
 const a=s.data[0],b=s.data[props.selectedIndex]
 return [X(b[0])-X(a[0]),Y(b[1])-Y(a[1])]
}
const length=s=>Math.hypot(...vector(s))
function arrow(s){
 const [x,y]=vector(s),[a,b]=s.data[0]
 return 'translate('+X(a)+' '+Y(b)+') rotate('+Math.atan2(y,x)*180/Math.PI+')'
}
function pick(e){
 const r=e.currentTarget.getBoundingClientRect()
 const x=((e.clientX-r.left)/r.width*600-64)/510*bounds.value[0][1]+bounds.value[0][0]
 emit('pick',props.continuous?x:Math.round(x))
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
   <polyline fill="none" :stroke-dasharray="s.dash?.join(' ')" :points="s.data.map(([x,y])=>X(x)+','+Y(y)).join(' ')" :stroke-width="s.selected?4:2.2"/>
   <template v-if="s.dots"><circle v-for="([x,y],i) in s.data" :key="i" :cx="X(x)" :cy="Y(y)" r="4" :fill="s.color"><title>{{x}} · {{y}}</title></circle></template>
  </g>
  <g v-if="vectors">
    <g v-for="s in series" :stroke="s.color" :fill="s.color">
      <circle :cx="X(s.data[0][0])" :cy="Y(s.data[0][1])" r="5" fill="white"/>
      <g v-if="s.data[selectedIndex]" :transform="arrow(s)">
        <path :d="'M0 0H'+length(s)" stroke-width="2"/>
        <path v-if="length(s)>1" :transform="'translate('+length(s)+' 0)'" d="M0 0L-7 -4V4Z"/>
      </g>
    </g>
  </g>
  <path v-if="cursor!=null" :d="'M'+X(cursor)+' 28v178'" stroke="currentColor" stroke-dasharray="4 3" stroke-width="2"/>
 </svg>
</template>
<style scoped>
svg{display:block;width:100%;font:14px system-ui;fill:currentColor;font-variant-numeric:tabular-nums}
</style>
