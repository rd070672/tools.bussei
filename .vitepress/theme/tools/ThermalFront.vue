<script setup>
import {computed,ref} from 'vue'
import {solidFront,boundaryDefaults} from './stefan.mjs'
import {csv} from './analysis.mjs'
const p=ref(boundaryDefaults())
const labels={rho:'密度 (kg/m³)',cp:'比熱 (J/kg/K)',k:'熱伝導率 (W/m/K)',latent:'凝固潜熱 (kJ/kg)',tm:'融点 (K)',wall:'冷却面温度 (K)',length:'長さ (mm)',time:'時間 (s)',n:'分割数'}
const result=computed(()=>{try{return solidFront(p.value)}catch(e){return {issue:e.message}}})
const points=k=>result.value.rows.map(row=>[20+320*row[0]/p.value.time,155-130*row[k]/result.value.exact].join(',')).join(' ')
const fmt=x=>Number(x.toPrecision(5))
</script>
<template>
 <details class="fold thermal"><summary>凝固界面の実寸計算・Stefan 問題</summary>
  <p>純物質の一次元凝固を独立に計算します。初期液相は融点、片面は一定温度、反対面は断熱です。初期値は物性値の入力例です。</p>
  <div class="fields"><label v-for="(label,key) in labels" :key="key">{{label}}<input type="number" :step="key==='n'?1:'any'" v-model.number="p[key]"></label></div>
  <p v-if="result.issue" role="alert">{{result.issue}}</p>
  <template v-else>
   <p><span>凝固厚さ</span> {{fmt(result.computed)}} mm · <span>解析解</span> {{fmt(result.exact)}} mm · <span>相対誤差</span> {{fmt(result.error)}} %</p>
   <svg viewBox="0 0 370 180" role="img" aria-label="時間に対する凝固厚さ">
    <path d="M20 15V155H345" stroke="currentColor" fill="none"/>
    <polyline :points="points(1)" stroke="#1e98ab" stroke-width="3" fill="none"/>
    <polyline :points="points(2)" stroke="#df8525" stroke-width="2" stroke-dasharray="5 4" fill="none"/>
    <g font-size="11" fill="currentColor"><text x="22" y="15">{{fmt(result.exact)}} mm</text><text x="15" y="171">0</text><text x="340" y="171" text-anchor="end">{{p.time}} s</text></g>
   </svg>
   <p>実線は有限体積法、破線は Neumann 解です。分割数を倍にして界面位置の収束を確認してください。</p>
   <p>Ste = {{fmt(result.ste)}} · {{result.steps}} steps · <span>エネルギー収支の相対誤差</span> {{fmt(result.balance)}}</p>
   <button class="link" @click="csv('front',[['s','solid_mm','analytic_mm','heat_J_m2'],...result.rows])">界面位置 CSV</button>
   <button class="link" @click="csv('temperature',[['x_mm','T_K','solid_fraction'],...result.profile])">温度・固相率 CSV</button>
  </template>
 </details>
</template>
<style scoped>
.thermal{margin:16px auto;padding:12px;border:1px solid var(--vp-c-divider);border-radius:8px}
summary,button{color:var(--vp-c-brand-1);cursor:pointer;font-weight:600}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}
input{display:block;width:100%;background:var(--vp-c-bg-soft);padding:6px}
svg{display:block;max-width:460px;width:100%;margin:auto}
button{margin-right:1em}
</style>
