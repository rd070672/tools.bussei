<script setup>
import {computed,ref,watch} from 'vue'
import {surfaceArea,difference} from './differences.mjs'
const props=defineProps({r:Object})
const mode=ref('vacancy'),reference=ref(''),other=ref(''),area=ref(0)
watch([mode,()=>props.r],()=>{
  reference.value=other.value=''
  area.value=Number(surfaceArea(props.r.p).toPrecision(10))
},{immediate:true})
const value=computed(()=>difference(mode.value,props.r.step.energy,reference.value,other.value,area.value))
const unit=computed(()=>mode.value==='surface'?'J/m²':'eV')
const record=computed(()=>value.value===null?undefined:{
  mode:mode.value,energy_eV:props.r.step.energy,reference_eV:reference.value,
  ...(mode.value==='surface'?{area_A2:area.value}:mode.value==='vacancy'?{mu_removed_eV:other.value}:{adsorbate_eV:other.value}),
  value:value.value,unit:unit.value
})
defineExpose({record})
</script>
<template>
  <details class="differences">
    <summary>空孔・表面・吸着のエネルギー差</summary>
    <p class="hint">現在の全エネルギー E と別計算の参照値を使います。汎関数、擬ポテンシャル、カットオフをそろえ、k点密度とセルサイズの収束を確認してください。原子位置は固定です。</p>
    <div class="fields">
      <label>評価量<select v-model="mode">
        <option value="vacancy">空孔形成エネルギー</option>
        <option value="surface">表面エネルギー</option>
        <option value="adsorption">吸着エネルギー</option>
      </select></label>
      <label>{{mode==='vacancy'?'完全結晶':mode==='surface'?'同組成・同原子数のバルク':'清浄表面'}} (eV)
        <input type="number" step="any" v-model.number="reference"></label>
      <label v-if="mode==='surface'">片面の面積 (Å²)<input type="number" step="any" min="0" v-model.number="area"></label>
      <label v-else>{{mode==='vacancy'?'除去原子の化学ポテンシャル':'吸着前の分子・原子の合計'}} (eV)
        <input type="number" step="any" v-model.number="other"></label>
    </div>
    <p v-if="mode==='vacancy'" class="hint">中性空孔を1個含むセルを計算し、同じセルの完全結晶を参照します。純元素の化学ポテンシャルにはバルクの原子当たりのエネルギーを使えます。</p>
    <p v-else-if="mode==='surface'" class="hint">真空層を含み、両面が等価な化学量論組成のスラブに限ります。面積の初期値は第1・第2格子ベクトルが張る面です。</p>
    <p v-else class="hint">吸着後のスラブを計算し、同じ表面セルと吸着種を参照します。負なら選んだ参照状態より低エネルギーです。</p>
    <p>E = {{r.step.energy.toFixed(6)}} eV</p>
    <output>{{mode==='surface'?'γ = (E − Ebulk) / 2A':mode==='vacancy'?'Eᶠ = E − Ebulk + μ':'Eads = E − Eclean − Eref'}} = {{value===null?'—':value.toFixed(6)}} {{unit}}</output>
  </details>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
details{border:1px solid var(--line);border-radius:10px;margin:18px 0;padding:12px}
summary{cursor:pointer;color:var(--accent);font-weight:600}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px;margin:12px 0}
output{font-weight:600;overflow-wrap:anywhere}
</style>
