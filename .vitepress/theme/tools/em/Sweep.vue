<script setup>
import {ref,computed,watch,nextTick} from 'vue'
import Plot from '../md/Plot.vue'
import {csv} from '../analysis.mjs'
import {label,controls,opts,range,wave} from './controls.mjs'
import {heat,fmt,metricName} from './view.mjs'
const props=defineProps({p:Object,r:Object,busy:Boolean,scan:Object})
const emit=defineEmits(['run','clear'])
const p=props.p,layer=p.mode==='layers'
const keys=controls(p).flat().filter(k=>!opts[k]&&!(p.disp==='measured'&&['eps','mu','sigma'].includes(k))&&!['steps','n','probeX','probeY','start','end','maxIter','tolerance'].includes(k)&&(!layer||['freq','thick','eps','mu','sigma','sub','pole','damp','strength'].includes(k)))
const metrics=(layer?['RL','A','R','T',...(p.back==='pec'?[]:['SE'])]:Object.keys(props.r.metrics)).filter(k=>!['Q','iterations','residual'].includes(k))
const metric=ref(metrics[0]),map=ref(),selected=ref(null),issue=ref('')
const make=k=>{
 if(!k)return {key:'',count:1}
 if(k==='freq'&&layer)return {key:k,a:p.start,b:p.end,count:25}
 const [l,h,step]=range(p,k),v=p[k]
 const d=Math.abs(v)*.35||(k==='angle'?30:1)
 const lo=Math.max(l,v-d),hi=Math.min(h,v+d)
 return {key:k,a:step?l+Math.floor((lo-l)/step)*step:lo,b:step?l+Math.ceil((hi-l)/step)*step:hi,count:layer?15:wave(p)?4:6}
}
const x=ref(make(layer?'thick':keys[0])),y=ref(make(layer?'freq':''))
function values(o){
 if(!o.key)return {key:'',values:[0]}
 if(![o.a,o.b,o.count].every(Number.isFinite)||!Number.isInteger(o.count)||o.count<2||o.count>60||o.a===o.b)throw Error()
 const [lo,,s]=range(p,o.key)
 return {key:o.key,values:[...new Set(Array.from({length:o.count},(_,i)=>{
  const a=o.a+(o.b-o.a)*i/(o.count-1)
  return s?lo+Math.round((a-lo)/s)*s:a
 }))]}
}
function run(){
 issue.value=''
 try{
  const a=values(x.value),b=values(y.value)
  if(a.key===b.key||a.values.length<2||b.key&&b.values.length<2||a.values.length*b.values.length>900)throw Error()
  emit('run',{x:a,y:b,metric:metric.value})
 }catch{issue.value='異なる変数と範囲を指定してください。各軸2〜60点、合計900点までです。'}
}
const plot=computed(()=>props.scan?.rows.map(([u,,v])=>[u,v]))
const extremes=computed(()=>{
 const rows=props.scan.rows
 return [rows.reduce((a,b)=>a[2]<b[2]?a:b),rows.reduce((a,b)=>a[2]>b[2]?a:b)]
})
watch(()=>props.scan,async s=>{
 selected.value=null
 if(!s?.y.key)return
 await nextTick()
 heat(map.value,s.rows.map(row=>row[2]),s.x.values.length,s.y.values.length)
})
function select(e){
 const s=props.scan,b=map.value.getBoundingClientRect()
 const i=Math.floor((e.clientX-b.left)/b.width*s.x.values.length),j=Math.floor((e.clientY-b.top)/b.height*s.y.values.length)
 selected.value=s.rows[i+j*s.x.values.length]
}
function coordinates(row){return row.filter((_,i)=>i!==1||props.scan.y.key).map(fmt).join(' · ')}
</script>
<template>
<section>
 <h2>パラメータスイープ</h2>
 <label>評価量<select v-model="metric" name="objective"><option v-for="k in metrics" :key="k" :value="k">{{metricName(k,p)}}</option></select></label>
 <div class="axes">
  <div v-for="(o,i) in [x,y]" :key="i">
   <label>{{i?'Y':'X'}}<select :name="'sweep'+i" :value="o.key" @change="Object.assign(o,make($event.target.value))">
    <option v-if="i" value="">なし（1変数）</option>
    <option v-for="k in keys" :key="k" :value="k">{{label(p,k)}}</option>
   </select></label>
   <div v-if="o.key" class="limits">
    <label>開始<input type="number" step="any" v-model.number="o.a"></label><label>終了<input type="number" step="any" v-model.number="o.b"></label><label>点数<input type="number" min="2" max="60" v-model.number="o.count"></label>
   </div>
  </div>
 </div>
 <button data-bs-run class="action" :disabled="busy" @click="run">範囲を計算</button>
 <p v-if="issue" role="alert">{{issue}}</p>
 <div v-if="scan">
  <h3>{{metricName(scan.metric,p)}}</h3>
  <template v-if="scan.y.key">
   <canvas ref="map" width="800" height="380" @click="select"/>
   <p>X → <span>{{label(p,scan.x.key)}}</span> {{fmt(scan.x.values[0])}} … {{fmt(scan.x.values.at(-1))}}　Y ↓ <span>{{label(p,scan.y.key)}}</span> {{fmt(scan.y.values[0])}} … {{fmt(scan.y.values.at(-1))}}</p>
  </template>
  <Plot v-else :points="plot" :axis="label(p,scan.x.key)"/>
  <p>Min　{{coordinates(extremes[0])}}　Max　{{coordinates(extremes[1])}}</p>
  <p v-if="selected">X · Y · Z　{{coordinates(selected)}}</p>
  <p v-if="scan.flagged" class="problem">{{scan.flagged}} <span>条件に精度上の注意があります。個別に再計算してください。</span></p>
  <button class="action" @click="csv('sweep',[[scan.x.key,scan.y.key||'unused',scan.metric],...scan.rows])">スイープ CSV</button>
 </div>
</section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.axes,.limits{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.limits{grid-template-columns:repeat(3,minmax(0,1fr))}
canvas,svg{display:block;width:min(100%,650px);margin:12px auto;cursor:crosshair}
h3,p{margin:12px 0;font-size:14px}
@media(max-width:660px){.axes{grid-template-columns:1fr}}
</style>
