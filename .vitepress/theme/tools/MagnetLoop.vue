<script setup>
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {ref,shallowRef,computed,toRaw,watch,onBeforeUnmount} from 'vue'
import {waveform,frequencies} from './magnetics.mjs'
import {loopKeys,loopFields,sampleValues,fieldAt,loopStats,predictLoop,loopError,loopRows} from './magnet-loop.mjs'
import demoData from './magnet-loop-example.json'
import {download,csvBlob,chartPng} from './simulation-files.mjs'
const props=defineProps({p:Object,busy:Boolean,invalid:Boolean,workerUrl:String})
const emit=defineEmits(['running'])
const demo=ref(true),key=ref('hx'),lo=ref(440),hi=ref(560),count=ref(4),x=ref(500)
const drive=ref('sine'),freq=ref(1),warm=ref(0)
const fields={hx:'μ₀H₀ (mT)',alpha:'α',ms:'Mₛ (kA/m)',K:'K (kJ/m³)',A:'A (pJ/m)',t:'t (nm)',coupling:'Aᵢⱼ / A'}
const base=computed(()=>demo.value?demoData.base:{...props.p,zeeman:true,waveform:drive.value,
 frequencyGHz:freq.value,hx:props.p.hx>0?props.p.hx:500})
const learned=shallowRef(null),refs=shallowRef({}),job=ref(false),progress=ref(0),error=ref(''),svg=ref()
const knots=computed(()=>demo.value?demoData.train:learned.value)
const pred=computed(()=>knots.value&&predictLoop(knots.value,x.value))
const query=computed(()=>({...base.value,[key.value]:x.value}))
const refMx=computed(()=>pred.value&&!pred.value.anchor&&(refs.value[x.value]||(demo.value&&demoData.test[x.value])))
const metrics=computed(()=>pred.value&&loopStats(query.value,pred.value.mx,pred.value.supported))
const exact=computed(()=>refMx.value&&loopStats(query.value,refMx.value))
const scores=computed(()=>refMx.value&&loopError(pred.value.mx,refMx.value))
const fmt=v=>v==null?'—':Number(v.toPrecision(5))
const items=[['hc','μ₀Hc (mT)'],['hd','μ₀H↓ (mT)'],['hu','μ₀H↑ (mT)'],['rd','mᵣ ↓'],['ru','mᵣ ↑'],['gap','|Δmₓ|']]
const points=m=>m.map((v,i)=>(248+194*fieldAt(query.value,i)/query.value.hx).toFixed(3)+','+(130-102*v).toFixed(3)).join(' ')
const values=computed(()=>{
 try{return sampleValues(base.value,key.value,lo.value,hi.value,count.value)}
 catch{return null}
})
let worker
function stop(){meter.end();worker?.terminate();worker=null;job.value=false;emit('running',false)}
function clear(){stop();learned.value=null;refs.value={};error.value=''}
function range(){
 const [a,b]=loopFields[key.value],v=Number(base.value[key.value])
 const d=Math.abs(v)*.12||(key.value==='K'?10:.1)
 lo.value=fmt(Math.max(a,v-d));hi.value=fmt(Math.min(b,v+d,key.value==='t'?Math.min(props.p.lx,props.p.ly)/2:b))
 x.value=(lo.value+hi.value)/2
}
function reset(){
 clear()
 drive.value=waveform(props.p)==='triangle'?'triangle':'sine'
 freq.value=props.p.frequencyGHz??1
 warm.value=0;count.value=4;key.value='hx';range()
}
watch(demo,reset)
watch(()=>props.p,(p,previous)=>{
 if(demo.value)return
 if(p!==previous)return reset()
 clear()
 if(!loopKeys(p).includes(key.value))key.value='hx'
},{deep:true})
watch([key,()=>base.value[key.value]],()=>{if(!demo.value)range()})
watch([lo,hi,count,drive,freq,warm,key],clear)
onBeforeUnmount(stop)
function run(check){
 const list=check?[x.value]:values.value
 if(!list||job.value||props.busy)return
 if(!check){learned.value=null;refs.value={};x.value=(lo.value+hi.value)/2}
 progress.value=0;error.value='';job.value=true;emit('running',true)
 function fail(message){meter.end('error');error.value=message;stop()}
 try{
  const w=new Worker(props.workerUrl,{type:'module'})
  worker=w
  w.onerror=()=>{if(w===worker)fail('計算を開始できません。再読み込みしてください。')}
  w.onmessage=({data})=>{
   if(w!==worker)return
   if(data.error)return fail(data.error)
   if(!data.knots){progress.value=Math.floor((data.index+data.percent/100)*100/list.length);return}
   if(check)refs.value={...refs.value,[list[0]]:data.knots[0].mx}
   else learned.value=data.knots
   meter.end('complete');stop()
  }
  meter.start();w.postMessage({task:'hysteresis',base:demo.value?demoData.base:{...toRaw(props.p),waveform:drive.value,frequencyGHz:freq.value,zeeman:true,hx:base.value.hx},key:key.value,values:list,warm:warm.value})
 }catch(e){fail(e.message)}
}
function csv(){
 download('llg-loop.csv',csvBlob(loopRows(query.value,warm.value,key.value,x.value,pred.value,refMx.value)))
}
async function png(){
 const legend=[{label:pred.value.anchor?'Training':'Prediction',color:'#087e78'}]
 if(refMx.value)legend.push({label:'LLG',color:'#d26128',dash:[6,4]})
 try{download('llg-loop.png',await chartPng({svg:svg.value,title:'LLG · '+fields[key.value]+' = '+x.value+
   ' · '+waveform(base.value)+' · '+base.value.frequencyGHz+' GHz',legend}))}
 catch(e){error.value=e.message}
}
</script>
<template>
 <details class="loops">
  <summary>ヒステリシス曲線の予測 <small>LLG · μ₀Hc · mᵣ</small></summary>
  <div class="layout">
   <div>
    <div class="tabs">
     <button :aria-pressed="demo" @click="demo=true">Fe の検証例</button>
     <button :aria-pressed="!demo" @click="demo=false">現在の条件で作成</button>
    </div>
    <template v-if="demo">
     <p>Fe 自由膜・楕円 36 × 24 × 3 nm<br>12 × 8 セル · 1 GHz · μ₀Hᵧ = 10 mT</p>
     <p>正弦波の振幅を変えて予測します。下の計算条件から独立した検証例です。</p>
    </template>
    <template v-else>
     <p>下の構造・材料・初期磁化を使い、ここで指定した波形で x 方向に掃引します。反磁場が有効な場合は毎回評価します。</p>
     <p>{{p.material}} · {{p.lx}} × {{p.ly}} nm · μ₀Hᵧ = {{p.hy}} mT · μ₀H𝓏 = {{p.hz}} mT</p>
     <fieldset :disabled="job">
      <label>掃引波形<select v-model="drive"><option value="sine">正弦波</option><option value="triangle">三角波</option></select></label>
      <label>周波数<select name="loopFrequency" v-model="freq"><option v-for="f in frequencies" :key="f" :value="f">{{f}} GHz</option></select></label>
      <label>予測する変数<select name="loopKey" v-model="key"><option v-for="k in loopKeys(p)" :key="k" :value="k">{{fields[k]}}</option></select></label>
      <label>予備周期数<select v-model="warm"><option v-for="v in [0,1,2]" :key="v" :value="v">{{v}}</option></select></label>
      <label>下限<input type="number" name="loopMin" v-model.number="lo" step="any"></label>
      <label>上限<input type="number" name="loopMax" v-model.number="hi" step="any"></label>
      <label>学習曲線数<select v-model="count"><option v-for="v in [4,6,10]" :key="v" :value="v">{{v}}</option></select></label>
      <button class="primary" :disabled="invalid||!values||busy" @click="run(false)">モデル作成</button>
     </fieldset>
     <p v-if="key!=='hx'">μ₀H₀ = {{base.hx}} mT</p>
     <p v-if="['layers','nano'].includes(p.mode)&&!['hx','coupling'].includes(key)">材料定数は第1層または母相だけを変更します。</p>
     <p v-if="invalid||!values" class="notice">計算条件と予測範囲を確認してください。</p>
     <p v-else>学習時に指定本数の LLG 計算を行います。大きな格子や低周波では時間がかかります。</p>
    </template>
    <div v-if="job" role="status">
     <progress max="100" :value="progress"></progress> {{progress}} %
     <button @click="stop">中止</button>
    </div>
    <p v-if="error" role="alert">{{error}}</p>
    <template v-if="knots">
     <p><b>学習点</b>　{{knots.map(k=>fmt(k.value)).join(' / ')}}</p>
     <label><b>予測条件</b>　{{fields[key]}}
      <input name="loopValue" type="number" :disabled="job" v-model.number="x" :min="lo" :max="hi" step="any">
     </label>
     <input type="range" :disabled="job" :min="lo" :max="hi" :step="(hi-lo)/240" v-model.number="x" :aria-label="fields[key]">
     <div v-if="demo" class="samples">
      <span>検証点</span>
      <button v-for="v in [460,500,540]" :key="v" :disabled="job" :aria-pressed="x===v" @click="x=v">{{v}}</button>
     </div>
     <p v-if="!pred" class="notice">学習範囲内の数値を指定してください。</p>
     <p v-else-if="pred.anchor">学習に使った曲線です。点の間で予測できます。</p>
     <button v-else-if="!refMx&&!job" class="primary" :disabled="busy" @click="run(true)">通常 LLG で検証</button>
    </template>
   </div>
   <div v-if="pred" class="plot">
    <div class="legend">
     <b>平均 mₓ</b>
     <span class="model">{{pred.anchor?'学習曲線':'予測'}}</span>
     <span v-if="refMx" class="direct">通常 LLG</span>
     <button @click="csv">CSV</button><button @click="png">PNG</button>
    </div>
    <svg ref="svg" viewBox="0 0 474 291" role="img" aria-label="動的ヒステリシス曲線">
     <g v-for="v in [-1,-.5,0,.5,1]" :key="v">
      <path :d="'M54 '+(130-v*102)+'H442 M'+(248+194*v)+' 28V232'" fill="none" stroke="currentColor" :opacity="v===0 ? .5 : .14"/>
      <text x="45" :y="135-v*102" text-anchor="end">{{v}}</text>
      <text :x="248+194*v" y="254" text-anchor="middle">{{fmt(v*query.hx)}}</text>
     </g>
     <text x="248" y="282" text-anchor="middle">μ₀Hₓ (mT)</text>
     <text x="34" y="15">mₓ</text>
     <polyline :points="points(pred.mx)" fill="none" stroke="#087e78" stroke-width="3.3"/>
     <polyline v-if="refMx" :points="points(refMx)" fill="none" stroke="#d26128" stroke-width="2" stroke-dasharray="6 4"/>
    </svg>
    <div class="scores" v-if="scores"><b>RMSE　{{fmt(scores.rmse)}}</b>　max |Δmₓ|　{{fmt(scores.max)}}</div>
    <table>
     <thead><tr><th></th><th>{{pred.anchor?'学習曲線':'予測'}}</th><template v-if="exact"><th>通常 LLG</th><th>絶対差</th></template></tr></thead>
     <tbody><tr v-for="[k,name] in items" :key="k">
      <th>{{name}}</th><td>{{fmt(metrics[k])}}</td>
      <template v-if="exact"><td>{{fmt(exact[k])}}</td><td>{{exact[k]==null||metrics[k]==null?'—':fmt(Math.abs(exact[k]-metrics[k]))}}</td></template>
     </tr></tbody>
    </table>
    <p>↓ 減磁　↑ 増磁　|Δmₓ| は始点と終点の差です。</p>
    <p v-if="metrics.hc==null||exact?.hc===null||(!pred.anchor&&pred.aligned!==2)" class="notice">反転が一意でない枝があります。保磁力の解釈には通常計算での確認が必要です。</p>
    <p v-if="metrics.gap>.01||exact?.gap>.01" class="notice">ループが閉じていません。予備周期数を増やして確認してください。</p>
   </div>
   <div v-else class="empty">
    <b>動的ヒステリシス曲線</b>
    <p>モデル作成後、学習点の間で条件を変えると予測が更新されます。</p>
   </div>
  </div>
  <details class="theory">
   <summary>予測の原理と適用範囲</summary>
   <p>通常の LLG 計算で得た曲線から、指定値を挟む2本を使って区分線形補間します。予備周期の後、ゼロ磁場から正の最大磁場まで進め、正の最大値 → 負の最大値 → 正の最大値の1周期を401点で評価します。</p>
   <p>各枝で両方の曲線が一度ずつ反転するときは、零交差の位相を補間してから、反転前後の時間軸をそれぞれ伸縮して磁化を補間します。それ以外の枝は同じ位相で補間します。学習範囲外には外挿しません。</p>
   <p>μ₀Hc は両枝の零交差磁場の差の絶対値の半分です。mᵣ はゼロ磁場での規格化平均磁化です。いずれも指定周波数での動的な値です。RMSE は同じ位相の通常計算に対する401点の二乗平均平方根誤差です。</p>
   <p>反転機構が変化する条件では誤差が大きくなります。学習点の間で通常 LLG と照合し、必要に応じて予測範囲を狭めてください。</p>
  </details>
 </details>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./surrogate-ui.css"></style>
