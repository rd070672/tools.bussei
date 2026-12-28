<script setup>
import {ref} from 'vue'
import Archive from './dft/Archive.vue'
import {download,prepareFiles,singleFile} from './simulation-files.mjs'
const props=defineProps({name:String,items:Array,singleOnly:Boolean,disabled:Boolean})
const error=ref('')
async function save(entry){
 error.value=''
 try{download(entry.name,await singleFile(entry))}
 catch(e){error.value=entry.name+' を保存できませんでした。';console.error(e)}
}
</script>
<template>
 <div class="sim-files" v-if="items.length">
  <Archive v-if="!singleOnly" :name="name" :disabled="disabled" :prepare="()=>prepareFiles(props.items)" hint="表示中の図と、計算済みの数値・条件をまとめて保存します。"/>
  <button data-bs-export v-for="entry in items.filter(e=>e.label)" :key="entry.name" type="button" :disabled="disabled" @click="save(entry)">{{entry.label}}</button>
  <small v-if="error" role="alert">{{error}}</small>
 </div>
</template>
<style scoped>
.sim-files{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:8px;margin:12px 0;min-width:0;grid-column:1/-1}
.sim-files :deep(button){color:var(--vp-c-brand-1);background:var(--vp-c-bg);border:1px solid var(--vp-c-divider);border-radius:8px;font-size:13px;line-height:1.5;padding:8px;white-space:normal;overflow-wrap:anywhere;min-width:0}
.sim-files :deep(button:hover){border-color:currentColor}
.sim-files :deep(button:disabled){opacity:.55;cursor:default}
</style>
