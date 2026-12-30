<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {computed,ref,watch,onBeforeUnmount,toRaw} from 'vue'
import Plot from './Plot.vue'
import {potentials} from './presets.mjs'
import {download,csvBlob} from '../simulation-files.mjs'
const props=defineProps({p:Object,disabled:Boolean})
const rows=ref([]),busy=ref(false),error=ref(''),ml=ref(false),nve=ref(false)
const curves=computed(()=>rows.value.filter(r=>r.points))
const picked=ref([0,1])
function curve(i){
 const points=curves.value[picked.value[i]]?.points
 if(!points)return
 const min=Math.min(...points.map(([,e])=>e))
 return points.map(([v,e])=>[v,1000*(e-min)])
}
const columns={a:'a₀ (Å)',v0:'V₀ (Å³/atom)',B:'B (GPa)',coh:'E₍coh₎ (eV)',vac:'Eᵥ (eV)',surface:'γₓ (J/m²)',ms:'ms',drift:'ΔE (meV/atom)'}
let worker
function stop(){meter.end();
 worker?.terminate()
 worker=null;busy.value=false
}
function clear(){
 stop();rows.value=[];picked.value=[0,1];error.value=''
}
watch([()=>props.p,ml,nve],clear,{deep:true})
onBeforeUnmount(stop)
function run(){
 clear()
 const w=new Worker(new URL('./compare.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.row)rows.value.push(data.row)
  if(data.error)error.value=data.error
  if(data.done||data.error){meter.end(data.error?'error':'complete');stop()}
 }
 w.onerror=()=>{if(worker===w){meter.end('error');error.value='計算できません。ページを再読み込みしてください。';stop()}}
 meter.start();w.postMessage({p:toRaw(props.p),ml:ml.value,nve:nve.value})
}
function save(){
 const {material,count,seed,initial,dt}=props.p
 const out=[['material','N','seed','T_K','dt_fs','model','V_A3_atom','E_eV_atom','P_GPa',...Object.values(columns)]]
 for(const row of rows.value)for(const point of row.points??[])
  out.push([material,count,seed,initial,dt,row.key,...point,...Object.keys(columns).map(k=>row[k])])
 download('md-'+material+'-comparison.csv',csvBlob(out))
}
</script>
<template>
 <details class="compare" data-playback>
  <summary>同じ初期構造でポテンシャルを比較</summary>
  <p>入力中の配置を固定し、体積を 88 ～ 112% に変えて9点で静的エネルギーを計算します。最小点付近の3点から格子定数、原子体積、体積弾性率を推定します。</p>
  <div class="controls">
   <label><input type="checkbox" v-model="nve"> NVE 20 ステップの全エネルギー変化</label>
   <label><input type="checkbox" v-model="ml"> DPA を含める（同じ PC の md_dpa.py に構造を送信）</label>
  </div>
  <div class="controls">
   <button v-if="!busy" :disabled="disabled" @click="run">物性を計算</button>
   <button v-else @click="stop">停止</button>
   <button v-if="rows.some(r=>r.points)" @click="save">E–V · CSV</button>
  </div>
  <p v-if="error" role="alert">{{error}}</p>
  <template v-if="rows.length">
   <div class="scroll">
    <table>
     <thead><tr><th>{{p.material}}</th><th v-for="(label,k) in columns" :key="k" v-show="k!=='drift'||nve">{{label}}</th></tr></thead>
     <tbody><tr v-for="row in rows" :key="row.key">
      <th>{{potentials[row.key]}}</th>
      <td v-for="(_,k) in columns" :key="k" v-show="k!=='drift'||nve">{{row[k]?.toPrecision(5)??'—'}}</td>
     </tr></tbody>
    </table>
   </div>
   <template v-for="row in rows" :key="row.key">
    <p v-if="row.error||row.warning">{{potentials[row.key]}} · {{row.error||row.warning}}</p>
   </template>
   <div v-if="curves.length" class="curves">
    <div class="controls">
     <label v-for="(line,i) in ['━','┄']" :key="line" v-show="!i||curves.length>1">
      <span :style="{color:i?'#e98c36':'var(--accent)'}">{{line}}</span>
      <select v-model="picked[i]" :aria-label="'E–V '+(i+1)">
       <option v-for="(row,j) in curves" :key="row.key" :value="j">{{potentials[row.key]}}</option>
      </select>
     </label>
    </div>
    <strong>E − Eₘᵢₙ (meV/atom)</strong>
    <Plot :points="curve(0)" :reference="curve(1)" axis="V (Å³/atom)" read-only/>
   </div>
   <p>— は適用外または範囲内に極小がない場合です。格子定数は空孔のない標準格子に限ります。凝集・空孔形成・x 面の表面エネルギーは単元素の完全結晶で内部緩和を省いた古典モデルの値です。ms は静的評価1回の平均で、DPA は通信を含みます。</p>
  </template>
 </details>
</template>
<style scoped>
.compare{margin:16px 0;padding:12px 16px;border:1px solid var(--vp-c-divider);border-radius:10px;font-size:14px}
summary{cursor:pointer;font-weight:600}
.controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}
button{padding:5px 14px;border:1px solid var(--vp-c-brand-1);border-radius:6px;color:var(--vp-c-brand-1)}
.scroll{overflow-x:auto}
.curves{max-width:560px;margin:16px auto}
.curves select{max-width:100%;padding:4px}
table{white-space:nowrap;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:6px 9px;text-align:right;border-bottom:1px solid var(--vp-c-divider)}
p{color:var(--vp-c-text-2);line-height:1.65}
</style>
