<script setup>
import { ref,computed } from 'vue'
import BowModel from './BowModel.vue'
import LabPanel from './LabPanel.vue'
import { evaluate,csv } from './analysis.mjs'
import { initialStress,film,substrate,metals,stress,direction } from './stress.mjs'
const rev=ref(0)
const standard=()=>({...initialStress(),laminate:true})
const v=ref(standard())
const r=computed(()=>evaluate(()=>stress(v.value)))
const bow=computed(()=>v.value.mode==='bow')
const plate=computed(()=>v.value.shape==='plate')
// Editing a constant switches to manual input, unless the value is still that of the material.
const edited=(key,preset)=>{const s=v.value;if(s[key]&&Object.entries(preset(s[key])).some(([k,x])=>s[k]!==x))s[key]=''}
const fmt=x=>Number(x.toFixed(3))
function save(){
  csv('film-stress',[['段階','温度 (°C)','膜応力 (MPa)','曲率変化 (1/m)','反り変化 (µm)',...(plate.value?['短辺の反り変化 (µm)']:[])],
    ...r.value.stages.map(s=>[s.name,s.t,s.s,s.k,s.change,...(plate.value?[s.short]:[])])])
}
</script>

<template>
  <LabPanel label="基板と薄膜" :result="r" @reset="v=standard();rev++">
    <template #input>
      <div class="switch" role="group" aria-label="計算の種類" data-share-switch>
        <button :aria-pressed="bow" @click="v.mode='bow'">反りから応力</button>
        <button :aria-pressed="!bow" @click="v.mode='stress'">応力から反り</button>
      </div>
      <div class="fields">
        <label class="wide">曲率と応力の関係<select v-model="v.laminate"><option :value="true">二層板理論・円弧曲率</option><option :value="false">Stoney 薄膜近似</option></select></label>
        <label>基板形状<select v-model="v.shape"><option value="disk">円板</option><option value="plate">長方形・正方形</option></select></label>
        <label>{{ plate?'長辺':'直径' }}（mm）<input type="number" step="any" v-model="v.width"></label>
        <label v-if="plate" class="wide">短辺（mm）<input type="number" step="any" v-model="v.height"></label>
        <label>基板厚さ（µm）<input type="number" step="any" v-model="v.ts"></label>
        <label>膜厚（nm）<input type="number" step="any" v-model="v.tf"></label>
        <label>基板<select v-model="v.base" @change="v.base && Object.assign(v,substrate(v.base))">
          <option value="Si">Si (001)</option><option v-for="(_,m) in metals" :key="m">{{ m }}</option><option value="">手入力</option>
        </select></label>
        <label>薄膜<select v-model="v.coat" @change="v.coat && Object.assign(v,film(v.coat))">
          <option v-for="(_,m) in metals" :key="m">{{ m }}</option><option value="">手入力</option>
        </select></label>
      </div>
      <details class="condition-fold" data-fold-settings><summary>弾性定数と線膨張係数</summary>
      <div class="fields">
        <label>基板 M（GPa）<input type="number" step="any" v-model="v.ms" @input="edited('base',substrate)"></label>
        <label>膜 E（GPa）<input type="number" step="any" v-model="v.ef" @input="edited('coat',film)"></label>
        <label>基板 α（10⁻⁶/K）<input type="number" step="any" v-model="v.as" @input="edited('base',substrate)"></label>
        <label>膜 α（10⁻⁶/K）<input type="number" step="any" v-model="v.af" @input="edited('coat',film)"></label>
        <label class="wide">膜のポアソン比 ν<input type="number" step="any" v-model="v.nu" @input="edited('coat',film)"></label>
      </div>
      <p class="hint">M は二軸弾性率、E はヤング率、α は線膨張係数です。初期値は室温付近のバルクの目安です。</p>
      </details>
      <h3 class="sub">成膜と熱処理</h3>
      <div class="fields">
        <label>成膜前の反り（µm）<input type="number" step="any" v-model="v.before"></label>
        <label v-if="bow">成膜後の反り（µm）<input type="number" step="any" v-model="v.after"></label>
        <label v-else>導入応力（MPa）<input type="number" step="any" v-model="v.intrinsic"></label>
        <label>成膜温度（°C）<input type="number" step="any" v-model="v.dep"></label>
        <label>測定温度（°C）<input type="number" step="any" v-model="v.measure"></label>
        <label>熱処理温度（°C）<input type="number" step="any" v-model="v.peak"></label>
        <label>保持中の緩和率（%）<input type="number" step="any" min="0" max="100" v-model="v.relax"></label>
      </div>
      <p class="hint">膜面を上にして、両端を結ぶ線より中央が低い反りを正とします。{{ plate?'長辺':'直径' }}全体で測り、成膜前と成膜後は同じ測定温度にそろえます。成膜後の値は熱処理前のものです。</p>
    </template>
    <template #actions><button data-bs-export class="action" @click="save">CSV 保存</button></template>
    <template #output>
      <BowModel :key="rev" :sample="v" :stages="r.stages"/>
      <h3>温度履歴と反りの変化</h3>
      <table>
        <thead><tr><th>段階</th><th>温度<br>°C</th><th>応力<br>MPa</th><th>{{ plate?'長辺':'反り' }}<br>µm</th><th v-if="plate">短辺<br>µm</th></tr></thead>
        <tbody><tr v-for="s in r.stages" :key="s.name">
          <td>{{ s.name }}</td><td>{{ s.t }}</td><td>{{ fmt(s.s) }}<br><small>{{ direction(s.s) }}</small></td>
          <td>{{ fmt(s.change) }}</td><td v-if="plate">{{ fmt(s.short) }}</td>
        </tr></tbody>
      </table>
      <p class="hint">表の反りは成膜前との差です。正の変化は膜側が凹（引張）、負は凸（圧縮）です。温度が 1 K 上がると膜応力は {{ fmt(r.slope) }} MPa 変化します。</p>
      <p class="hint">面内の全方向に等しい応力を仮定します。緩和率は保持中に失う応力の割合です。0 % なら同じ温度で元の応力に戻ります。</p>
      <p v-for="w in r.warnings" :key="w" class="problem">{{ w }}</p>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
table {table-layout:fixed;overflow-wrap:anywhere}
th, td {font-size:clamp(12px,1.2vw,14px)}
td small {color:var(--muted)}
.problem {font-size:14px;margin-top:12px}
</style>
