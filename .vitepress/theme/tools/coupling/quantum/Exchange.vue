<script setup>
import {computed} from 'vue'
import {shellCSV} from './exchange.mjs'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
import Plot from '../front/Plot.vue'
import {errors} from './settings.mjs'
const props=defineProps({result:Object,p:Object})
const list=computed(()=>props.result.series)
const count=computed(()=>Math.min(list.value.length,props.p.shells||Infinity))
const axis=computed(()=>list.value.map((r,i)=>i+1))
</script>
<template>
 <div class="coeff">
  <div class="row">
   <strong>Jᵢⱼ → A</strong>
   <span v-if="count">{{count}} / {{list.length}} <span>近接殻</span></span>
   <span>V = {{fmt(result.volume)}} Å³</span>
   <span v-if="count">Aᵢₛₒ = {{fmt(result.A)}}</span>
   <b>Aₓ = {{fmt(result.ax)}} · Aᵧ = {{fmt(result.ay)}} pJ/m</b>
  </div>
  <details v-if="count">
   <summary>交換相互作用と近接殻ごとの累積値</summary>
   <div v-if="list.length>1" class="pairing">
    <Plot title="Jᵢⱼ" :x="axis" :y="list.map(r=>r.J)" axis="shell" unit="meV" :selected="count-1"/>
    <Plot title="Aᵢₛₒ" :x="axis" :y="list.map(r=>r.A)" axis="shell" unit="pJ/m" :selected="count-1" color="#0e938c"/>
   </div>
   <div class="scroll">
    <table><thead><tr><th>#</th><th>r (Å)</th><th>z</th><th>J (meV)</th><th>ΔAᵢₛₒ</th><th>Aᵢₛₒ</th><th>A₁₁</th><th>A₂₂</th><th>A₃₃</th></tr></thead>
     <tbody><tr v-for="(r,i) in list" :key="i" :class="{active:i+1===count}">
      <td>{{i+1}}</td><td>{{fmt(r.d)}}</td><td>{{r.z}}</td><td>{{fmt(r.J)}}</td><td>{{fmt(r.A-(list[i-1]?.A||0))}}</td><td>{{fmt(r.A)}}</td><td v-for="(v,j) in r.xyz" :key="j">{{fmt(v)}}</td>
     </tr></tbody>
    </table>
   </div>
   <p>表の A は結晶軸での累積値 (pJ/m) です。J は結合を一度だけ数える規約で、減衰を掛ける前の値です。</p>
   <button @click="save('Jij.csv',shellCSV(list),'text/csv')">Jᵢⱼ CSV</button>
  </details>
  <p v-if="result.warning" class="problem" role="alert">{{errors[result.warning]}}</p>
 </div>
</template>
<style scoped src="../workbench.css"></style>
<style scoped>
.coeff{margin:12px 0;padding:12px 16px;border-radius:10px;background:var(--vp-c-bg-soft);font-size:14px}
.row{gap:8px 22px}
summary{cursor:pointer;margin-top:6px;color:var(--vp-c-brand-1)}
.scroll{overflow:auto;max-height:300px}
table{min-width:100%;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
th,td{padding:4px 8px}
.active{background:var(--vp-c-brand-soft);font-weight:700}
</style>
