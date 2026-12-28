<script setup>
import ElementLinks from './ElementLinks.vue'
import {onElementLink} from './element-link.mjs'
import { computed, ref, watch } from 'vue'
import elements from './elements.json'
import {readElements} from './element-properties.mjs'
import ElementField from './ElementField.vue'
import LabPanel from './LabPanel.vue'
import { evaluate } from './analysis.mjs'
import { composition, edgeOptions, thickness, fluorescenceLine } from './xafs.mjs'
const sample=()=>({mode:'transmission',formula:'Fe2O3',target:'Fe',edge:'K',density:5.24,diameter:10,bn:100,bnDensity:2.1,
  packing:100,step:1,cap:2.5,incidence:45,exit:45,percent:0,signal:10,line:fluorescenceLine('Fe','K').energy})
const v=ref(sample())
const fluorescence=computed(()=>v.value.mode==='fluorescence')
const targets=computed(()=>{
  try{return Object.keys(composition(v.value.formula)).filter(s=>edgeOptions(s).length)}
  catch{return []}
})
const choices=computed(()=>targets.value.includes(v.value.target)?edgeOptions(v.value.target):[])
const picked=computed({get:()=>v.value.target,set:s=>{if(targets.value.includes(s))v.value.target=s}})
const line=computed(()=>fluorescenceLine(v.value.target,v.value.edge))
watch(targets,ts=>{if(ts.length&&!ts.includes(v.value.target))v.value.target=ts[0]})
watch(choices,cs=>{if(cs.length&&!cs.includes(v.value.edge))v.value.edge=cs[0]})
watch(()=>[v.value.target,v.value.edge],()=>{v.value.line=line.value?.energy??''})
const r=computed(()=>evaluate(()=>thickness(v.value)))
function example(formula,density,target,edge){
  v.value={...sample(),mode:v.value.mode,formula,density,target,edge,bn:formula==='Fe2O3'?100:0}
}
const incoming=ref('')
onElementLink(readElements(elements),({symbol,density,phase},edge)=>{
 if(!edgeOptions(symbol).includes(edge))return
 example(symbol,phase==='固体'&&density>0?density:'',symbol,edge)
 incoming.value=symbol
})
</script>
<template>
  <LabPanel label="試料と測定条件" :result="r" @reset="v=sample()">
    <template #input>
      <div class="switch" role="group" aria-label="計算の種類" data-share-switch>
        <button :aria-pressed="!fluorescence" @click="v.mode='transmission'">透過法</button>
        <button :aria-pressed="fluorescence" @click="v.mode='fluorescence'">蛍光法</button>
      </div>
      <p class="hint" v-if="incoming&&v.formula===incoming">{{incoming}} 単体を仮定しています。化合物の場合は化学式を変更し、試料密度を確認してください。</p>
<details class="tool-fold examples" ><summary>試料例から選ぶ</summary>

      <div class="bar">
        <button class="action" @click="example('Fe2O3',5.24,'Fe','K')">Fe₂O₃</button>
        <button class="action" @click="example('ZrO2',5.809,'Zr','K')">ZrO₂</button>
        <button class="action" @click="example('HfO2',10.11,'Hf','L3')">HfO₂</button>
        <button class="action" @click="example('Fe',7.874,'Fe','K')">Fe 箔</button>
        <button class="action" @click="example('Cu',8.96,'Cu','K')">Cu 箔</button>
        <button class="action" @click="example('Pt',21.45,'Pt','L3')">Pt 箔</button>
      </div>
</details>

      <div class="fields">
        <label class="wide">試料の化学式<input v-model="v.formula" data-share-text maxlength="180" spellcheck="false"></label>
        <div v-if="targets.length>3"><input type="hidden" data-share-text aria-label="対象元素" v-model="picked">対象元素<ElementField label="対象元素" :allowed="targets" v-model="v.target"/></div>
        <label v-else>対象元素<select :disabled="!targets.length" v-model="v.target"><option v-for="s in targets" :key="s">{{ s }}</option></select></label>
        <label>吸収端<select :disabled="!choices.length" v-model="v.edge"><option v-for="e in choices" :key="e">{{ e }}</option></select></label>
        <label>試料密度（g/cm³）<input type="number" step="any" v-model="v.density"></label>
        <label>直径（mm）<input type="number" step="any" v-model="v.diameter"></label>
        <template v-if="!fluorescence">
          <label>目標 Δμt<input type="number" step="any" v-model="v.step"></label>
          <label>総吸収 μt の目安<input type="number" step="any" v-model="v.cap"></label>
          <label>希釈材 BN（mg）<input type="number" step="any" v-model="v.bn"></label>
        </template>
        <template v-else>
          <label>試料面からの入射角（°）<input type="number" step="any" v-model="v.incidence"></label>
          <label>試料面からの出射角（°）<input type="number" step="any" v-model="v.exit"></label>
          <label>蛍光線 {{ line?.energy===v.line?line.label:'' }}（eV）<input type="number" step="any" v-model="v.line" placeholder="手入力"></label>
          <label>飽和強度の何 % か<input type="number" step="any" v-model="v.signal"></label>
          <label>BN の質量分率（%）<input type="number" step="any" v-model="v.percent"></label>
        </template>
      </div>
      <details class="condition-fold" data-fold-settings><summary>充填率・希釈材の密度<small>充填率 {{v.packing}} %</small></summary>
      <div class="fields">
        <label>充填率（%）<input type="number" step="any" v-model="v.packing"></label>
        <label v-if="fluorescence?v.percent>0:v.bn>0">BN 密度（g/cm³）<input type="number" step="any" v-model="v.bnDensity"></label>
      </div>
      </details>
      <p class="hint">化学式を変えたら試料単体の密度も変更します。充填率は体積のうち固体が占める割合です。箔は BN 0、充填率 100 % とします。</p>
    </template>
    <template #output>
      <ElementLinks :symbol="v.target" :edge="v.edge" :targets="['xray','elements']"/>
      <p v-if="fluorescence" class="hint">同じ組成で十分厚い試料の {{ v.signal }} % の蛍光強度となる厚さです。「薄膜近似に対する蛍光強度」は、減衰を無視した同じ厚さの試料を 100 % とした値です。</p>
      <p v-else-if="r.limited" class="hint problem" role="status">目標 Δμt を保つと総吸収の目安を超えます。{{ r.bnMax>=0?'BN を約 '+Number(r.bnMax.toPrecision(4))+' mg 以下に減らしてください。':'BN がなくても超えるため、目標値の調整か蛍光法を検討してください。' }}</p>
      <p v-else class="hint">同じ直径で BN を増やすと、目標 Δμt と試料の質量を保ったまま混合後の厚さが増し、透過率が下がります。</p>
      <p v-if="v.target==='Cr' && v.edge==='K'" class="hint" role="status">Cr の K 端直後は資料によって差があります。純 Cr の質量減弱係数は、この計算の Elam 表で約 516 cm²/g、<a href="https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z24.html" target="_blank" rel="noopener">NIST 表</a>で約 598 cm²/g です。6.000 keV ではともに約 516 cm²/g です。試料量は予備測定で確認してください。</p>
      <details><summary>試料の質量減弱係数（cm²/g、Elam 表）</summary>端直前 {{ r.below.toPrecision(5) }}　端直後 {{ r.above.toPrecision(5) }}</details>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>details{font-size:14px;margin-top:18px}summary,.hint a{color:var(--accent);cursor:pointer}.hint a{text-decoration:underline}.hint.problem{color:var(--vp-c-danger-1)}</style>
