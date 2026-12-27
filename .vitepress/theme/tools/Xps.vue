<script setup>
import ElementLinks from './ElementLinks.vue'
import {onElementLink} from './element-link.mjs'
import { computed, ref } from 'vue'
import DatabasePage from './DatabasePage.vue'
import PeriodicTable from './PeriodicTable.vue'
import data from './xray-data.json'
import binding from './binding.json'
import { periodicElement } from './xray.mjs'
import { levels, references, search, gasReference } from './xps.mjs'

const z=ref(26), photon=ref(1486.6), peak=ref(''), tolerance=ref(1)
const focus=ref(null)
const atoms=computed(()=>data.map(([s],i)=>{
  const lines=levels(binding,s,photon.value)
  return {...periodicElement(s,i),lines,chemical:references(s),missing:!lines.length}
}))
const atom=computed(()=>atoms.value[z.value-1])
onElementLink(atoms.value,item=>{z.value=item.z})
const results=computed(()=>search(atoms.value,peak.value,tolerance.value,photon.value))
const current=computed(()=>{
  const {lines,chemical}=atom.value
  return [...lines,...chemical.rows].find(r=>focus.value?.z===z.value && r.name===focus.value.name && r.orbital===focus.value.orbital)
    ?? lines.find(r=>r.orbital===chemical.orbital) ?? lines[0]
})
const value=r=>r.low===r.high?String(r.low):r.low+'–'+r.high
const match=r=>r===current.value
function select(row) {
  z.value=row.z??z.value
  focus.value={...row,z:z.value}
}
const axis=computed(()=>photon.value>1300?1500:1300)
const ticks=computed(()=>[axis.value,...(axis.value===1500?[1200,900,600,300]:[1000,750,500,250]),0])
const left=v=>(1-v/axis.value)*100+'%'
const gas=computed(()=>gasReference(atom.value.symbol))
</script>
<template>
  <DatabasePage @reset="z=26; photon=1486.6; peak=''; tolerance=1; focus=null">
    <PeriodicTable :model-value="z" @update:model-value="z=$event; focus=null" :elements="atoms">
      <select class="photon" v-model.number="photon" aria-label="励起X線">
        <option :value="1486.6">Al Kα　1486.6 eV</option>
        <option :value="1253.6">Mg Kα　1253.6 eV</option>
      </select>
    </PeriodicTable>
    <section class="panel">
      <div class="bar">
        <h2>ピークから逆引き</h2>
        <button class="action" @click="peak=''; tolerance=1; focus=null">逆引きだけクリア</button>
      </div>
      <p class="hint">許容差はピーク位置の前後に取る幅です。通常の内殻 XPS で識別しにくい H・He は逆引きから除きます。</p>
      <div class="inputs">
        <label>結合エネルギー（eV）<input type="number" v-model.number="peak" min="0" step="any" placeholder="例　710.8"></label>
        <label>許容差 ±（eV）<input type="number" v-model.number="tolerance" min="0" max="10" step="0.1"></label>
      </div>
      <template v-if="peak!==''">
        <p role="alert" v-if="!results" class="problem">0 より大きく {{ photon }} eV 未満のピーク位置と、0～10 eV の許容差を入力してください。</p>
        <template v-else>
          <p aria-live="polite" class="hint">{{ results.length }} 件の候補{{ results.length?'を近い順に表示します。選択すると下の図が変わります。':'です。許容差を広げて再検索できます。' }}</p>
          <div class="matches">
            <button class="chip" v-for="r in results" :key="r.symbol+r.orbital+r.name" @click="select(r)"
              :aria-pressed="z===r.z && r.name===current?.name && r.orbital===current?.orbital">
              {{ r.symbol }} {{ r.orbital }}　{{ r.name }}　{{ value(r) }} eV
            </button>
          </div>
        </template>
      </template>
    </section>
    <section class="panel">
      <div class="bar" aria-live="polite">
        <h2>{{ atom.symbol }}　{{ atom.name }}</h2>
        <strong v-if="current">{{ current.name }}　{{ current.orbital }}　{{ value(current) }} eV</strong>
      <ElementLinks :symbol="atom.symbol" :targets="['xray','elements']"/>
      </div>
      <p v-if="!current">この元素の結合エネルギーは未収録です。</p>
      <template v-else>
        <p v-if="gas">単体表は気体の真空準位基準です。固体試料の結合エネルギーとは基準が異なります。</p>
        <p v-if="z<=2">H・He には内殻電子がありません。通常の固体の XPS による元素分析には使えません。</p>
        <figure aria-label="結合エネルギーの位置図">
          <div class="spectrum">
            <span class="tick" v-for="v in ticks" :key="v" :style="{left:left(v)}">{{ v }}</span>
            <i v-for="r in atom.lines" :key="r.orbital" :style="{left:left(r.low)}"></i>
            <i class="marker" :style="{left:left(current.high),width:'max(3px,'+(current.high-current.low)/axis*100+'%)'}"></i>
          </div>
          <figcaption>結合エネルギー（eV）</figcaption>
        </figure>
        <p class="hint">短い線は単体の準位、長い線は選択した位置です。線の高さは光電子の強度を表しません。</p>
        <div class="lists">
          <div>
            <h3>単体の準位 <small>（eV）</small></h3>
            <button class="line" v-for="r in atom.lines" :key="r.orbital" :aria-pressed="match(r)" @click="select(r)">
              <span>{{ r.orbital }}</span><b>{{ value(r) }}</b>
            </button>
          </div>
          <div>
            <h3>化学状態の例　{{ atom.chemical.orbital }} <small>（eV）</small></h3>
            <button class="line" v-for="r in atom.chemical.rows" :key="r.name" :aria-pressed="match(r)" @click="select(r)">
              <span>{{ r.name }}</span><b>{{ value(r) }}</b>
            </button>
            <p class="hint" v-if="atom.chemical.url"><a :href="atom.chemical.url" target="_blank" rel="noopener">{{ atom.symbol }} のスペクトルと測定条件 ↗</a></p>
            <p v-else>この元素の化学状態別の値は未収録です。</p>
          </div>
        </div>
      </template>
    </section>
    <template #notes><slot /></template>
  </DatabasePage>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./database.css"></style>
