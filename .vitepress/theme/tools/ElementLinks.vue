<script setup>
import {toolPath} from './tool-routes.mjs'
import {withBase} from 'vitepress'
defineProps({symbol:String,edge:String,targets:Array})
const titles={elements:'元素物性',xray:'吸収端・蛍光線',xps:'XPS',xafs:'XAFS 試料厚さ'}
function link(id,symbol,edge){
 const query=new URLSearchParams({element:symbol})
 if(edge&&(id==='xray'||id==='xafs'))query.set('edge',edge)
 return withBase(toolPath(id))+'?'+query
}
</script>
<template>
 <div v-if="symbol" class="element-links">
  <b>{{symbol}} を調べる</b>
  <a v-for="id in targets" :key="id" :href="link(id,symbol,edge)">{{titles[id]}} →</a>
 </div>
</template>
<style scoped>
.element-links{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;font-size:14px;margin:12px 0}
.element-links a{color:var(--vp-c-brand-1);font-weight:600;padding:6px 0}
</style>
