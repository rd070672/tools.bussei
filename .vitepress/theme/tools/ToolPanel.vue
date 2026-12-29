<script setup>
import ElementField from './ElementField.vue'
import {transfer,receive} from './composition-transfer.mjs'
import { computed, ref, watch, onMounted } from 'vue'
import { useData } from 'vitepress'
import DepthProfile from './DepthProfile.vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import { weights } from './weights.mjs'
import { units, numberOf, magnetic, wall, skin, composition } from './physics.mjs'

const { frontmatter } = useData()
const id = frontmatter.value.tool
const labels = {
  M: '磁化 M', H: '磁場 H', B: '磁束密度 B', density: '密度 ρ',
  A: '交換スティフネス A', K: '有効異方性定数', Ms: '飽和磁化 Mₛ',
  f: '周波数 f', rho: '抵抗率 ρ', sigma: '導電率 σ', mur: '比透磁率 μᵣ', er: '比誘電率 εᵣ'
}
const modes = {
  'magnetic-units': { M: '磁化 M', H: '磁場 H', B: '磁束密度 B' },
  'skin-depth': { rho: '抵抗率から', sigma: '導電率から' },
  composition: { 'at.%': 'at.% → wt.%', 'wt.%': 'wt.% → at.%' }
}[id]
const mode = ref(modes ? Object.keys(modes)[0] : '')
const fields = computed(() => ({
  'magnetic-units': mode.value === 'M' ? ['M', 'density'] : [mode.value],
  'domain-wall': ['A', 'K', 'Ms'],
  'skin-depth': ['f', mode.value, 'mur','er'],
  composition: []
})[id])
const values = ref({})
const selected = ref({})
const rows = ref([])
const elements = Object.keys(weights).sort()
// Elements and amounts as one string for shared links, e.g. Fe:75 Ni:25
const recipe = computed({
  get: () => rows.value.map(r => r.symbol + ':' + r.amount.replace(/\s/g, '')).join(' '),
  set: s => {
    const next = s.split(' ').map(x => x.split(':'))
    if (next.every(([symbol, amount]) => amount !== undefined && (!symbol || Object.hasOwn(weights, symbol))))
      rows.value = next.map(([symbol, amount]) => ({ symbol, amount }))
  }
})
const rev=ref(0)
const notice=ref('')
onMounted(()=>{
  if(id!=='composition')return
  try{
    const list=receive('composition')
    if(list){
      rows.value=list.map(([symbol,x])=>({symbol,amount:String(+x.toPrecision(12))}))
      notice.value='混合エンタルピーの入力組成を at.% で読み込みました。'
    }
  }catch(e){notice.value=e.message}
})
function toMixing(){
  try{
    const values=rows.value.map(({symbol,amount},i)=>[symbol,mode.value==='at.%'?numberOf(amount,symbol):result.value.data[i][1]])
    transfer('mixing',values)
    notice.value=''
  }catch(e){notice.value=e.message}
}
function reset() {
  notice.value=''
  rev.value++
  if (modes) mode.value = Object.keys(modes)[0]
  values.value = { M: '1000', density: '', H: '1000', B: '10000', A: '10', K: '100', Ms: '800',
    f: '1', rho: '1.724', sigma: '58', mur: '1', er:'1' }
  selected.value = { M: 'emu/cm³', H: 'Oe', B: 'G', density: 'g/cm³',
    A: 'pJ/m', K: 'kJ/m³', Ms: 'kA/m', f: 'MHz', rho: 'μΩ·cm', sigma: 'MS/m', mur: '無次元',er:'無次元' }
  rows.value = [{ symbol: 'Fe', amount: '75' }, { symbol: 'Ni', amount: '25' }]
}
reset()

const format = n => String(Number(n.toPrecision(7)))
const massInput = computed(() => units.M[selected.value.M] === null)
const result = computed(() => {
  try {
    const raw = key => numberOf(values.value[key], labels[key])
    const si = key => raw(key) * units[key][selected.value[key]]
    let data
    if (id === 'composition') data = composition(rows.value, mode.value)
    if (id === 'magnetic-units') {
      let density
      if (mode.value === 'M' && values.value.density.trim()) {
        density = si('density')
      }
      data = magnetic(mode.value, raw(mode.value), selected.value[mode.value], density)
    }
    if (id === 'domain-wall') data = wall(si('A'), si('K'), si('Ms'))
    if (id === 'skin-depth') {
      if (mode.value === 'sigma' && !(si('sigma') > 0)) throw new Error('導電率は正の値にしてください。')
      data = skin(si('f'), mode.value === 'rho' ? si('rho') : 1 / si('sigma'), si('mur'),si('er'))
    }
    if (data.some(([, n]) => !Number.isFinite(n))) throw new Error('値が計算範囲を超えています。')
    return { data }
  } catch (error) {
    return { error: error.message }
  }
})

function switchMode(key) {
  if (key === mode.value) return
  if (id === 'skin-depth') {
    const prev = mode.value
    let input
    try { input = numberOf(values.value[prev], labels[prev]) } catch { input = NaN }
    const next = 1 / (input * units[prev][selected.value[prev]] * units[key][selected.value[key]])
    values.value[key] = next > 0 && Number.isFinite(next) ? String(+next.toPrecision(12)) : ''
  }
  mode.value = key
}

function reverse() {
  rows.value = result.value.data.map(([symbol, value]) => ({ symbol, amount: String(+value.toPrecision(12)) }))
  mode.value = mode.value === 'at.%' ? 'wt.%' : 'at.%'
}

