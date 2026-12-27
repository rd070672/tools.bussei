<script setup>
import {computed,ref} from 'vue'
// Keep inactive graphs mounted so PNG and ZIP exports still include every view.
const props=defineProps({options:Array,title:{type:String,default:'結果の表示'}})
const selected=ref('')
const choices=computed(()=>props.options.filter(Boolean))
const view=computed(()=>choices.value.some(([id])=>id===selected.value)?selected.value:choices.value[0]?.[0])
</script>
<template>
 <div class="result-views" v-if="choices.length" data-playback>
  <div v-if="choices.length>1" class="view-picker" role="group" :aria-label="title">
   <b>{{title}}</b>
   <button type="button" v-for="[id,label] in choices" :key="id" :aria-pressed="id===view" @click="selected=id">{{label}}</button>
  </div>
  <slot :view="view"/>
 </div>
</template>
<style scoped>
.result-views{min-width:0;margin-block:18px}
.view-picker{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:12px}
.view-picker b{font-size:16px;margin-right:10px}
.view-picker button{padding:9px 14px;line-height:1.5;border-radius:8px;background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1);font-size:14px;font-weight:600}
.view-picker button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
.view-picker button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media(max-width:610px){
 .view-picker b{width:100%}
 .view-picker button{flex:1 1 42%;padding:10px 5px}
}
</style>
