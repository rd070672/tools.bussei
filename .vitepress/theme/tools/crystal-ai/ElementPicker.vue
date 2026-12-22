<script setup>
import {ref,computed} from 'vue'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import meta from '../../../../src/public/chemeleon2/screen-v1/manifest.json'
const marks=defineModel({type:Object,required:true})
const action=ref('must')
const table=ref()
const groups={must:'必須',use:'使用可',omit:'除外'}
const positions=[
  [1,1,1],[2,2,18],[3,4,1],[5,10,13],[11,12,1],[13,18,13],[19,36,1],[37,54,1],
  [55,56,1],[72,86,4],[57,71,3]
]
const cells=positions.flatMap(([a,b,x])=>Array.from({length:b-a+1},(_,i)=>({
  z:a+i,x:x+i,y:a===57?7:[2,10,18,36,54,86].findIndex(v=>v>=a)+1
})))
const selected=computed(()=>Object.entries(groups).map(([key,label])=>({
  label,values:Object.keys(marks.value).filter(z=>marks.value[z]===key).map(z=>symbols[z-1])
})))
function toggle(z){
  const next={...marks.value}
  if(next[z]===action.value)delete next[z]
  else next[z]=action.value
  marks.value=next
}
</script>
<template>
<div>
  <button type="button" class="open" @click="table.showModal()">周期表で元素を選ぶ</button>
  <div v-for="g in selected" :key="g.label"><small v-if="g.values.length">{{g.label}}　{{g.values.join(' · ')}}</small></div>
  <dialog ref="table" aria-label="元素の指定">
    <h2>元素の指定</h2>
    <div class="controls">
      <button v-for="(label,key) in groups" :key="key" :class="key" :aria-pressed="action===key" @click="action=key">{{label}}</button>
      <button @click="marks={}">全解除</button>
    </div>
    <p>「使用可」を選ぶと必須・使用可の元素だけで探索します。同じ元素をもう一度押すと解除できます。</p>
    <div class="scroll"><div class="periods">
      <button v-for="{x,y,z} in cells" :key="z" :style="{gridColumn:x,gridRow:y}" :disabled="!meta.elements[z-1]"
        :class="marks[z]" :aria-pressed="!!marks[z]" @click="toggle(z)">{{symbols[z-1]}}</button>
    </div></div>
    <p>灰色の元素は物性モデルの学習対象外です。</p>
    <button class="done" @click="table.close()">閉じる</button>
  </dialog>
</div>
</template>
<style scoped>
button{font-size:14px;border:1px solid var(--vp-c-border);padding:6px 10px;border-radius:7px;cursor:pointer;font-weight:600}
button:hover{border-color:var(--vp-c-brand-1)}
button:disabled{cursor:default;opacity:.3}
.open{width:100%;color:var(--vp-c-brand-1);margin:8px 0;background:var(--vp-c-brand-soft)}
small{overflow-wrap:anywhere}
dialog{background:var(--vp-c-bg);color:var(--vp-c-text-1);border:1px solid var(--vp-c-border);border-radius:16px;padding:20px;margin:auto;max-width:95vw}
dialog::backdrop{background:#11182988}
h2{font-size:18px;font-weight:600}
p{font-size:13px;margin:10px 0}
.controls{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}
.scroll{overflow-x:auto}
.periods{display:grid;grid-template-columns:repeat(18,38px);gap:3px}
.periods button{padding:5px 0}
.must[aria-pressed=true],.done{background:#6342a0;color:white}
.use[aria-pressed=true]{background:#18786a;color:white}
.omit[aria-pressed=true]{background:#ad3849;color:white;text-decoration:line-through}
.done{float:right;min-width:90px}
</style>
