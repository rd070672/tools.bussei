<script setup>
import {ref,computed,onBeforeUnmount,watch} from 'vue'
import PathPlot from '../PathPlot.vue'
const props=defineProps({inputs:Array,names:Array})
const key=ref('cut'),rows=ref([]),busy=ref(false),progress=ref(null),error=ref('')
const labels={cut:'カットオフ (eV)',mesh:'k 点分割',smear:'占有幅 (eV)'}
const graph=computed(()=>props.inputs.map((_,i)=>({color:['#167e97','#c5791f','#955ac9'][i],dots:true,data:rows.value.flatMap(r=>r.changes?[ [r.value,r.changes[i]] ]:[])})))
let worker
function stop(){worker?.terminate();worker=null;busy.value=false;progress.value=null}
function reset(){stop();rows.value=[];error.value=''}
watch([key,()=>JSON.stringify(props.inputs)],reset)
onBeforeUnmount(stop)
function start(){
 reset();busy.value=true
 const w=new Worker(new URL('./accuracy.worker.mjs',import.meta.url),{type:'module'})
 worker=w
 w.onerror=()=>{error.value='検証用の計算を開始できません。';stop()}
 w.onmessage=({data:d})=>{
  if(w!==worker)return
  if(d.progress)progress.value=d.progress
  if(d.error){error.value='計算範囲またはメモリの上限を確認してください。'+d.error;stop()}
  if(d.done)stop()
  if(!d.rows)return
  const a=d.rows,base=rows.value[0]?.raw||a
  const ok=a.every(r=>r.ok),valid=ok&&base.every(r=>r.ok)
  const changes=valid?a.map((r,i)=>1000*((r.energy-a[0].energy)-(base[i].energy-base[0].energy))):null
  if(valid)changes[0]=1000*(a[0].energy-base[0].energy)
  const force=valid&&a.every(r=>r.forces)?Math.max(...a.flatMap((r,i)=>r.forces.map((v,j)=>Math.hypot(...v.map((x,k)=>x-base[i].forces[j][k]))))):null
  rows.value.push({raw:a,ok,changes,force,value:a[0].value})
 }
 w.postMessage({key:key.value,inputs:JSON.parse(JSON.stringify(props.inputs)),factors:{cut:[1,1.5,2],mesh:[0,1,2],smear:[1,.75,.5]}[key.value]})
}
</script>
<template>
 <details class="accuracy"><summary>計算精度の検証 · 追加 SCF</summary>
 <p>構造を固定し、1条件ずつ変更します。{{inputs.length*3}} 回の SCF を別途実行します。元の結果は保持します。</p>
 <select v-model="key" :disabled="busy" aria-label="検証条件"><option v-for="(s,k) in labels" :value="k">{{s}}</option></select>
 <button class="action" @click="busy?stop():start()">{{busy?'検証を停止':'3 条件を計算'}}</button>
 <p v-if="busy" aria-live="polite">{{rows.length+1}} / 3　<span v-if="progress">{{names[progress.i]}} · SCF {{progress.it}} · R {{progress.residual.toExponential(2)}}</span></p>
 <p v-if="error" role="alert">{{error}}</p>
 <template v-if="rows.length">
 <p>最初の条件からの変化（meV / セル）。先頭列は全エネルギー、残りは始点に対するエネルギー差の変化です。力は同じ原子での差の最大ノルムです。</p>
 <div style="overflow:auto"><table><thead><tr><th>{{labels[key]}}</th><th v-for="name in names">{{name}}</th><th>最大 Δ力 (eV/Å)</th><th>SCF</th></tr></thead>
 <tbody><tr v-for="r in rows"><td>{{+r.value.toPrecision(6)}}</td><td v-for="(_,i) in inputs">{{r.changes?.[i].toFixed(3)??'—'}}</td><td>{{r.force?.toFixed(4)??'—'}}</td><td>{{r.ok?'収束':'未収束'}}</td></tr></tbody></table></div>
 <PathPlot v-if="rows.length>1&&rows.every(r=>r.changes)" :series="graph" :xlabel="labels[key]" ylabel="変化 (meV)" />
 <div v-for="(n,i) in names" :style="{color:graph[i].color}">● {{n}}</div>
 <small>SCF の収束だけでは精度を保証できません。未収束点を含む比較は省きます。占有幅の変更は電子占有自体も変えます。</small>
 </template></details>
</template>
<style scoped>
.accuracy{margin:14px 0;border:1px solid var(--vp-c-divider);padding:12px;border-radius:10px;min-width:0;font-size:14px}
summary{cursor:pointer;font-weight:650}select,button{margin:6px 6px 6px 0;border:1px solid var(--vp-c-divider);padding:7px;border-radius:8px}td,th{padding:5px;white-space:nowrap;text-align:right}
</style>
