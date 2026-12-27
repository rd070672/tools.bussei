<script setup>
import {computed} from 'vue'
import {extensions,available,extended,extraKeys,reactionG,equilibriumLogP,dissolutionDrive,landauA,gasR} from './phase-extensions.mjs'
const {settings:p}=defineProps({settings:Object})
const model=computed(()=>extensions[p.mode])
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(5)):'—'
const curvature=computed(()=>gasR*p.temperature/(p.mean*(1-p.mean))-2*p.interaction-6*p.asymmetry*(2*p.mean-1))
</script>
<template>
 <section v-if="available(p)" class="extension">
  <label class="switch"><input type="checkbox" name="advanced" v-model="p.advanced"><span>拡張モデル</span>　{{model.title}}</label>
  <template v-if="extended(p)">
   <div class="formula">{{model.formula}}</div>
   <p>{{model.note}}</p>
   <div class="values">
    <label v-for="key in extraKeys(p)" :key="key">{{model.fields[key][0]}}
     <select v-if="typeof model.fields[key][1]==='object'" :name="key" v-model="p[key]">
      <option v-for="(label,value) in model.fields[key][1]" :key="value" :value="value">{{label}}</option>
     </select>
     <input v-else type="number" :title="model.fields[key][2]+' – '+model.fields[key][3]" :name="key" v-model.number="p[key]" :min="model.fields[key][2]" :max="model.fields[key][3]" :step="model.fields[key][4]">
    </label>
   </div>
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
  </template>
 </section>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.extension{border-top:1px solid var(--line);margin-top:14px;padding-top:12px;min-width:0}
.switch{display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:14px;cursor:pointer}
.switch span{color:var(--accent);font-weight:650}
.switch input{appearance:auto;width:16px;height:16px;accent-color:var(--accent)}
.formula,.readout{margin:10px 0;overflow-wrap:anywhere;font-size:14px;line-height:1.65}
.readout{background:var(--vp-c-bg-soft);border-radius:8px;padding:10px}
.readout strong,a{color:var(--accent)}
.values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}
.values label{display:flex;flex-direction:column;justify-content:end;min-width:0;font-size:13px}
.values input,select{margin-top:4px;width:100%}
@media(min-width:761px){
 .extension{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:4px 24px;margin-top:0}
 .switch,.formula,p,.readout{grid-column:1}
 .values{grid-column:2;grid-row:1/5;align-content:start}
}
@media(min-width:1080px){.values{grid-template-columns:repeat(3,minmax(0,1fr))}}
p{font-size:13px;line-height:1.65;color:var(--muted);margin:6px 0}
</style>
