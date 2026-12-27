<script setup>
import {computed,ref,shallowRef,watch} from 'vue'
import {frameIndex} from './plot-position.mjs'
const props=defineProps({frames:Array,pos:Number,settings:Object,labels:Object,preferred:String,busy:Boolean})
const emit=defineEmits(['seek'])
const svg=ref(),axis=ref('step'),metric=ref(''),reference=shallowRef(null),compare=ref(false)
const keys=computed(()=>Object.keys(props.labels))
watch(keys,options=>{
 if(!options.includes(metric.value))metric.value=options.includes(props.preferred)?props.preferred:options[0]
},{immediate:true})
const label=computed(()=>props.labels[metric.value])
const format=x=>Number(x.toPrecision(5))
const rows=computed(()=>props.frames.map(f=>({
 step:f.step,time:f.time,value:f.metrics?f.metrics[metric.value]:metric.value==='solid'?100*f.solid:f[metric.value]
})))
const current=computed(()=>rows.value[props.pos])
function retain(){
 reference.value={key:metric.value,label:label.value,rows:rows.value,settings:{...props.settings}}
 compare.value=true
}
const overlay=computed(()=>compare.value&&reference.value?.key===metric.value&&reference.value.label===label.value?reference.value.rows:null)
const legend=computed(()=>overlay.value?[{label:'今回',color:'#8255dc'},{label:'比較用',color:'#13857a',dash:[5,3]}]:[])
const chart=computed(()=>{
 const all=rows.value.concat(overlay.value||[])
 const values=all.map(r=>r.value)
 let lo=Math.min(...values),hi=Math.max(...values)
 if(hi-lo<1e-10*Math.max(1,Math.abs(hi))){
  const pad=Math.abs(hi)*.05||1
  lo-=pad;hi+=pad
 }
 if(metric.value==='solid'){lo=0;hi=100}
 const max=Math.max(axis.value==='step'?props.settings.steps:0,...all.map(r=>r[axis.value]))||1
 const x=r=>82+366*r[axis.value]/max
 const y=r=>154-136*(r.value-lo)/(hi-lo)
 const points=list=>list.map(r=>x(r)+','+y(r)).join(' ')
 return {lo,hi,max,x,y,points}
})
function seek(e){
 if(props.busy||rows.value.length<2)return
 emit('seek',frameIndex(e,rows.value,chart.value.max,82,366,axis.value))
}
defineExpose({svg,legend,metric,label})
</script>
<template>
 <div class="history" data-playback>
  <div class="selectors">
   <label>評価量<select v-model="metric"><option v-for="k in keys" :value="k" :key="k">{{labels[k]}}</option></select></label>
   <label>横軸<select v-model="axis"><option value="step">ステップ</option><option value="time">無次元時間</option></select></label>
  </div>
  <p class="reading">{{label}}　<strong>{{format(current.value)}}</strong></p>
  <svg ref="svg" viewBox="0 0 480 204" role="img" :aria-label="label+'の推移'" @click="seek">
   <g v-for="q in [0,.25,.5,.75,1]" :key="q">
    <path :d="'M82 '+(154-136*q)+'h366'" stroke="currentColor" opacity=".15"/>
    <text x="74" :y="158-136*q" text-anchor="end">{{format(chart.lo+q*(chart.hi-chart.lo))}}</text>
    <text :x="82+366*q" y="174" text-anchor="middle">{{format(q*chart.max)}}</text>
   </g>
   <path d="M82 18V154H448" stroke="currentColor" opacity=".55" fill="none"/>
   <text x="265" y="198" text-anchor="middle">{{axis==='step'?'ステップ':'無次元時間'}}</text>
   <polyline v-if="overlay" :points="chart.points(overlay)" stroke="#13857a" fill="none" stroke-dasharray="5 3" stroke-width="2.4"/>
   <polyline :points="chart.points(rows)" stroke="#8255dc" fill="none" stroke-width="2.5"/>
   <path :d="'M'+chart.x(current)+' 18v136'" stroke="currentColor" stroke-dasharray="3 3"/>
   <circle :cx="chart.x(current)" :cy="chart.y(current)" r="4.5" fill="#8255dc"/>
  </svg>
  <p v-if="rows.length===1">計算後に推移が表示されます。</p>
  <p v-else-if="!busy">グラフをクリックすると、その時点の組織を表示します。</p>
  <details class="fold">
   <summary>条件を変えて重ね書き<small v-if="reference">保持中　{{reference.label}} · {{reference.rows.at(-1).step}} ステップ</small></summary>
   <p>曲線を保持してから条件を変え、同じモデルで再計算します。モデルを変えると保持した曲線は消えます。</p>
   <button type="button" class="action" :disabled="busy||rows.length<2" @click="retain">{{reference?'比較曲線を更新':'現在の曲線を保持'}}</button>
   <template v-if="reference">
    <button type="button" class="action" @click="reference=null">解除</button>
    <p v-if="reference.settings.key&&reference.settings.key!==settings.key">比較元の合金　{{reference.settings.key}}</p>
    <label v-if="reference.key===metric&&reference.label===label" class="toggle"><input v-model="compare" type="checkbox">比較曲線を重ねる（破線）</label>
    <button v-else class="action" @click="metric=reference.key;compare=true" :disabled="labels[reference.key]!==reference.label">{{reference.label}}に切替</button>
   </template>
  </details>
  <p v-if="overlay">実線は今回、破線は保持した結果です。時系列CSVには今回の値を保存します。</p>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./simulation-ui.css"></style>
<style scoped>
.history{min-width:0;font-size:13px;color:var(--muted)}
.selectors{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:10px}
select{margin-top:4px}
.reading{margin:8px 0;color:var(--vp-c-text-1);font-size:15px}
strong{color:var(--accent);font-size:22px;font-variant-numeric:tabular-nums}
svg{display:block;width:100%;font-size:13px;fill:currentColor;cursor:crosshair;margin-bottom:6px}
.action{margin:6px 6px 6px 0}
.toggle{display:flex;gap:8px;align-items:center;cursor:pointer}
.toggle input{width:16px;height:16px;appearance:auto}
@media(max-width:450px){.selectors{grid-template-columns:1fr}}
</style>
