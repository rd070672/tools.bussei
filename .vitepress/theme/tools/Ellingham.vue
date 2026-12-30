<script setup>
import {downloadResult} from '../measure.mjs'
import {lookup} from './element-input.mjs'
import ElementField from './ElementField.vue'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import DatabasePage from './DatabasePage.vue'
import table from './janaf.json'
import { families, filterProducts, productCount, maxTemperature as limit, presets, formula, reaction, bounds, series, csv, unit, compare } from './ellingham.mjs'

const chosen=ref([...presets['鉄の C・O・N']])
const basis=ref('atom'), temperature=ref(800)
const reference=ref(chosen.value[0]), notice=ref('')
const fmt=v=>Number(v.toPrecision(13)).toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false})
const graph=ref(), width=ref(720)
const dash=['','10 4','4 3','13 4 3 4','2 4','8 3 2 3 2 3']
const reactions=computed(()=>chosen.value.map(id=>reaction(table,id)))
const lines=computed(()=>series(reactions.value,basis.value).map((r,i)=>({...r,color:'var(--curve'+i+')',dash:dash[i]})))
const range=computed(()=>bounds(lines.value))
const productSymbols=[...new Set(Object.values(families).flatMap(([, ...ids])=>ids.flatMap(id=>id.match(/[A-Z][a-z]?/g))))]
const query=ref(''), family=ref('')
const visible=computed(()=>{
  const text=query.value.trim()
  // Keep case-sensitive formulas such as CO distinct from the symbol Co.
  const symbol=/^[A-Z]{2}$/.test(text)?null:lookup(text)?.symbol
  return filterProducts(symbol||text,family.value)
})
const shown=computed(()=>visible.value.reduce((n,group)=>n+group.ids.length,0))
const small=computed(()=>width.value<525)
const end=computed(()=>width.value-19)
const height=computed(()=>small.value?272:340)
const ticks=computed(()=>{
  const step=small.value?300:100
  return Array.from({length:1+(limit-300)/step},(_,i)=>300+i*step)
})
const x=t=>48+(end.value-48)*(t-300)/(limit-300)
const y=g=>12+(range.value.high-g)*(height.value-12)/(range.value.high-range.value.low)
const paths=computed(()=>lines.value.map(r=>r.points.map(([t,g])=>x(t).toFixed(2)+','+y(g).toFixed(2)).join(' ')))
const legend=computed(()=>compare(lines.value,basis.value,temperature.value,reference.value))
const refRow=computed(()=>legend.value.find(r=>r.id===reference.value))
const caption=computed(()=>[...new Set(lines.value.map(r=>unit(r.kind,basis.value)))].join('・'))
let observer
onMounted(()=>{
  observer=new ResizeObserver(([entry])=>{ if(entry.contentRect.width)width.value=entry.contentRect.width })
  observer.observe(graph.value)
})
onBeforeUnmount(()=>observer?.disconnect())

function restore() {
  query.value=''
  family.value=''
  basis.value='atom'
  temperature.value=800
  reference.value=presets['鉄の C・O・N'][0]
  change(presets['鉄の C・O・N'])
  notice.value=''
}
function change(ids) {
  chosen.value=[...ids]
  if(!ids.includes(reference.value))reference.value=ids[0]
  setT(temperature.value)
}
// Selected compounds for shared links
const selection=computed({get:()=>chosen.value.join(' '),set:s=>{
  const ids=[...new Set(s.split(' '))],known=Object.values(families).flatMap(([,...ids])=>ids)
  if(ids.length<7&&ids.every(id=>known.includes(id)))change(ids)
}})
function toggle(id) {
  change(chosen.value.includes(id)?chosen.value.filter(k=>k!==id):[...chosen.value,id])
}
function setT(t,pointer=false) {
  if(!Number.isFinite(t)){
    notice.value='温度を入力してください。前の温度を表示しています。'
    return
  }
  temperature.value=Math.max(300,Math.min(limit,Math.round(t)))
  notice.value=pointer || temperature.value===t ? '' : '表示範囲は 300～'+limit+' K（1 K 刻み）です。'+temperature.value+' K を表示しています。'
}
function inspect(event) {
  if(event.type==='pointermove' && !event.buttons) return
  const px=event.clientX-graph.value.getBoundingClientRect().left
  setT(300+(px-48)/(end.value-48)*(limit-300),true)
}
function download() {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv(reactions.value,basis.value,temperature.value)],{type:'text/csv;charset=utf-8'}))
  a.download='ellingham-'+basis.value+'.csv'
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script>

