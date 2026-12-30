<script setup>
import {computed,ref} from 'vue'
import {fmt} from '../front/labels.mjs'
import {fractions,lattice,tags} from './electronic.mjs'
import Plot from '../front/Plot.vue'
const props=defineProps({s:Object,p:Object,bank:Object,keys:Array})
defineEmits(['expand'])
const side=ref('rich'),yaw=ref(28),view=ref(0)
const x=computed(()=>props.s[side.value])
const a=computed(()=>lattice(props.p,x.value))
const curve=computed(()=>{
 const xs=Array.from({length:121},(_,i)=>i/120)
 return {x:xs,y:xs.map(v=>fractions(v)[view.value]),axis:'x (Ge)',unit:'',title:tags[view.value],selected:Math.round(x.value*120)}
})
const cells=computed(()=>{
 const pts=[],links=[],angle=yaw.value*Math.PI/180
 const scale=131*a.value/5.54
 for(let i=0;i<=8;i++)for(let j=0;j<=8;j++)for(let k=0;k<=8;k++){
   const odd=i%2
   if(j%2!==odd||k%2!==odd||(i+j+k-3*odd)%4)continue
   const dx=(i-4)/4,dy=(j-4)/4,dz=(k-4)/4
   const u=dx*Math.cos(angle)-dy*Math.sin(angle),w=dy*Math.cos(angle)+dx*Math.sin(angle)
   const dot={i,j,k,x:300+scale*u,y:300+scale*(dz*.93-w*.37),z:w*.93+dz*.37}
   for(const t of pts)if((t.i-i)**2+(t.j-j)**2+(t.k-k)**2===3)links.push([dot,t])
   pts.push(dot)
 }
 return {pts:pts.sort((a,b)=>a.z-b.z),links}
})
const sector=computed(()=>{const t=x.value*2*Math.PI;return 'M0 0V-13A13 13 0 '+(x.value>.5?1:0)+' 1 '+13*Math.sin(t)+' '+(-13*Math.cos(t))+'Z'})
</script>
<template>
<section class="panel">
 <header><h2>NEP89 · <span>代表格子</span></h2><button @click="$emit('expand')">⤢ <span>拡大・復帰</span></button></header>
 <div class="row">
  <select v-model="side" aria-label="Ge"><option value="rich">Ge 高濃度側</option><option value="poor">Ge 低濃度側</option></select>
  <small>x = {{fmt(x)}} · a = {{fmt(a)}} Å</small>
 </div>
 <p>Si <b>{{fmt((1-x)*100)}}%</b> / Ge <b>{{fmt(x*100)}}%</b> · {{fmt(side==='rich'?s.pressureHi:s.pressureLo)}} GPa</p>
 <svg viewBox="0 0 600 600" role="img" aria-label="SiGe">
   <path v-for="([t,b],i) in cells.links" :key="i" :d="'M'+t.x+' '+t.y+'L'+b.x+' '+b.y" stroke="#6483ad" stroke-width="4"/>
   <g v-for="(t,i) in cells.pts" :key="'p'+i" :transform="'translate('+t.x+' '+t.y+')'">
    <circle r="14" fill="#49abff" stroke="#0b1830" stroke-width="2"/><path :d="sector" fill="#ffe587"/>
   </g>
   <text x="23" y="33" fill="#8fccff">Si</text><text x="56" y="33" fill="#ffe587">Ge</text>
   <text x="23" y="575" fill="white">d = {{fmt(a*Math.sqrt(3)/4)}} Å</text>
 </svg>
 <label>回転角 {{yaw}}° <input v-model.number="yaw" type="range" min="-180" max="180"></label>
 <p>扇形は組成比です。原子配列はダイヤモンド格子の模式図です。</p>
 <div class="row"><span>対の統計重み</span><select v-model="view"><option v-for="(t,i) in tags" :value="i" :key="t">{{t}}</option></select></div>
 <Plot v-bind="curve"/>
</section>
</template>
<style scoped>
.panel{padding:16px;min-width:0;border:1px solid var(--line);border-radius:14px}
header,.row,label{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;font-size:14px}
h2{font-size:18px;font-weight:650}
.row{margin:12px 0 9px}
button,select{border:1px solid var(--line);padding:6px 9px;border-radius:7px;appearance:auto}
select{height:38px;background:var(--vp-c-bg)}
svg{width:100%;background:#0b1830;border-radius:10px}
p{font-size:14px;margin:9px 0}
label{margin-top:12px}
input{flex:1}
</style>
