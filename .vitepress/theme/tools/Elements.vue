<script setup>
import ElementLinks from './ElementLinks.vue'
import {onElementLink} from './element-link.mjs'
import { computed, ref } from 'vue'
import DatabasePage from './DatabasePage.vue'
import PeriodicTable from './PeriodicTable.vue'
import data from './elements.json'
import { readElements, properties, mapProperty, format } from './element-properties.mjs'

const atoms=readElements(data)
const z=ref(26)
const metric=ref('melt')
const prop=computed(()=>properties.find(([key])=>key===metric.value))
const map=computed(()=>mapProperty(atoms,metric.value))
const atom=computed(()=>atoms[z.value-1])
const pins=ref([])
const columns=computed(()=>[atom.value,...pins.value.filter(n=>n!==z.value).map(n=>atoms[n-1])])
onElementLink(atoms,item=>{z.value=item.z})
function toggle(n) {
  pins.value=pins.value.includes(n)?pins.value.filter(i=>i!==n):[...pins.value,n]
}
</script>
<template>
  <DatabasePage @reset="z=26; metric='melt'; pins=[]">
    <PeriodicTable v-model="z" :elements="map.elements">
      <select v-model="metric" aria-label="周期表に表示する物性" class="metric">
        <option v-for="[key,label,unit] in properties" :key="key" :value="key">{{ label }}{{ unit ? `（${unit}）` : '' }}</option>
      </select>
      <template #guide>
        <span class="legend">{{ prop[1] }} {{ prop[2] }}　{{ format(map.min) }} <i></i> {{ format(map.max) }}
          {{ map.log?'（対数目盛）':'' }}　— は未収録です。詳細な値は下表に表示します。</span>
      </template>
    </PeriodicTable>
    <section class="panel" aria-label="元素物性の比較">
      <div class="bar">
        <h2 aria-live="polite">{{ atom.symbol }}　{{ atom.name }} <small>{{ atom.english }}</small></h2>
        <button class="action" :disabled="pins.length===2 && !pins.includes(z)" @click="toggle(z)">
          {{ pins.includes(z)?'固定を解除':'比較用に固定' }}
        </button>
      </div>
      <div class="group">
        <p>最大2元素を固定して、周期表から比較する元素を選べます。</p>
        <button class="chip" v-for="n in pins" :key="n" @click="toggle(n)" :aria-label="atoms[n-1].name+'の固定を解除'">{{ atoms[n-1].symbol }} ×</button>
      </div>
      <table>
        <thead><tr><th>物性・単位</th><th v-for="a in columns" :key="a.z">{{ a.symbol }}<small>{{ a.name }}</small></th></tr></thead>
        <tbody>
          <tr><th>標準状態</th><td v-for="a in columns" :key="a.z">{{ a.phase }}</td></tr>
          <tr v-for="[key,label,unit] in properties" :key="key" :class="{active:key===metric}">
            <th><button type="button" @click="metric=key" :aria-pressed="metric===key">{{ label }} <small>{{ unit }}</small></button></th>
            <td v-for="a in columns" :key="a.z">{{ format(a[key]) }}</td>
          </tr>
          <tr><th>電子配置</th><td v-for="a in columns" :key="a.z">{{ a.config }}</td></tr>
          <tr><th>酸化数の例</th><td v-for="a in columns" :key="a.z">{{ a.oxidation || '—' }}</td></tr>
        </tbody>
      </table>
      <p class="hint">電子配置の [Ar] はアルゴンと同じ内側の電子配置、3d⁶ は 3d 軌道に電子が6個あることを表します。— は未収録です。密度や輸送特性は温度・圧力・結晶相に依存します。</p>
      <ElementLinks :symbol="atom.symbol" :targets="['xray','xps']"/>
      <div class="group refs"><a v-for="a in columns" :key="a.z" :href="'https://pubchem.ncbi.nlm.nih.gov/element/'+a.z" target="_blank" rel="noopener">{{ a.symbol }} の PubChem 詳細 ↗</a></div>
    </section>
    <template #notes><slot /></template>
  </DatabasePage>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./database.css"></style>
<style scoped>
.metric {width:min(100%,265px)}
.legend {display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}
.legend i {width:84px;height:10px;background:linear-gradient(to right,color-mix(in srgb,var(--accent) 4%,var(--vp-c-bg)),color-mix(in srgb,var(--accent) 43%,var(--vp-c-bg)))}
table {margin-top:12px;table-layout:fixed}
small {font-weight:400; font-size:13px}
.panel :is(td,th):not(:first-child) {text-align:right}
.panel th:first-child {width:35%; overflow-wrap:anywhere}
.panel th small {display:block;font-size:12px}
th button {text-align:left}
.active {background:var(--vp-c-brand-soft)}
.active td,.active th,th button:hover {color:var(--accent);font-weight:600}
.refs {font-size:13px;margin-top:8px}
@media(max-width:600px){ .metric {width:100%} .panel th:first-child {width:31%} .panel th:not(:first-child) small{display:none} }
</style>
