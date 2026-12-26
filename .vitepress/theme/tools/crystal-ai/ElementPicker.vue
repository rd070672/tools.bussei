<script setup>
import {ref,computed} from 'vue'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import meta from '../../../../src/public/chemeleon2/screen-v1/manifest.json'
import {lookup,outside} from '../element-input.mjs'
const query=ref(''),backdrop=ref(false)
function enter(){
  const z=lookup(query.value)?.z
  if(z&&meta.elements[z-1]){toggle(z);query.value=''}
}
const marks=defineModel({type:Object,default:()=>({})})
const pair=defineModel('pair',{type:Array})
const site=ref(0)
function open(){
  site.value=pair.value?.[0]&&!pair.value[1]?1:0
  query.value=''
  table.value.showModal()
}
function mark(z){
  if(!pair.value)return marks.value[z]
  return pair.value[0]===z?'must':pair.value[1]===z?'use':''
}
function clear(){
  if(pair.value){pair.value=[0,0];site.value=0}
  else marks.value={}
}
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
  if(pair.value){
    const next=pair.value.slice(),i=next.indexOf(z)
    if(i>=0){
      next[i]=0
      site.value=i
    }else{
      next[site.value]=z
      if(!next[1-site.value])site.value=1-site.value
    }
    pair.value=next
    return
  }
  const next={...marks.value}
  if(next[z]===action.value)delete next[z]
  else next[z]=action.value
  marks.value=next
}
</script>
<template>
<div>
  <button type="button" class="open" @click="open">周期表で元素を選ぶ</button>
  <template v-if="!pair">
    <div v-for="g in selected" :key="g.label"><small v-if="g.values.length">{{g.label}}　{{g.values.join(' · ')}}</small></div>
  </template>
  <dialog ref="table" @pointerdown="backdrop=outside($event)" @click="backdrop&&outside($event)&&table.close()" aria-label="元素の指定">
    <h2>元素の指定</h2>
    <input type="search" v-model="query" placeholder="Fe・鉄・26 を入力して Enter" aria-label="元素を直接指定" @keydown.enter.prevent="!$event.isComposing&&enter()">
    <p v-if="query&&!meta.elements[lookup(query)?.z-1]">入力途中または未対応の元素です。</p>
    <div class="controls">
      <template v-if="pair">
        <button v-for="(label,i) in ['元素 A','元素 B']" :key="label" :class="['site',i?'use':'must']" :aria-pressed="site===i" @click="site=i">
          {{label}}　<strong v-if="pair[i]">{{symbols[pair[i]-1]}}</strong><span v-else>指定なし</span>
        </button>
      </template>
      <template v-else>
        <button v-for="(label,key) in groups" :key="key" :class="key" :aria-pressed="action===key" @click="action=key">{{label}}</button>
      </template>
      <button @click="clear">全解除</button>
    </div>
    <p v-if="pair">元素 A または元素 B を選び、周期表で指定します。選んだ元素をもう一度押すと指定なしに戻ります。</p>
    <p v-else>「使用可」を選ぶと必須・使用可の元素だけで探索します。同じ元素をもう一度押すと解除できます。</p>
    <div class="scroll"><div class="periods">
      <button v-for="{x,y,z} in cells" :key="z" :style="{gridColumn:x,gridRow:y}" :disabled="!meta.elements[z-1]"
        :class="mark(z)" :aria-pressed="!!mark(z)" @click="toggle(z)">{{symbols[z-1]}}</button>
    </div></div>
    <p>灰色の元素は物性モデルの学習対象外です。</p>
    <button class="done" @click="table.close()">完了</button>
  </dialog>
</div>
</template>
<style scoped>
input{border:1px solid var(--vp-c-divider);padding:7px;border-radius:8px;margin-top:8px;width:min(100%,300px)}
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
.site.must,.site.use{border-color:var(--vp-c-brand-1)}
.scroll{overflow-x:auto}
.periods{display:grid;grid-template-columns:repeat(18,38px);gap:3px}
.periods button{padding:5px 0}
.must[aria-pressed=true],.done{background:var(--vp-button-brand-bg);color:var(--vp-button-brand-text)}
.use[aria-pressed=true]{background:var(--vp-c-brand-soft);border-color:var(--vp-c-brand-1);color:var(--vp-c-brand-1)}
.omit[aria-pressed=true]{border-color:var(--vp-c-brand-1);border-style:dashed;color:var(--vp-c-brand-1);text-decoration:line-through}
.done{float:right;min-width:90px}
</style>
