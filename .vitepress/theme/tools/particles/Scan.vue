<script setup>
import {computed,ref,watch,nextTick} from 'vue'
import {heat} from '../em/view.mjs'
import Plot from '../md/Plot.vue'
import {name,fmt} from './display.mjs'
import {csv} from '../analysis.mjs'
const props=defineProps({p:Object,inputs:Array,result:Object,scan:Object,busy:Boolean,plasma:Boolean})
const emit=defineEmits(['run'])
const p=props.p
const keys=props.inputs.filter(v=>!v.opts&&!['seed','steps','warm','cycles','res','k','particles','cells','dt','nz','ions'].includes(v.key)&&(!p.imported||!['grains','n','h'].includes(v.key)))
const metrics=Object.keys(props.result.metrics)
const best=({spin:'M',alloy:'alpha',grain:'diameter',kinetic:'D',perc:'horizontal',orbit:'radius',pic:'maxField',sheath:'width',impact:'meanEnergy'})[p.mode]
const key=ref(metrics.includes(best)?best:metrics[0]),reps=ref(1),steps=ref(p.steps?Math.min(p.steps,{spin:5000,alloy:5000,grain:1000,kinetic:300000,perc:500}[p.mode]??p.steps):null),issue=ref(''),map=ref(),selection=ref(null)
const get=k=>keys.find(f=>f.key===k)
function make(k){
 if(!k)return {key:'',count:1}
 const f=get(k),v=p[k],span=Math.abs(v)*.3||1
 let a=Math.max(f.lo,v-span),b=Math.min(f.hi,v+span)
 if(k==='fill'){a=.2;b=.85}
 if(k==='temp'&&p.model==='ferro'&&p.j===1){a=1.6;b=3.1}
 return {key:k,a:f.step?Math.floor(a):fmt(a),b:f.step?Math.ceil(b):fmt(b),count:6}
}
const initial=({spin:'temp',alloy:'temp',grain:'temp',kinetic:'kelvin',perc:'fill',orbit:'bz',pic:'density',sheath:'voltage',impact:'pressure'})[p.mode]
const x=ref(make(get(initial)?initial:keys[0].key)),y=ref(make(''))
function axis(o){
 if(!o.key)return {key:'',values:[0]}
 if(![o.a,o.b,o.count].every(Number.isFinite)||o.a===o.b||!Number.isInteger(o.count)||o.count<2||o.count>40)throw Error()
 const f=get(o.key),values=[]
 for(let i=0;i<o.count;i++){
  const t=o.a+(o.b-o.a)*i/(o.count-1),v=f.step?Math.round(t):t
  if(v<f.lo||v>f.hi)throw Error()
  if(!values.includes(v))values.push(v)
 }
 if(values.length<2)throw Error()
 return {key:o.key,values}
}
function run(){
 issue.value=''
 try{
  const a=axis(x.value),b=axis(y.value)
  if(a.key===b.key||!Number.isInteger(reps.value)||reps.value<1||reps.value>10||a.values.length*b.values.length*reps.value>400||steps.value!=null&&(!Number.isInteger(steps.value)||steps.value<10||steps.value>1e7))throw Error()
  emit('run',{key:key.value,x:a,y:b,reps:reps.value,steps:steps.value})
 }catch{issue.value='各軸2〜40点、異なる変数、範囲内の値、合計400計算以内で指定してください。'}
}
const points=computed(()=>props.scan?.rows.map(([u,,v])=>[u,v]))
const barrier=computed(()=>{
 if(props.scan?.key!=='D'||props.scan.x.key!=='kelvin'||props.scan.y.key)return null
 const a=points.value.filter(r=>r[1]>0).map(([t,d])=>[1/t,Math.log(d)])
 if(a.length<3)return null
 const x=a.reduce((s,r)=>s+r[0]/a.length,0)
 return -8.617333262e-5*a.reduce((s,r)=>s+(r[0]-x)*r[1],0)/a.reduce((s,r)=>s+(r[0]-x)**2,0)
})
const range=ref()
watch(()=>props.scan,async s=>{
 selection.value=null
 if(!s?.y.key)return
 await nextTick()
 range.value=heat(map.value,s.rows.map(row=>row[2]),s.x.values.length,s.y.values.length)
})
function select(e){
 const s=props.scan,b=map.value.getBoundingClientRect()
 selection.value=s.rows[Math.floor((e.clientX-b.left)/b.width*s.x.values.length)+s.x.values.length*Math.floor((e.clientY-b.top)/b.height*s.y.values.length)]
}
</script>
<template>
<section class="scan">
 <h2>パラメータスイープ</h2>
 <div class="cols">
  <label>評価量<select v-model="key" name="objective"><option v-for="k in metrics" :key="k" :value="k">{{name(p,k)}}</option></select></label>
  <label v-if="!plasma||p.mode==='pic'||p.mode==='impact'">独立シード数（1～10）<input name="reps" type="number" min="1" max="10" v-model.number="reps"></label>
  <div v-else></div>
  <label v-if="!plasma">1点あたりのステップ数<input name="scanSteps" type="number" min="10" max="10000000" v-model.number="steps"></label>
  <div v-if="!plasma"></div>
  <div v-for="(o,i) in [x,y]" :key="i">
   <label>{{i?'Y':'X'}}<select :name="'scan'+i" :value="o.key" @change="Object.assign(o,make($event.target.value))">
    <option v-if="i" value="">なし（1変数）</option>
    <option v-for="v in keys" :key="v.key" :value="v.key">{{v.name}}</option>
   </select></label>
   <div v-if="o.key" class="bounds">
    <label>開始<input type="number" step="any" v-model.number="o.a"></label><label>終了<input type="number" step="any" v-model.number="o.b"></label><label>点数<input type="number" min="2" max="40" v-model.number="o.count"></label>
   </div>
  </div>
 </div>
 <button v-if="!plasma&&get('n')" class="action" :disabled="busy" @click="x=make('n');y=make('');reps=4">有限サイズ比較を設定（4 シード）</button>
 <button data-bs-run class="action" :disabled="busy" @click="run">範囲を計算</button>
 <p v-if="issue" role="alert">{{issue}}</p>
 <div v-if="scan">
  <h3>{{name(p,scan.key)}}</h3>
  <template v-if="scan.y.key">
   <canvas ref="map" width="750" height="380" @click="select"/>
   <p>X → <span>{{get(scan.x.key).name}}</span> {{fmt(scan.x.values[0])}} … {{fmt(scan.x.values.at(-1))}}　Y ↓ <span>{{get(scan.y.key).name}}</span> {{fmt(scan.y.values[0])}} … {{fmt(scan.y.values.at(-1))}}</p>
   <p v-if="range">Min {{fmt(range.lo)}}　Max {{fmt(range.hi)}}</p>
   <p v-if="selection">X · Y · Z · SE　{{selection.map(fmt).join(' · ')}}</p>
  </template>
  <template v-else>
   <Plot precise :errors="scan.reps>1?scan.rows.map(row=>row[3]):undefined" :points="points" :axis="get(scan.x.key).name"/>
   <p v-if="scan.reps>1">帯は独立 {{scan.reps}} シードの平均 ± 標準誤差です。</p>
   <p v-if="barrier!=null"><span>見かけの活性化エネルギー（Arrhenius 近似）</span>　{{fmt(barrier)}} eV</p>
   <table><thead><tr><th>{{get(scan.x.key).name}}</th><th>{{name(p,scan.key)}}</th><th v-if="scan.reps>1">SE</th></tr></thead>
    <tbody><tr v-for="row in scan.rows" :key="row[0]"><td>{{fmt(row[0])}}</td><td>{{fmt(row[2])}}</td><td v-if="scan.reps>1">{{fmt(row[3])}}</td></tr></tbody></table>
  </template>
  <p v-if="scan.flagged" class="problem">{{scan.flagged}} <span>条件に精度上の注意があります。個別に再計算してください。</span></p>
  <button class="action" @click="csv('scan',[[scan.x.key,scan.y.key||'unused',scan.key,'SE'],...scan.rows])">スイープ CSV</button>
 </div>
</section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.cols,.bounds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bounds{grid-template-columns:repeat(3,minmax(0,1fr))}
canvas,svg{display:block;width:min(100%,680px);margin:12px auto;cursor:crosshair}
h3,p{margin:12px 0;font-size:14px}table{width:100%;font-size:14px;margin-bottom:12px}td,th{text-align:center;padding:5px;border-bottom:1px solid var(--line)}
@media(max-width:660px){.cols{grid-template-columns:1fr}}
</style>
