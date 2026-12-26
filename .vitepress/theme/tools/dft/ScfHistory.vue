<script setup>
import {computed,ref} from 'vue'
import Plot from './Plot.vue'

const props=defineProps({history:Array,r:Object,title:String,kind:String})
const selected=ref('total'),overlay=ref(false),plot=ref()
const mode=computed(()=>props.kind||selected.value)
const titles={total:'全エネルギー',residual:'密度残差',energy:'自由エネルギー'}
const compare=computed(()=>mode.value==='total'&&overlay.value)
const lines=[{key:'energy',name:'E',color:'#3081e5'},{key:'free',name:'F',color:'#d27722',dashed:true}]
const graph=computed(()=>compare.value?{
 xlabel:'SCF',ylabel:'E, F (eV/cell)',
 tracks:lines.map(line=>({...line,s:0,points:props.history.map(row=>[row.it,row[line.key]])}))
}:null)
defineExpose({save:()=>plot.value.save()})
</script>
<template>
 <div class="scf">
  <div class="controls">
   <label v-if="!kind">SCF 反復
    <select v-model="selected"><option v-for="(label,k) in titles" :key="k" :value="k">{{label}}</option></select>
   </label>
   <label v-if="mode==='total'"><input type="checkbox" v-model="overlay">自由エネルギー F を重ねる</label>
  </div>
  <Plot ref="plot" :kind="mode" :r="r" :graph="graph" :history="history" :legend="compare?lines:null"
   :title="title||titles[mode]"/>
  <p v-if="mode==='total'">上段は全エネルギー E<span v-if="compare">（青）と自由エネルギー F（橙の破線）</span>、下段は前回との差 |ΔE| です。</p>
  <p v-else-if="mode==='energy'">表示中の反復で最小の自由エネルギーを基準にしています。</p>
 </div>
</template>
<style scoped>
.scf .controls,.controls label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.scf .controls{gap:8px 16px;margin-block:12px}
label{font-size:14px;font-weight:600;cursor:pointer}
select{appearance:auto;border:1px solid var(--vp-c-border);border-radius:8px;background:var(--vp-c-bg);padding:7px}
input{appearance:auto;width:16px;height:16px}
p{font-size:13px;color:var(--muted)}
</style>
