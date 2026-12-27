<script setup>
import {computed,ref} from 'vue'
import Plot from './Plot.vue'

const props=defineProps({history:Array,r:Object,title:String,kind:String})
const selected=ref('total'),plot=ref()
const mode=computed(()=>props.kind||selected.value)
const titles={total:'全エネルギー',residual:'密度残差',energy:'自由エネルギー'}
defineExpose({save:()=>plot.value.save()})
</script>
<template>
 <div class="scf">
  <label v-if="!kind">SCF 反復
   <select v-model="selected"><option v-for="(label,k) in titles" :key="k" :value="k">{{label}}</option></select>
  </label>
  <Plot ref="plot" :kind="mode" :r="r" :history="history" :title="title||titles[mode]"/>
  <p v-if="mode==='total'">上段は全エネルギー、下段は前回との差の絶対値です。</p>
  <p v-else-if="mode==='energy'">表示中の反復で最小の自由エネルギーを基準にしています。</p>
 </div>
</template>
<style scoped>
label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-block:12px;font-size:14px;font-weight:600;cursor:pointer}
select{appearance:auto;border:1px solid var(--vp-c-border);border-radius:8px;background:var(--vp-c-bg);padding:7px}
p{font-size:13px;color:var(--muted)}
</style>
