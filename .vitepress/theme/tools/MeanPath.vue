<script setup>
import { ref, computed } from 'vue'
import LabPanel from './LabPanel.vue'
import { evaluate } from './analysis.mjs'
import { modes, meanPath } from './path.mjs'
const mode=ref('imfp'), v=ref({})
const examples={'スパッタ':{pressure:0.5,length:80},'MBE':{pressure:1e-7,length:250}}
function reset(){
  mode.value='imfp'
  for(const [id,s] of Object.entries(modes)) v.value[id]=Object.fromEntries(s.fields.map(([k,,x])=>[k,x]))
}
reset()
const r=computed(()=>evaluate(()=>meanPath(mode.value,v.value[mode.value])))
</script>
<template>
  <LabPanel label="散乱の種類" :result="r" @reset="reset()">
    <template #input>
      <p class="sub">輸送・散乱過程を選択</p>
      <div class="switch" role="group" aria-label="散乱の種類" data-share-switch>
        <button v-for="(s,id) in modes" :key="id" :aria-pressed="mode===id" @click="mode=id">{{ s.label }}</button>
      </div>
      <div v-if="mode==='beam'" class="bar">
        <span class="hint">圧力・距離の例</span>
        <button v-for="(example,name) in examples" :key="name" class="action" @click="Object.assign(v.beam,example)">{{ name }}</button>
      </div>
      <div class="field" v-for="[key,label] in modes[mode].fields" :key="key">
        <label :for="key">{{ label }}</label>
        <input :id="key" type="number" step="any" v-model="v[mode][key]">
      </div>
    </template>
    <template #output>
      <p class="hint">{{ modes[mode].text }}</p>
      <p v-if="mode==='imfp'" class="hint">均一な半無限試料で弾性散乱を無視した深さです。検出角を変えても電子自身の平均自由行程は変わりません。</p>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.bar .hint {margin:0}
.switch button {font-size:13px}
@media(max-width:520px){.switch{display:grid;grid-template-columns:1fr 1fr;border-radius:18px}}
</style>
