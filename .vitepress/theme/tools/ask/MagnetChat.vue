<script setup>
import {ref,shallowRef,nextTick,onMounted,watch} from 'vue'
import {turn,validate,starters} from './planner.mjs'
const props=defineProps({params:Object,revision:Number,hasResults:Boolean,busy:Boolean,canUndo:Boolean,commit:Function})
const emit=defineEmits(['close'])
const box=ref(),input=ref(),log=ref(),text=ref('')
const start={text:'どんな計算をしたいですか？ 条件を一緒に決めて、確認後に入力できます。今の設定や物理的な意味についても質問できます。',choices:starters}
const items=shallowRef([start]),last=shallowRef(start)
let ownChange=false
function append(reply,question=''){
 last.value=reply
 items.value=[...items.value.slice(-19),{...reply,question}]
 nextTick(()=>{
  const pane=log.value
  if(pane)pane.scrollTop=pane.lastElementChild.offsetTop
 })
}
function reset(){
 items.value=[start];last.value=start;text.value=''
 input.value?.focus()
}
watch(()=>props.revision,()=>{
 if(ownChange){ownChange=false;return}
 if(last.value.draft)append({text:'画面の条件変更または計算開始により、古い設定案を取り消しました。現在の設定から再度ご相談ください。',choices:starters})
 else last.value={choices:starters}
})
function send(value){
 const q=value.trim()
 if(!q)return
 text.value=''
 const reply=turn(q,props.params,last.value)
 if(reply.action){
  const undo=reply.action==='undo'
  const plan=last.value
  if(props.busy || (!undo && (plan.rev!==props.revision || plan.results!==props.hasResults)) || (undo && !props.canUndo)){
    append({text:props.busy?'計算中は変更できません。終了後に改めてご相談ください。':'以前の案は無効です。条件を確認してから改めてご相談ください。',choices:starters},q)
    return
  }
  try{
   if(!undo)validate(plan.proposal)
   ownChange=props.commit(undo?null:plan.proposal,undo?props.revision:plan.rev)
   if(!ownChange)throw Error('設定が変更されました。反映を中止しました。')
   append({text:undo?'直前の入力と計算結果を復元しました。':'条件を入力しました。画面で確認して「計算開始」を押してください。手動で条件を変えるか計算を始めるまでは、元に戻せます。',applied:!undo},q)
  }catch(e){append({text:e.message,choices:starters},q)}
 }else{
  if(reply.proposal && props.busy)append({text:'計算中です。条件の設定は終了後にご依頼ください。'},q)
  else append({...reply,rev:props.revision,results:props.hasResults},q)
 }
}
onMounted(()=>{box.value.show();input.value.focus({preventScroll:true})})
</script>
<template>
 <dialog ref="box" aria-labelledby="magnet-chat-title" @keydown.esc.prevent="emit('close')">
  <header>
   <div><h2 id="magnet-chat-title">Bussei.jpに質問する <span lang="en">/ Ask Bussei.jp</span></h2>
    <small>マイクロ磁気 · 端末内で資料検索と条件設定</small></div>
   <button type="button" class="close" aria-label="質問欄を閉じる" @click="emit('close')">×</button>
  </header>
  <div ref="log" class="log" role="log" aria-live="polite" aria-label="質問と回答">
   <section v-for="(m,i) in items" :key="i">
    <p v-if="m.question" class="question">{{m.question}}</p>
    <p class="reply">{{m.text}}</p>
    <a v-for="[label,url] in m.refs" :key="url" :href="url" target="_blank" rel="noopener noreferrer">{{label}} ↗</a>
    <dl v-if="m.rows"><div v-for="[key,v] in m.rows" :key="key"><dt>{{key}}</dt><dd>{{v}}</dd></div></dl>
    <details v-if="m.changes"><summary>変更する全項目（{{m.changes.length}}件）</summary>
     <dl><div v-for="[key,v] in m.changes" :key="key"><dt>{{key}}</dt><dd>{{v}}</dd></div></dl>
    </details>
   </section>
  </div>
  <div class="actions">
   <p v-if="busy" class="notice">計算中は入力を変更できません。</p>
   <p v-else-if="last.proposal && hasResults" class="notice">反映すると表示中の結果が消えます。必要なら先に CSV を保存してください。</p>
   <div class="buttons">
    <button v-for="choice in last.choices" :key="choice" @click="send(choice)">{{choice}}</button>
    <button v-if="last.proposal" class="primary" :disabled="busy" @click="send('それでお願いします')">条件を反映</button>
    <button v-if="canUndo && !last.draft" :disabled="busy" @click="send('元に戻す')">元に戻す</button>
    <button v-if="items.length>1 && !last.choices?.includes('やり直す')" @click="reset">最初から</button>
   </div>
  </div>
  <form @submit.prevent="send(text)">
   <input ref="input" v-model="text" aria-label="質問や条件を入力" autocomplete="off" maxlength="240"
     :placeholder="last.proposal?'条件の修正、または「それでお願いします」':'例　Fe の磁化反転を計算したい'">
   <button class="primary" :disabled="!text.trim()">送信</button>
  </form>
 </dialog>
