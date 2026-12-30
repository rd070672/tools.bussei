<script setup>
import {computed,ref,shallowRef,toRaw,watch,onUnmounted} from 'vue'
import {sweep,values,invalid,errors,integers} from './settings.mjs'
import {crossing} from './solve.mjs'
import MagLoop from './MagLoop.vue'
import MapView from '../alloy/MapView.vue'
import {arrows} from './arrows.mjs'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
const props=defineProps({p:Object,row:Object,busy:Boolean})
const options=ref({...values(sweep),angle:props.p.angle})
const data=shallowRef([]),source=ref(null),index=ref(0),working=ref(false),error=ref(''),probe=ref(0)
const bad=computed(()=>invalid(options.value,sweep))
const branch=computed(()=>[crossing(data.value.slice(0,options.value.points+1)),crossing(data.value.slice(options.value.points))])
const current=computed(()=>data.value[index.value])
const field=computed(()=>{
 const m=current.value.spins,a=options.value.angle*Math.PI/180
 return Float64Array.from({length:m.length/3},(_,i)=>m[i*3]*Math.cos(a)+m[i*3+1]*Math.sin(a))
})
const full=ref(false)
let worker
function stop(){worker?.terminate();worker=null;working.value=false}
watch(options,()=>{stop();data.value=[];error.value='';source.value=null},{deep:true})
onUnmounted(stop)
function run(){
 stop();source.value=props.row.stats.step;working.value=true;error.value='';data.value=[];index.value=0
 worker=new Worker(new URL('./sweep.worker.mjs',import.meta.url),{type:'module'})
 worker.onmessage=({data:d})=>{
   if(d.row){data.value=[...data.value,d.row];index.value=data.value.length-1}
   else{if(d.error)error.value=errors[d.error]||errors.spin;stop()}
 }
 worker.onerror=()=>{error.value=errors.spin;stop()}
 worker.postMessage({p:toRaw(props.p),row:toRaw(props.row),options:toRaw(options.value)})
}
function download(){
 save('PF-LLG-sweep-'+source.value+'.csv',['field_mT,M_parallel_normalized,torque_mT,magnetic_MJ_m3,time_ps',
   ...data.value.map(v=>[v.field,v.projection,v.torque,v.magnetic,v.spinTime].join(','))].join('\n'),'text/csv')
}
</script>
<template>
<section class="analysis">
 <div class="bar"><h2>時効組織の磁場掃引</h2>
  <div class="row"><button v-if="data.length" @click="download">M(H) CSV</button>
   <button class="launch" id="sweep" :disabled="busy||!!bad" @click="working?stop():run()">{{working?'停止':'選択時点から掃引'}}</button>
  </div>
 </div>
 <p>再生バーで選んだ組成を固定し、磁化だけを正の最大磁場から負、再び正へ進めます。初回の保持時間は他の点の 6 倍です。</p>
 <fieldset :disabled="working" class="inputs">
  <label v-for="[k,v,unit,min,max] in sweep" :key="k">
   <span>{{v}}</span> <small>{{unit}} ({{min}}–{{max}})</small>
   <input :id="'loop-'+k" v-model.number="options[k]" type="number" :min="min" :max="max" :step="integers.includes(k)?1:'any'" :aria-invalid="k===bad">
  </label>
 </fieldset>
 <p v-if="error" role="alert">{{error}}</p>
 <progress v-if="working" :max="options.points*2+1" :value="data.length"></progress>
 <div v-if="current" class="pairing">
  <div>
   <h3>固定した時効組織 · Step {{source}} · {{fmt(source*p.dt)}} s</h3>
   <MagLoop :rows="data" :index="index" @pick="i=>index=i"/>
   <input type="range" min="0" :max="data.length-1" v-model.number="index" aria-label="M(H)">
   <p>磁化ゼロ交差磁場（往路・復路）</p>
   <b>{{branch.map(v=>v===null?'—':fmt(v)).join(' / ')}} mT</b>
   <p>max |m × B| = {{fmt(current.torque)}} mT</p>
   <p>有限時間の動的応答です。磁化がゼロを横切らない枝は横線で示します。残留トルクと掃引速度への依存性を確認してください。</p>
  </div>
  <MapView method="LLG" heading="掃引中の磁区" :values="field" channel="delta" :range="1" :overlay="arrows(current.spins)" title="m∥" unit=""
   :scale="p.length" :step="index" :caption="'μ₀H = '+fmt(current.field)+' mT'" :probe="probe" @pick="i=>probe=i" prefix="PF-LLG-sweep" @expand="full=!full" :class="{full}"/>
 </div>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
p{font-size:14px;color:var(--muted);margin:12px 0}b{color:var(--accent)}
.pairing{margin-top:18px}progress,input[type=range]{width:100%;margin-top:12px}
.full{grid-column:1/-1;max-width:850px;width:100%;margin:auto}
</style>
