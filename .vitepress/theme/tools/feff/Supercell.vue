<script setup>
import {ref,watch,computed} from 'vue'
import {openStructure} from '../structure-transfer.mjs'
import {exportPOSCAR} from '../../../../src/public/tools/crystal/export.mjs'
import {save} from './archive.mjs'
import {countFor,factorsFor,repeatModel} from './supercell.mjs'

const props=defineProps({source:Object,model:Object})
const emit=defineEmits(['apply','restore'])
const axes=ref([1,1,1]),target=ref(0),issue=ref('')
function reset(){
 axes.value=props.source.atoms.length<=1500?[2,2,2]:[1,1,1]
 target.value=countFor(props.source,axes.value)
 issue.value=''
}
watch(()=>props.source,reset,{immediate:true})
const preview=computed(()=>{
 try{return {count:countFor(props.source,axes.value)}}
 catch(e){return {error:e.message}}
})
function setAxes(){
 issue.value=''
 target.value=preview.value.count??''
}
function setTarget(){
 try{axes.value=factorsFor(props.source,target.value);issue.value=''}
 catch(e){issue.value=e.message}
}
function apply(){
 const ns=[...axes.value]
 if(!preview.value.count||issue.value)return
 emit('apply',repeatModel(props.source,ns),ns)
}
const exportError=ref('')
function send(toViewer){
 try{
  exportError.value=''
  const text=exportPOSCAR(props.model)
  if(toViewer)openStructure('crystal',text,'feff')
  else save('POSCAR',new TextEncoder().encode(text))
 }catch{exportError.value='ポップアップの許可と構造サイズ（転送は1 MBまで）を確認してください。'}
}
</script>

<template>
 <details class="expand">
  <summary>スーパーセル・原子数の指定</summary>
  <p>元の周期セル（{{source.atoms.length}} 原子）を繰り返します。各軸の倍率か、作りたい原子数を入力してください。</p>
  <div class="axis">
   <label v-for="(axis,i) in ['a','b','c']" :key="axis">{{axis}} 軸の倍率<input type="number" min="1" max="20" step="1" v-model.number="axes[i]" @input="setAxes"></label>
  </div>
  <label>希望原子数<input type="number" :min="source.atoms.length" :step="source.atoms.length" max="12000" v-model.number="target" @input="setTarget"></label>
  <p v-if="issue||preview.error" role="alert" class="problem">{{issue||preview.error}}</p>
  <p v-else>作成予定　<strong>{{source.atoms.length}} × ({{axes.join(' × ')}}) = {{preview.count}} 原子</strong></p>
  <div class="actions">
   <button class="action" :disabled="!!issue||!preview.count||preview.count===source.atoms.length" @click="apply">入力構造に適用</button>
   <button v-if="source!==model" class="action" @click="emit('restore');reset()">元のセルに戻す</button>
  </div>
  <p>各軸 1～20 倍、合計 12,000 原子まで。FEFF には吸収原子から指定半径内の原子を渡します。周期セルを単純に拡大しても、同じ半径での近傍構造は変わりません。</p>
  <div class="actions">
   <button class="action" @click="send(true)">現在の {{model.atoms.length}} 原子を結晶構造Viewerへ ↗</button>
   <button class="action" @click="send(false)">POSCAR ↓</button>
  </div>
  <p v-if="exportError" role="alert" class="problem">{{exportError}}</p>
 </details>
</template>

<style scoped src="../tools.css"></style>
<style scoped>
.expand{padding:9px 0;border-top:1px solid var(--line);font-size:14px}
summary{cursor:pointer;font-weight:600}
p{margin:10px 0;line-height:1.65;font-size:14px}
.axis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
label{min-width:0}input{margin-top:4px}
.actions{display:flex;flex-wrap:wrap;gap:6px}
</style>