</template>
<style scoped>
dialog{position:fixed;inset:auto calc(16px + env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) auto;z-index:45;margin:0;padding:0;width:min(405px,calc(100vw - 22px));max-width:none;height:min(655px,calc(100dvh - 100px));max-height:none;border:1px solid var(--vp-c-divider);border-radius:17px;box-shadow:0 12px 50px #20114030;background:var(--vp-c-bg-elv);color:var(--vp-c-text-1);font:14px/1.6 var(--vp-font-family-base);overflow:hidden;--brand:var(--vp-c-brand-1)}
dialog[open]{display:flex;flex-direction:column}
header,.buttons,form{display:flex;align-items:center;gap:8px}
header{padding:13px 16px;border-bottom:1px solid var(--vp-c-divider);justify-content:space-between;background:var(--vp-c-bg-alt)}
h2{font-size:clamp(15px,4.2vw,17px);font-weight:700;letter-spacing:-.3px}
h2 span{white-space:nowrap}
small{font-size:12px;color:var(--vp-c-text-2)}
button,summary,a{cursor:pointer;color:var(--brand)}
button{background:var(--vp-c-bg-elv);border:1px solid var(--vp-c-divider);border-radius:10px;padding:7px 11px;font-size:13px;line-height:1.5;font-weight:600}
button:hover{background:var(--vp-c-brand-soft)}
button:focus-visible,summary:focus-visible{outline:2px solid var(--brand)}
.close{font-size:24px;line-height:1;border:0;background:transparent}
.log{flex:1 1 auto;overflow:auto;position:relative;overscroll-behavior:contain;padding:0 16px 12px}
section{padding-top:14px;overflow-wrap:anywhere}
p{margin:0;white-space:pre-line}
.question{background:var(--vp-c-brand-soft);border-radius:13px 13px 3px 13px;width:fit-content;max-width:92%;margin:0 0 12px auto;padding:8px 12px}
a{display:block;margin-top:6px;text-decoration:underline;font-size:13px}
dl{font-size:13px;margin:8px 0}
dl div{display:flex;gap:10px;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--vp-c-divider)}
dt{color:var(--vp-c-text-2);flex:none}
dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.actions{padding:8px 14px 0;max-height:35%;overflow:auto;flex-shrink:0}
.buttons{flex-wrap:wrap;gap:6px}
.primary{background:#6540bd;color:white;border-color:transparent;flex-shrink:0}
.primary:hover{background:#5029ae}
button:disabled{opacity:.5;cursor:default}
.notice{font-size:13px;color:var(--vp-c-warning-1);margin-bottom:8px}
form{padding:12px 14px 14px}
header,form{flex-shrink:0}
.log:has(section:only-child){flex:0 1 auto}
.log:has(section:only-child)~form{margin-top:auto}
input{flex:1;min-width:0;line-height:1.6;box-sizing:border-box;font:inherit;border-radius:9px;padding:8px 10px;background:var(--vp-c-bg);border:1px solid var(--vp-c-divider)}
input:focus{border-color:var(--brand)}
@media(max-width:600px){dialog{inset:auto 0 0;width:100%;height:85dvh;border-radius:16px 16px 0 0;padding-bottom:env(safe-area-inset-bottom)}input{font-size:16px}}
@media print{dialog[open]{display:none}}
</style>
