<script setup>
import {downloadResult} from '../../measure.mjs'
import {ref,onBeforeUnmount} from 'vue'
const props=defineProps({prepare:Function,hint:String,collect:Function,name:String,disabled:Boolean})
const busy=ref(false),progress=ref(''),error=ref(false)
let controller
function cancel(){controller?.abort()}
onBeforeUnmount(cancel)
async function save(){
 if(busy.value){cancel();return}
 controller=new AbortController()
 const {signal}=controller,name=props.name
 busy.value=true;error.value=false
 try{
  const collect=props.prepare?props.prepare():props.collect
  const {buildZip}=await import('./archive.mjs')
  signal.throwIfAborted()
  const blob=await buildZip(collect,signal,s=>progress.value=s)
  signal.throwIfAborted()
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name+'.zip'
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }catch(e){
  if(!signal.aborted){error.value=true;console.error(e)}
 }finally{busy.value=false;progress.value=''}
}
</script>
<template>
 <button :data-bs-export="busy ? null : ''" class="archive" :disabled="!busy&&disabled" @click="save">{{busy?'保存を中止':'解析結果を一括保存（ZIP）'}}</button>
 <small class="detail" role="status">{{progress||(error?'ZIPを作成できませんでした。':hint||'選択中の条件で得られた図（PNG）・数値（CSV）・条件（JSON）を保存します。')}}</small>
</template>
<style scoped>
.archive,.detail{grid-column:1/-1}
.archive{font-weight:700;background:var(--vp-c-brand-soft)!important}
.detail{font-size:12px;line-height:1.6;color:var(--vp-c-text-2);overflow-wrap:anywhere;margin-bottom:6px}
</style>