const copyLabel = ref('結果をコピー')
watch(result, () => { copyLabel.value = '結果をコピー' })
async function copy() {
  const text = result.value.data.map(([name, n, unit]) =>
    [name, format(n), unit].filter(Boolean).join('\t')).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    copyLabel.value = 'コピーしました'
  } catch {
    copyLabel.value = '結果を選択してコピーしてください'
  }
}
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
    </header>
    <main class="tool-wrap tool-body">
      <ToolGuide @reset="reset" />
      <div class="workbench">
        <section class="editor" aria-label="入力条件">
          <div class="bar">
            <h2>入力条件</h2>
          </div>
          <div v-if="modes" class="switch" role="group" aria-label="計算の種類" data-share-switch>
            <button v-for="(name, key) in modes" :key="key" type="button"
              :aria-pressed="mode === key" @click="switchMode(key)">{{ name }}</button>
          </div>
          <div v-for="key in fields" :key="key" class="field">
            <label :for="'val-' + key">{{ labels[key] }}<template v-if="key === 'K'"> K<sub>eff</sub></template>
              <span v-if="key === 'density'">（質量磁化と体積磁化の相互換算時のみ）</span>
            </label>
            <div class="pair">
              <input :id="'val-' + key" v-model="values[key]" type="text"
                :inputmode="['M', 'H', 'B'].includes(key) ? 'text' : 'decimal'"
                autocomplete="off" spellcheck="false" :placeholder="key === 'density' ? '例 7.87' : '数値'">
              <select v-if="key !== 'mur'" v-model="selected[key]" :aria-label="labels[key] + 'の単位'">
                <option v-for="unit in Object.keys(units[key])" :key="unit">{{ unit }}</option>
              </select>
              <span v-else class="unit">無次元</span>
            </div>
          </div>
          <template v-if="id === 'composition'">
            <input type="hidden" data-share-text aria-label="組成" v-model="recipe">
            <p class="hint">元素記号を入力するか、各欄の右側から周期表を開きます。</p>
            <div class="element-grid heads"><span title="記号を入力するか、右のボタンで周期表を開きます">元素</span><span>原子量</span><span>{{ mode }}</span></div>
            <div v-for="(row, index) in rows" :key="index" class="element-grid">
              <ElementField compact v-model="row.symbol" :allowed="elements" :exclude="rows.filter((_,i)=>i!==index).map(r=>r.symbol)" :label="(index+1)+' 行目の元素'"/>
              <span>{{ weights[row.symbol] ?? '—' }}</span>
              <input v-model="row.amount" :aria-label="(row.symbol || index + 1) + ' の組成 ' + mode"
                type="text" inputmode="decimal" autocomplete="off">
              <button type="button" class="remove" :disabled="rows.length === 1"
                :aria-label="(index + 1) + ' 行目を削除'" @click="rows.splice(index, 1)">×</button>
            </div>
            <div class="bar element-actions">
              <button type="button" class="action" :disabled="rows.length >= elements.length"
                @click="rows.push({ symbol: '', amount: '' })">＋ 元素を追加</button>
              <button type="button" class="action" :disabled="!result.data" @click="reverse">結果から逆変換</button>
            </div>
            <p class="hint">比率のまま入力できます。計算結果を入力欄に戻すには「結果から逆変換」を使います。</p>
          </template>
          <p v-if="id === 'magnetic-units'" class="hint">{{ mode === 'M'
            ? 'emu/g と A·m²/kg は同じ数値です。密度を入力すると体積当たりの値と質量当たりの値を両方表示します。'
            : 'テスラ表示でも、μ₀H は「磁場 H」、B は「磁束密度 B」を選びます。' }}</p>
          <p v-if="id === 'skin-depth'" class="hint">銅（約20 °C）の例です。周波数は角周波数 ω を 2π で割った値です。抵抗率と導電率を切り替えると、逆数に換算します。</p>
          <p v-if="id === 'domain-wall'" class="hint">一軸異方性をもつ180°磁壁を仮定します。Kₑff が正のときに使えます。磁壁幅 δ は幅パラメータ Δ の π 倍です。</p>
        </section>
        <section class="answers" aria-label="計算結果">
          <div class="bar">
            <h2>{{ id === 'magnetic-units' || id === 'composition' ? '変換結果' : '計算結果' }}</h2>
            <button type="button" class="action" :disabled="!result.data" @click="copy">{{ copyLabel }}</button>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <p v-if="result.error" class="problem">{{ result.error }}</p>
            <dl v-else>
              <div v-for="([name, n, unit], index) in result.data" :key="name"
                :class="{ primary: index === 0 && id !== 'composition' }">
                <dt>{{ !unit && index === 0 ? (mode === 'M' && massInput && !values.density.trim() ? '質量磁化 σ' : labels[mode]) : name }}</dt>
                <dd>{{ format(n) }} <span v-if="unit || index === 0">{{ unit || name }}</span></dd>
              </div>
            </dl>
          </div>
          <template v-if="id==='composition'">
            <button class="action" :disabled="!result.data" @click="toMixing">この組成で混合エンタルピーを計算 ↗</button>
            <p class="hint" role="status" v-if="notice">{{notice}}</p>
          </template>
          <DepthProfile v-if="result.data?.[0]?.[1]>0 && (id==='skin-depth' || id==='domain-wall')" :key="rev" :width="result.data[0][1]" :wall="id==='domain-wall'"/>
        </section>
      </div>
      <p class="local">値を変更すると、このブラウザ内で自動計算します。</p>
      <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot /></div></details>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