<style scoped>
.photon {width:min(100%,210px)}
.inputs,.lists {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px}
.inputs input {margin-top:4px}
.matches {display:flex;flex-wrap:wrap;gap:6px;max-height:210px;overflow-y:auto;padding:4px}
strong {font-size:18px;color:var(--accent)}
figure {background:var(--vp-c-bg-soft);margin:14px 0 0;border-radius:10px;padding:20px 26px 10px}
.spectrum {position:relative;height:78px;border-bottom:1px solid var(--muted)}
.spectrum i {position:absolute;bottom:0;width:2px;height:64%;background:var(--muted);transform:translateX(-1px)}
.spectrum .marker {height:95%;background:var(--accent)}
.marker::before {content:"";display:block;margin:auto;width:8px;height:8px;background:var(--accent);border-radius:50%;position:relative;left:50%;transform:translate(-50%,-50%)}
.tick {position:absolute;top:100%;transform:translateX(-50%);font-size:12px;color:var(--muted)}
figcaption {margin-top:28px;text-align:center;font-size:13px}
.line {display:flex;width:100%;justify-content:space-between;padding:10px 12px;border-top:1px solid var(--line)}
.line:hover {background:var(--vp-c-bg-soft)}
.line[aria-pressed=true] {color:var(--accent);background:var(--vp-c-brand-soft);box-shadow:inset 3px 0 var(--accent)}
@media(max-width:600px) {
  .lists {grid-template-columns:1fr}
  .inputs {gap:8px;grid-template-columns:1.3fr 1fr}
  .inputs label {display:flex;flex-direction:column;justify-content:end;font-size:13px}
  .tick {font-size:11px}
  figure {padding-inline:20px}
  strong {font-size:16px}
}
</style>
