<script setup>
import {computed,ref} from 'vue'
import {domains} from './domain-spectrum.mjs'
import Plot from './md/Plot.vue'
import {csv} from './analysis.mjs'
const p=defineProps({frames:Array,pos:Number,n:Number,field:Number,label:String})
const open=ref(false)
const cache=new WeakMap()
function get(frame){
 const a=frame.fields[p.field]
 if(!cache.has(a))cache.set(a,domains(a,p.n))
 return cache.get(a)
}
const current=computed(()=>open.value&&get(p.frames[p.pos]))
const series=computed(()=>p.frames.map(f=>[f.step,get(f).spacing]).filter(r=>r[1]!=null))
</script>
<template>
<details @toggle="open=$event.target.open"><summary>構造因子・特性長の推移</summary>
 <template v-if="current">
 <p>{{label}} の空間平均の変化　{{(current.mean-get(frames[0]).mean).toExponential(4)}}</p>
 <p>平均を除いた二次元 FFT の円環平均 S(f)。特性長は強度重み付き平均空間周波数の逆数で、等価粒径とは異なります。非周期境界やゼロ埋めの影響を含みます。</p>
 <Plot :points="current.points" axis="f (cycles / cell)" precise/>
 <p v-if="current.spacing">特性長　{{current.spacing.toFixed(2)}} セル</p><p v-else>一様場のため未定義</p>
 <Plot v-if="series.length" :points="series" axis="step · 特性長 (cell)" precise/>
 <button @click="csv('structure-factor',[['cycles_per_cell','S'],...current.points])">構造因子 CSV</button>
 </template>
</details>
</template>
<style scoped>details{padding:14px;border:1px solid var(--vp-c-divider);border-radius:12px;margin-block:16px}summary{cursor:pointer;font-weight:600}svg{max-width:580px}button{color:var(--vp-c-brand-1)}</style>