<template>
  <DatabasePage @reset="restore">
    <section class="panel chart">
      <div class="bar">
        <h2>標準生成ギブズエネルギー</h2>
        <button data-bs-export class="action" @click="download">CSV 保存</button>
      </div>
      <input type="hidden" data-share-text aria-label="生成物" v-model="selection">
      <div class="group preset" aria-label="表示例">
        <button v-for="(items,label) in presets" :key="label" class="chip"
          :aria-pressed="items.join()===chosen.join()" @click="change(items)">{{ label }}</button>
      </div>
      <div class="bar scale">
        <label>基準量
          <select v-model="basis" aria-label="基準量">
            <option value="atom">原子 1 mol（O・N・C・B・S）</option>
            <option value="gas">O₂・N₂・C・B・S 各 1 mol</option>
          </select>
        </label>
        <span>ΔG°（kJ/mol {{ caption }}）</span>
      </div>
      <div class="chart-layout">
        <div class="plot">
          <svg ref="graph" class="graph" role="img" :aria-label="caption+'基準の生成ギブズエネルギーと温度の関係'"
            width="100%" :height="height+52" @pointerdown="inspect" @pointermove="inspect">
            <g v-for="v in range.ticks" :key="v">
              <line x1="48" :x2="end" :y1="y(v)" :y2="y(v)" :class="{zero:v===0}" />
              <text x="41" :y="y(v)+4" text-anchor="end">{{ v }}</text>
            </g>
            <g v-for="t in ticks" :key="t">
              <line :x1="x(t)" :x2="x(t)" y1="12" :y2="height" />
              <text :x="x(t)" :y="height+19" text-anchor="middle">{{ t }}</text>
            </g>
            <text :x="(end+48)/2" :y="height+43" text-anchor="middle">温度（K）</text>
            <polyline v-for="(r,i) in lines" :key="r.id" :points="paths[i]" fill="none" :stroke="r.color"
              :stroke-dasharray="r.dash" stroke-width="2.6" stroke-linejoin="round"><title>{{ r.product }}</title></polyline>
            <line :x1="x(temperature)" :x2="x(temperature)" y1="12" :y2="height" class="cursor"/>
            <g v-for="r in legend" :key="r.id">
              <circle v-if="r.g!=null" :cx="x(temperature)" :cy="y(r.g)" r="4.5" :fill="r.color" stroke="var(--vp-c-bg)" stroke-width="1.4" />
            </g>
          </svg>
          <div class="temperature">
            <label><input type="number" aria-label="温度（K）" min="300" :max="limit" :value="temperature"
              @change="setT($event.target.valueAsNumber); $event.target.value=temperature"> K</label>
            <span>{{ (temperature-273.15).toFixed(2) }} °C</span>
            <input type="range" min="300" :max="limit" step="1" :value="temperature" @input="setT($event.target.valueAsNumber)" aria-label="温度を選択">
          </div>
          <p v-if="notice" role="status" class="hint">{{ notice }}</p>
          <div class="bar comparison">
            <label>差の基準
              <select v-model="reference">
                <option v-for="r in lines" :key="r.id" :value="r.id">{{ r.product }}</option>
              </select>
            </label>
            <span>{{ temperature }} K での ΔG° と基準との差（kJ/mol）</span>
          </div>
        </div>
        <div class="readout" aria-live="polite">
          <div v-for="r in legend" :key="r.id">
            <span><svg width="36" height="10" aria-hidden="true"><path d="M0 5H36" stroke-width="3" :stroke="r.color" :stroke-dasharray="r.dash"/></svg>{{ r.product }}</span>
            <strong>{{ r.g==null?'範囲外':fmt(r.g) }}</strong>
            <small v-if="r.g==null">上限 {{ r.limit }} K</small>
            <small v-else-if="r.id===reference">比較の基準</small>
            <small v-else-if="r.delta!=null">差 {{ r.delta>0?'+':'' }}{{ fmt(r.delta) }}</small>
            <small v-else>{{ r.kind===refRow.kind?'基準が範囲外':'基準量が異なる' }}</small>
          </div>
        </div>
      </div>
      <p class="hint">グラフを押すかスライダーで温度を選びます。差は同じ軽元素を使う反応について、各値から基準の値を引いて求めます。線の上下だけでは生成相は決まりません。</p>
      <p v-if="chosen.includes('BN') && chosen.includes('B4C')" class="hint">窒化ホウ素（BN）は窒素、炭化ホウ素（B₄C）は炭素を基準にしています。基準が異なるため、両者の差は表示しません。</p>
      <p v-if="lines.some(r=>r.limit<limit)" class="hint">表示上限は {{ lines.filter(r=>r.limit<limit).map(r=>r.product+' '+r.limit+' K').join('、') }} です。</p>
    </section>
    <section class="panel">
      <div class="bar"><h2>生成物を選ぶ</h2><span>選択中 {{ chosen.length }} / 6</span></div>
      <div class="group selected">
        <button v-for="id in chosen" :key="id" class="chip" :disabled="chosen.length===1"
          :aria-label="id+' を選択から外す'" @click="toggle(id)">{{ formula(id) }} ×</button>
      </div>
      <div class="filter">
        <div class="search-product"><input v-model="query" type="search" aria-label="生成物を検索" placeholder="名前・元素・化学式で検索　例 酸化鉄、Hf、ZrO₂、B-C"><ElementField button-only label="生成物の元素" :allowed="productSymbols" v-model="query"/></div>
        <select v-model="family" aria-label="生成物の分類">
          <option value="">すべての分類</option>
          <option v-for="(items,symbol) in families" :key="symbol" :value="symbol">{{ items[0] }}</option>
        </select>
      </div>
      <div class="bar"><p role="status">{{ productCount }} 件中 {{ shown }} 件を表示</p>
        <button v-if="query||family" class="action" @click="query='';family=''">絞り込みを解除</button>
      </div>
      <p>{{ chosen.length===6?'選択中の化合物を1つ外すと別の線を追加できます。':'化合物を選ぶと上のグラフに重ねて表示します。検索しても選択は維持されます。' }}</p>
      <div v-for="{label,ids,symbol} in visible" :key="symbol">
        <h3>{{ symbol }}　{{ label }}</h3>
        <div class="group">
          <button v-for="id in ids" :key="id" class="chip" :data-compound="id"
            :aria-pressed="chosen.includes(id)" :disabled="chosen.includes(id)?chosen.length===1:chosen.length===6" @click="toggle(id)">
            {{ chosen.includes(id)?'✓ ':'' }}{{ formula(id) }}
          </button>
        </div>
      </div>
      <details class="condition-fold"><summary>選択した反応式と出典（{{lines.length}} 件）</summary>
      <table>
        <thead><tr><th>生成物 1 mol の反応式</th><th>図の基準<br>温度範囲</th><th>出典</th></tr></thead>
        <tbody>
          <tr v-for="r in lines" :key="r.id">
            <td>{{ r.equation }}</td><td>{{ unit(r.kind,basis) }} 1 mol<br><small>300～{{ r.limit }} K</small></td>
            <td><a :href="r.url" target="_blank" rel="noopener">{{ r.source }}</a></td>
          </tr>
        </tbody>
      </table>
      <p class="hint">CSV は 10 K 間隔の値と選択温度の値を収録します。文献の適用範囲外は空欄です。</p>
      </details>
    </section>
    <template #notes><slot /></template>
  </DatabasePage>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./database.css"></style>
