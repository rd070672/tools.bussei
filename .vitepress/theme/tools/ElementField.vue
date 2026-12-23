<script setup>
import {computed,ref,watch} from 'vue'
import {atoms,lookup,splitElements,outside} from './element-input.mjs'
const props=defineProps({label:{type:String,default:'元素'},allowed:Array,exclude:Array,multiple:Boolean,inline:Boolean,external:Boolean,compact:Boolean,optional:Boolean,buttonOnly:Boolean})
const model=defineModel({type:String,default:''})
const dialog=ref(),draft=ref(''),error=ref(''),search=ref(''),key=ref(0)
const chosen=computed(()=>props.multiple?splitElements(model.value):[model.value])
const allowed=a=>(!props.allowed||props.allowed.includes(a.symbol))&&!props.exclude?.includes(a.symbol)
watch(model,v=>{draft.value=v;error.value=''}, {immediate:true})
function apply(v){
 model.value=v
 draft.value=v
 error.value=''
}
function commit(e){
 if(e?.isComposing)return
 const raw=draft.value.trim()
 if(!raw&&(props.optional||props.multiple)){apply('');return}
 const list=(props.multiple?splitElements(raw):[raw]).map(lookup)
 if(!list.length||list.some(a=>!a||!allowed(a))){
  error.value='未収録・重複・入力違いを確認してください。適用前の値は '+(model.value||'未指定')+' です。'
  return
 }
 apply([...new Set(list.map(a=>a.symbol))].join(' '))
}
function open(){
 search.value=''
 key.value=0
 dialog.value.showModal()
}
function choose(a){
 if(!a||!allowed(a))return
 if(props.multiple){
  const list=chosen.value
  apply((list.includes(a.symbol)?list.filter(s=>s!==a.symbol):[...list,a.symbol]).join(' '))
  search.value=''
 }else{
  apply(a.symbol)
  dialog.value.close()
 }
}
defineExpose({open})
</script>
<template>
 <div class="element-field" :class="{compact}">
  <div class="entry">
   <input v-if="!buttonOnly" v-model="draft" :aria-label="label" :aria-invalid="!!error" :placeholder="optional?'指定なし':multiple?'例 Hf O':compact?'Fe':'Fe・鉄・26'" autocomplete="off" spellcheck="false"
    @focus="$event.target.select()" @change="commit" @keydown.enter.prevent="commit" @keydown.esc="draft=model;error=''">
   <button type="button" v-if="!inline&&!external" class="launch" :aria-label="label+'を周期表から選択'" title="周期表から選択" @click="open">
    <svg v-if="compact" aria-hidden="true" viewBox="0 0 20 16" width="20" height="16"><path fill="currentColor" d="M0 0h4v4H0zM16 0h4v4h-4zM0 5h4v4H0zM11 5h4v4h-4zM16 5h4v4h-4zM0 10h4v4H0zM5 10h5v4H5zM11 10h4v4h-4zM16 10h4v4h-4z"/></svg>
    <template v-else>周期表</template>
   </button>
  </div>
  <small v-if="error" role="alert">{{error}}</small>
  <dialog v-if="!inline" ref="dialog" :aria-label="label+'の周期表'" @pointerdown="key=outside($event)?$event.pointerId:0" @click="key&&outside($event)&&dialog.close()" @pointercancel="key=0">
   <div class="head"><strong>{{label}}を選択</strong><button type="button" aria-label="閉じる" @click="dialog.close()">×</button></div>
   <div class="entry">
    <input v-model="search" autofocus type="search" aria-label="元素を検索" placeholder="元素記号・元素名・原子番号" @keydown.enter.prevent="!$event.isComposing&&choose(lookup(search))">
    <button type="button" v-if="multiple" @click="apply('')">全解除</button>
   </div>
   <p v-if="search">{{lookup(search)&&allowed(lookup(search))?lookup(search).symbol+'　'+lookup(search).name+'（Enter で選択）':'対応する元素を入力してください'}}</p>
   <p v-else>選択中　{{model||'指定なし'}}　<span v-if="props.allowed||exclude?.length">灰色は未対応または他の欄で選択済みです。</span></p>
   <div class="scroll"><div class="tiles">
    <button type="button" v-for="a in atoms" :key="a.z" :style="{gridRow:a.row,gridColumn:a.col}" :class="{match:lookup(search)===a}" :title="a.name" :disabled="!allowed(a)"
     :aria-label="a.symbol+' '+a.name" :aria-pressed="chosen.includes(a.symbol)" @click="choose(a)"><small>{{a.z}}</small>{{a.symbol}}</button>
   </div></div>
   <button v-if="multiple" type="button" class="done" @click="dialog.close()">完了</button>
  </dialog>
 </div>
</template>
<style scoped>
.element-field{min-width:0;font-weight:400}
.entry,.head{display:flex;gap:6px;align-items:center;min-width:0}
.head{justify-content:space-between;font-size:17px;margin-bottom:12px}
.entry input{flex:1;width:0;min-width:0;padding:6px 9px;color:var(--vp-c-text-1);background:var(--vp-c-bg);border:1px solid var(--vp-c-divider);border-radius:7px;height:42px;font:inherit;margin:0}
button{font-size:14px;cursor:pointer;background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1);border-radius:7px;padding:0 10px;white-space:nowrap;min-height:38px;font-weight:600}
.launch{height:42px;display:grid;place-items:center}
.compact>.entry{gap:2px}
.compact>.entry input{padding:2px;text-align:center}
.compact .launch{padding:0 5px}
dialog{position:fixed;margin:auto;background:var(--vp-c-bg);color:var(--vp-c-text-1);border:1px solid var(--vp-c-divider);border-radius:16px;width:min(94vw,870px);max-width:94vw;max-height:90dvh;padding:clamp(10px,2vw,22px);font-size:14px;box-shadow:var(--vp-shadow-3);text-align:left;line-height:1.5}
dialog::backdrop{background:#0b123880}
dialog p{font-size:13px;margin:10px 0}
.scroll{overflow-x:auto}
.tiles{display:grid;grid-template-columns:repeat(18,minmax(31px,1fr));gap:3px;padding:3px}
.tiles button{display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;padding:3px 0;min-height:42px;color:var(--vp-c-text-1)}
.tiles small{font-size:10px;opacity:.8}
.tiles button:disabled{background:var(--vp-c-default-soft);opacity:.42;cursor:default}
.tiles button[aria-pressed=true],.done{background:var(--vp-c-brand-1);color:white}
.tiles .match,button:enabled:hover,:focus-visible{outline:2px solid var(--vp-c-brand-1);outline-offset:1px}
.done{display:block;margin:12px 0 0 auto}
[role=alert]{display:block;color:var(--vp-c-danger-1);line-height:1.4;font-size:12px;overflow-wrap:anywhere}
</style>
