<script setup>
import {computed,ref,shallowRef,watch} from 'vue'
import Spectrum from './TrajectoryPlot.vue'
import {summarizeOrder} from './trajectory-metrics.mjs'
const p=defineProps({frames:Array,frame:Object,adj:Array,orders:Array,cut:Number,manual:String,avg:Number,t:Number,elements:Array})
const emit=defineEmits(['csv'])
const element=ref(''),full=ref(false),rows=shallowRef(),error=ref('')
const current=computed(()=>summarizeOrder(p.frame.atoms,p.adj,p.orders,element.value))
const fmt=v=>v==null?'—':v.toFixed(3)
// Keep this worker independent of one-frame PTM and Voronoi jobs.
// Scrubbing changes the visible prefix only, never the calculation.
watch([()=>p.frames,()=>p.cut,()=>p.manual,()=>p.avg,element],(_,__,cleanup)=>{
 rows.value=null;error.value=''
 if(p.frames.length<2)return
 const worker=new Worker(new URL('./trajectory.worker.mjs',import.meta.url),{type:'module'})
 cleanup(()=>worker.terminate())
 worker.onmessage=({data})=>{
  if(data.error)error.value=data.error
  else rows.value=data.rows
  worker.terminate()
 }
 worker.onerror=()=>{error.value='解析に失敗しました。';worker.terminate()}
 worker.postMessage({frames:p.frames,cut:p.cut,L:p.manual.trim()?p.manual.trim().split(/[\s,]+/).map(Number):null,avg:p.avg,element:element.value})
},{immediate:true})
</script>
<template>
 <div class="order">
  <div>
   <h3>結合配向秩序の分布</h3>
   <p><b>━ Q₄</b> {{fmt(current.mean[0])}}　<strong>┄ Q₆</strong> {{fmt(current.mean[1])}}　N = {{current.count}}</p>
   <Spectrum v-if="current.count" :rows="current.hist" dual axis="Qₗ"/>
   <p v-else>近傍が3個以上の対象原子がありません。</p>
   <label>中心元素 <select v-model="element"><option value="">全元素</option><option v-for="el in elements" :key="el">{{el}}</option></select></label>
   <p>近傍が3個以上の原子を集計します。縦軸は原子数です。</p>
   <button @click="emit('csv','order-distribution',[['Q_center','count_Q4','count_Q6'],...current.hist])">分布をCSVで保存</button>
  </div>
  <div v-if="frames.length>1">
   <h3>平均 Q₄・Q₆ の推移</h3>
   <p v-if="error" role="alert">{{error}}</p>
   <template v-else-if="rows">
    <p>Frame {{t}} / {{frames.length-1}}</p>
    <Spectrum :rows="rows" dual :through="t" :full="full" axis="Frame"/>
    <label><input v-model="full" type="checkbox"> 全区間を表示</label>
    <p>再生位置までの平均値を描きます。対象原子のない区間は空白です。</p>
    <button @click="emit('csv','order',[['frame','Q4','Q6','N'],...rows])">Q₄・Q₆をCSVで保存</button>
   </template>
   <p v-else role="status">全フレームを解析中…</p>
  </div>
 </div>
</template>
<style scoped>
.order{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(238px,100%),1fr));gap:14px}
h3{font-size:15px;font-weight:650}
p,label,button{font-size:13px;line-height:1.6;margin:5px 0}
p{color:var(--muted)}
label{display:flex;align-items:center;gap:8px;min-height:32px}
select{padding:4px 10px;border:1px solid var(--line);border-radius:6px}
input{accent-color:var(--accent)}
button,b{color:var(--accent);font-weight:600}
strong{color:#ce7718}
</style>
