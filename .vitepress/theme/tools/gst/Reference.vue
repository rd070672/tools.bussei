<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import {runs,stats,mean} from './reference.mjs'
import PathPlot from '../PathPlot.vue'
import {csv} from '../path-export.mjs'
const props=defineProps({cut:Number,row:Object})
const data=shallowRef(),periodic=ref(true),index=ref(0),run=ref(runs[0]),busy=ref(false),error=ref(false)
let worker,id=0
function calculate(manual=false){meter.end();if(manual===true)meter.start();
 busy.value=true;error.value=false;data.value=null
 worker??=new Worker(new URL('./reference.worker.mjs',import.meta.url),{type:'module'})
 worker.onmessage=({data:d})=>{
  if(d.id!==id)return
  meter.end(d.error?'error':'complete');busy.value=false;data.value=d.counts;error.value=d.error
 }
 worker.onerror=()=>{meter.end('error');busy.value=false;error.value=true;worker.terminate();worker=null}
 worker.postMessage({id:++id,periodic:periodic.value,cut:props.cut})
}
watch([periodic,()=>props.cut],()=>{if(worker)calculate()})
onBeforeUnmount(()=>{meter.end();worker?.terminate()})
const summary=computed(()=>[0,5].map((lo,i)=>{
 const traces=data.value.slice(lo,lo+5).map(r=>r.map(v=>v[index.value]))
 const points=traces[0].map((_,k)=>[k*50,mean(traces.map(r=>r[k]))])
 return {color:i?'#df722c':'#14969e',data:points,stats:stats(traces)}
}))
function save(){
 csv('GAP-'+props.cut+'-pbc'+Number(periodic.value),[['run','source_frame','ABAB','ABABAB'],...data.value.flatMap((a,i)=>a.map((r,k)=>[runs[i],k*50,...r]))])
}
</script>
<template>
 <div class="workbench" id="reference">
  <section class="editor">
   <h2>ガラスと液体の比較 · GAP</h2>
   <p>各相5系列、各315原子。元の1,001フレームから50枚おきに21枚を抽出しました。結合距離は上の設定と連動します。</p>
   <div class="controls">
    <label>境界条件<select v-model="periodic"><option :value="true">周期境界</option><option :value="false">非周期</option></select></label>
    <label>環の種類<select v-model="index"><option :value="0">4員環</option><option :value="1">6員環</option></select></label>
   </div>
   <button data-bs-run class="action run" :disabled="busy" @click="calculate(true)">10系列を比較 · {{cut}} Å</button>
   <p v-if="error" class="problem">比較データを読み込めませんでした。</p>
   <p>各系列を軌跡解析で開くと、周期境界で配位数や原子対数を調べられます。</p>
   <label>比較する系列<select v-model="run"><option v-for="id in runs" :key="id">{{id}}</option></select></label>
   <div class="row">
    <a :href="'/tools/trajectory?gap='+run">軌跡解析で開く ↗</a>
    <a :href="'/tools/gst/'+run+'.xyz'" download>XYZ ↓</a>
    <a href="/tools/gst/README.txt">CC BY-SA 4.0</a>
   </div>
  </section>
  <section class="answers">
   <template v-if="data">
    <h2>{{index?6:4}} · 系列平均と系列間の標準偏差</h2>
    <div class="row"><span v-for="(s,i) in summary" :key="i"><b :style="{color:s.color}">━</b> {{i?'液体':'ガラス'}} {{s.stats.map(v=>v.toFixed(1)).join(' ± ')}}</span></div>
    <PathPlot :series="summary" xlabel="Source frame" ylabel="Count / 315 atoms"/>
    <p v-if="!periodic&&row">結晶化軌跡の同じ判定 · F{{row.t}}　{{row.table[index+2]}}</p>
    <button data-bs-export class="action" @click="save">CSV ↓</button>
   </template>
   <p v-else-if="busy" role="status">比較データを解析中</p>
   <p>周期境界では一辺 21.651 Å のセルを使います。結晶化軌跡との比較には非周期を選び、境界で環が欠ける影響を確認してください。</p>
  </section>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>#reference{scroll-margin-top:100px}</style>