<style scoped>
.chart {
  --curve0:#2061be;--curve1:#ba4900;--curve2:#00826e;
  --curve3:#953bac;--curve4:#a11f4e;--curve5:#79620a
}
:global(.dark .chart) {
  --curve0:#80b7ff;--curve1:#ffae6a;--curve2:#58dcc3;
  --curve3:#dca1ff;--curve4:#ff89aa;--curve5:#ead25a
}
.search-product{display:flex;gap:6px;align-items:center}.search-product input{min-width:0;flex:1}
.filter {display:grid;grid-template-columns:minmax(0,1fr) 160px;gap:10px;margin:16px 0 10px}
.selected .chip {color:var(--accent);border-color:var(--accent)}
.chip:disabled {opacity:.58}
@media(max-width:560px){.filter{grid-template-columns:1fr}.filter input{font-size:14px}}
.scale {margin-top:16px;font-size:14px;font-weight:600}
.comparison {margin-bottom:12px;font-size:14px}
.comparison select {width:auto}
.comparison label,.scale label,.temperature label {display:flex;align-items:center;gap:10px;white-space:nowrap;margin:0}
.scale select {width:auto}
.graph {display:block;touch-action:pan-y;cursor:crosshair;user-select:none}
.graph line {stroke:var(--line)}
.graph .zero {stroke:var(--muted)}
.graph .cursor {stroke:var(--vp-c-text-1);stroke-dasharray:4 3}
.graph text {fill:var(--vp-c-text-1);font-size:12px}
.temperature {display:flex;align-items:center;flex-wrap:wrap;gap:8px 15px;margin-block:10px 16px;font-size:14px}
.temperature input[type=number] {width:94px;font-weight:650}
.temperature input[type=range] {flex:1;min-width:150px;height:32px;accent-color:var(--accent);padding:0;cursor:pointer;appearance:auto}
.chart-layout {display:grid;grid-template-columns:minmax(0,1fr) clamp(156px,20%,180px);gap:20px}
.plot {min-width:0}
.readout {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;align-content:start}
.readout div {background:var(--vp-c-bg-soft);border-radius:9px;padding:10px 12px}
.readout span {display:flex;gap:8px;align-items:center;font-size:14px;font-weight:600}
.readout small {display:block;font-size:13px;color:var(--vp-c-text-2)}
.readout strong {font-variant-numeric:tabular-nums;font-size:20px;font-weight:600}
@media(min-width:700px){
  .readout div {padding:8px 12px;line-height:1.4}
}
@media(max-width:699px){
  .chart-layout {grid-template-columns:minmax(0,1fr);gap:0}
  .readout {grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:560px){
  .readout {grid-template-columns:repeat(2,minmax(0,1fr))}
  .readout div {padding:8px}
  .readout strong {font-size:17px}
  .scale select,.comparison select {font-size:14px;max-width:100%}
  .scale label {white-space:normal;flex-wrap:wrap}
  .readout span {gap:4px}
  .readout span svg {width:26px}
  .panel th {font-size:12px}
  table {table-layout:fixed}
  th:first-child {width:50%}
  .graph text {font-size:11px}
}
</style>
