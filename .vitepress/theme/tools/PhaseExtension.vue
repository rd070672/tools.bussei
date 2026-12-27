<script setup>
import {computed} from 'vue'
import {extensions,reactionG,equilibriumLogP,dissolutionDrive,landauA,gasR} from './phase-extensions.mjs'
const {settings:p}=defineProps({settings:Object})
const model=computed(()=>extensions[p.mode])
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(5)):'—'
const curvature=computed(()=>gasR*p.temperature/(p.mean*(1-p.mean))-2*p.interaction-6*p.asymmetry*(2*p.mean-1))
</script>
<template>
 <div>
   <p>{{model.note}}</p>
   <div v-if="p.mode==='oxidation'" class="readout">
    <div>ΔG(T₀) = <strong>{{fmt(reactionG(p,p.temperature))}}</strong> kJ/mol</div>
    <div>log₁₀(pₑq / bar) = {{fmt(equilibriumLogP(p,p.temperature))}}</div>
    <div v-if="Math.abs(equilibriumLogP(p,p.temperature))<300">pₑq = {{fmt(10**equilibriumLogP(p,p.temperature))}} bar</div>
    <div v-if="p.thermal==='coupled'">−ΔH° / C* = {{fmt(-p.enthalpy/p.heatCapacity)}} K</div>
    <p>ΔG が負なら基準濃度で酸化、正なら還元が有利です。局所の酸素不足と弾性拘束も反応に影響します。</p>
    <a href="https://janaf.nist.gov/tables/Cu-021.html">NIST-JANAF · Cu₂O (cr), 1000 K</a>
   </div>
   <div v-else-if="p.mode==='spinodal'" class="readout">
    G″(c₀) = {{fmt(curvature)}} kJ/mol
    <p>弾性がないとき、負の曲率が長波長の濃度揺らぎを増幅します。</p>
   </div>
   <div v-else-if="p.mode==='order'" class="readout">a(T₀) = {{fmt(landauA(p,0))}}　a(T₁) = {{fmt(landauA(p,p.steps))}}</div>
   <div v-else-if="p.mode==='corrosion'" class="readout">Δfₑ = {{fmt(dissolutionDrive(p))}}</div>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.readout{margin:10px 0;overflow-wrap:anywhere;font-size:14px;line-height:1.65}
.readout{background:var(--vp-c-bg-soft);border-radius:8px;padding:10px}
.readout strong,a{color:var(--accent)}
p{font-size:13px;line-height:1.65;color:var(--muted);margin:6px 0}
</style>
