<script setup>
import { ref, computed } from 'vue'
import LabPanel from './LabPanel.vue'
import { evaluate, csv } from './analysis.mjs'
import { resonance, damping } from './fmr.mjs'
const defaults=()=>({gamma:28,meff:1,geometry:'in',field:100,frequency:10,byFrequency:true,
  data:'4, 4.9\n6, 6.2\n8, 7.8\n10, 9.1\n12, 10.6',shape:'full',unit:'mT'})
const v=ref(defaults()), fitMode=ref(true)
const r=computed(()=>evaluate(()=>(fitMode.value?damping:resonance)(v.value)))
const graph=computed(()=>{
  const {points,fit}=r.value
  const start=points[0][0],end=points.at(-1)[0]
  const ys=[...points.map(p=>p[1]),fit(start),fit(end)]
  const lo=Math.min(...ys),hi=Math.max(...ys)
  const dx=end-start,dy=hi-lo||hi*0.1
  return {x:t=>52+225*(t-start)/dx,y:t=>137-100*(t-lo)/dy,
    xs:[start,start+dx/2,end],ys:[lo,lo+dy/2,lo+dy]}
})
const tick=x=>Number(x.toPrecision(4))
function save(){
  csv('fmr',[['GHz','FWHM_mT','fit_mT','residual_mT'],...r.value.points.map(([x,y])=>[x,y,r.value.fit(x),y-r.value.fit(x)])])
}
</script>
<template>
  <LabPanel :confirm-reset="v.data !== defaults().data ? '入力した線幅データを消去し、最初の例に戻しますか？' : ''" label="測定条件" :result="r" @reset="v=defaults(); fitMode=true">
    <template #input>
      <div class="switch" role="group" aria-label="計算の種類" data-share-switch>
        <button :aria-pressed="fitMode" @click="fitMode=true">線幅から α</button>
        <button :aria-pressed="!fitMode" @click="fitMode=false">共鳴条件</button>
      </div>
      <div class="fields">
        <details class="wide condition-fold" data-fold-settings><summary>磁気回転比<small>{{v.gamma}} GHz/T</small></summary><label class="wide">磁気回転比 |γ|/2π（GHz/T）<input type="number" step="any" v-model="v.gamma"></label></details>
        <template v-if="fitMode">
          <label>線幅の定義<select v-model="v.shape"><option value="full">半値全幅</option><option value="half">半値半幅</option><option value="pp">微分形の峰間幅</option></select></label>
          <label>線幅の単位<select v-model="v.unit"><option>mT</option><option>Oe</option></select></label>
          <label class="wide">周波数（GHz）と線幅（{{ v.unit }}）
            <textarea v-model="v.data" spellcheck="false" rows="6" maxlength="120000"></textarea>
          </label>
        </template>
        <template v-else>
          <label class="wide">磁場の方向<select v-model="v.geometry"><option value="in">膜面内</option><option value="out">膜面垂直</option></select></label>
          <label class="wide">有効磁化 μ₀Mₑff（T）<input type="number" v-model="v.meff" step="any"></label>
          <label class="wide">求める量<select v-model="v.byFrequency"><option :value="true">共鳴磁場</option><option :value="false">共鳴周波数</option></select></label>
          <label class="wide" v-if="v.byFrequency">周波数（GHz）<input type="number" v-model="v.frequency" step="any"></label>
          <label class="wide" v-else>磁場 μ₀H（mT）<input type="number" v-model="v.field" step="any"></label>
        </template>
      </div>
      <p v-if="fitMode" class="hint">初期値は模擬データです。磁場掃引の周波数と線幅を1行に1組、カンマ・タブ・空白で区切って貼り付けます。単位や定義を変更すると、入力値の解釈が変わります。|γ|/2π には GHz/T 単位の値を入力します。電子の g 因子（約 2）とは異なります。</p>
      <p v-else class="hint">飽和した薄膜を仮定し、面内の磁気異方性は無視します。垂直異方性を含む有効磁化は負の値も取ります。</p>
    </template>
    <template #actions><button data-bs-export v-if="fitMode" class="action" @click="save">CSV 保存</button></template>
    <template #output>
      <template v-if="fitMode">
        <svg viewBox="0 0 310 194" role="img" aria-label="周波数に対する半値全幅。丸は入力点、実線は最小二乗直線">
          <text x="8" y="15">半値全幅（mT）</text>
          <g v-for="y in graph.ys" :key="y">
            <line x1="49" x2="285" :y1="graph.y(y)" :y2="graph.y(y)" stroke="var(--line)"/>
            <text :x="44" :y="graph.y(y)+4" text-anchor="end">{{ tick(y) }}</text>
          </g>
          <text v-for="x in graph.xs" :key="x" :x="graph.x(x)" y="160" text-anchor="middle">{{ tick(x) }}</text>
          <text x="165" y="185" text-anchor="middle">周波数（GHz）</text>
          <line x1="52" x2="277" :y1="graph.y(r.fit(graph.xs[0]))" :y2="graph.y(r.fit(graph.xs[2]))" stroke="var(--accent)" stroke-width="2"/>
          <circle v-for="([x,y],i) in r.points" :key="i" :cx="graph.x(x)" :cy="graph.y(y)" r="3.6" fill="currentColor"><title>{{ x }} GHz　{{ tick(y) }} mT</title></circle>
        </svg>
        <p v-if="r.frequencies===2" class="hint">周波数が2種類では線幅の直線性を検証できません。周波数を追加して傾きの安定性を確認してください。</p>
        <p class="hint">● 入力点（半値全幅に換算）　━ 最小二乗直線</p>
        <p v-if="r.alpha<0 || r.offset < -1e-9" class="problem">負の傾きや切片が出ています。線幅の定義や周波数範囲を確認してください。</p>
      </template>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
textarea {width:100%;resize:vertical;border:1px solid var(--vp-c-border);background:var(--vp-c-bg);border-radius:8px;padding:10px;font:16px/1.55 monospace;margin-top:6px}
svg {width:100%;display:block;font-size:14px;fill:currentColor;margin-top:8px}
</style>
