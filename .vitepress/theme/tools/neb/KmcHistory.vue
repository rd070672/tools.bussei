<script setup>
import {computed,ref} from 'vue'
import PathPlot from '../PathPlot.vue'
const props=defineProps({events:Array,index:Number,model:{type:String,default:'crystal'}})
const emit=defineEmits(['pick'])
const axis=ref('time'),metric=ref('state'),plot=ref(),components=ref([0,1])
const scale=computed(()=>props.model==='crystal'?1:1e9)
const unit=computed(()=>scale.value===1?'s':'ns')
const xlabel=computed(()=>axis.value==='time'?'t ('+unit.value+')':'Step')
const position=computed(()=>props.model==='surface'?'原子位置':props.model==='chain'?'格子位置':'状態番号')
const title=computed(()=>({state:position.value,wait:'待ち時間',barrier:'遷移障壁'})[metric.value])
const ylabel=computed(()=>metric.value==='state'?({surface:'x, y (Å)',chain:'Site',crystal:'State'})[props.model]
 :metric.value==='wait'?'Δt ('+unit.value+')':'Barrier (eV)')
const x=i=>i<0?0:axis.value==='time'?props.events[i].time*scale.value:i+1
function pick(value){
 const nearest=props.events.reduce((best,_,i)=>Math.abs(value-x(i))<Math.abs(value-x(best))?i:best,0)
 emit('pick',nearest)
}
const graph=computed(()=>{
 const data=props.events
 if(metric.value!=='state'){
  return [{color:'#168c85',dots:true,data:data.map((e,i)=>{
   const jump=props.model==='chain'?(e.to>e.from?e.right:e.left):e
   return [x(i),metric.value==='wait'?e.wait*scale.value:jump.barrier]
  })}]
 }
 const dims=props.model==='surface'?components.value:[0]
 return dims.map(d=>{
  const pos=v=>Array.isArray(v)?v[d]:props.model==='crystal'?v+1:v
  return {color:['#189690','#d27722'][d],data:data.flatMap((e,i)=>[[x(i-1),pos(e.from)],[x(i),pos(e.from)],[x(i),pos(e.to)]])}
 })
})
const legend=computed(()=>props.model==='surface'&&metric.value==='state'?components.value.map((d,i)=>({label:'xy'[d],color:graph.value[i].color})):[])
defineExpose({svg:computed(()=>plot.value?.$el),title,legend})
</script>
<template>
 <div class="trace">
  <div class="selectors">
   <label>評価量<select v-model="metric">
    <option value="state">{{position}}</option><option value="barrier">遷移障壁</option><option value="wait">待ち時間</option>
   </select></label>
   <label>横軸<select v-model="axis"><option value="time">経過時間 ({{unit}})</option><option value="step">遷移回数</option></select></label>
  </div>
  <div class="coords" v-if="model==='surface'&&metric==='state'">
   <label v-for="d in [0,1]" :key="d"><input type="checkbox" v-model="components" :value="d" :disabled="components.length===1&&components.includes(d)">{{d?'y（橙）':'x（青緑）'}}</label>
  </div>
  <PathPlot ref="plot" :series="graph" :cursor="x(index)" :xlabel="xlabel" :ylabel="ylabel" continuous selectable @pick="pick"/>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.selectors{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
select{margin-top:5px}
.coords,.coords label{display:flex;gap:8px;align-items:center}
.coords input{appearance:auto;width:16px;height:16px}
.trace{margin:14px 0}
</style>
