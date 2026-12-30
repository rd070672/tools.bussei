<script setup>
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {ref,shallowRef,computed,onBeforeUnmount,watch,nextTick} from 'vue'
import {variables,variable,targets,plan,reconstruct,compare,average} from './phase-pod.mjs'
import {paint,ramp} from './phase-display.mjs'
import {csvBlob,download,canvasPng} from './simulation-files.mjs'
const props=defineProps({p:Object,busy:Boolean,invalid:Boolean})
const emit=defineEmits(['running'])
const key=ref(''),index=ref(0),lo=ref(0),hi=ref(1),count=ref(4),retain=ref(.9999)
const job=ref(false),progress=ref(0),err=ref(''),pos=ref(0),x=ref(0),animation=ref(false)
const model=shallowRef(null),reference=shallowRef(null),fitMs=ref(0),refMs=ref(0)
const fmt=x=>x==null?'—':Number(x.toPrecision(5))
const score=x=>x!=null&&x>.99999&&x<1?'1 − '+(1-x).toExponential(2):fmt(x)
const options=computed(()=>variables(props.p))
const fields=computed(()=>targets(props.p))
const title=computed(()=>fields.value.find(([i])=>i===index.value)?.[1])
const cfg=computed(()=>{
 try{return plan(props.p,key.value,lo.value,hi.value,count.value,index.value)}
 catch{return null}
})
let worker,timer
function pause(){clearInterval(timer);animation.value=false}
function stop(){meter.end();worker?.terminate();worker=null;job.value=false;emit('running',false);pause()}
function clear(){stop();model.value=null;reference.value=null;err.value=''}
function resetRange(){
 if(!key.value)return
 const [,a,b]=variable(key.value),v=Number(props.p[key.value]),d=Math.max(.02,Math.abs(v)*(props.p.mode==='solid' ? .02 : .05))
 lo.value=fmt(Math.max(a,v-d));hi.value=fmt(Math.min(b,v+d))
}
watch(()=>props.p,()=>{
 clear()
 if(!options.value.includes(key.value))key.value=options.value[0]||''
 if(!fields.value.some(([i])=>i===index.value))index.value=fields.value[0][0]
},{deep:true,immediate:true})
watch([key,()=>props.p[key.value]],resetRange,{immediate:true})
watch([key,index,lo,hi,count,retain],clear)
onBeforeUnmount(stop)
function run(check){
 if(job.value||props.busy||!cfg.value)return
 if(!check)clear()
 pause();job.value=true;emit('running',true);err.value='';progress.value=0
 function fail(message){meter.end('error');err.value=message;stop()}
 try{
  const w=new Worker(new URL('./phase-pod.worker.mjs',import.meta.url),{type:'module'})
  worker=w
  w.onerror=()=>{if(w===worker)fail('計算できません。ページを再読み込みしてください。')}
  w.onmessage=({data})=>{
   if(w!==worker)return
   if(data.error)return fail(data.error)
   if(data.progress!=null){progress.value=Math.floor(100*data.progress);return}
   if(data.model){
    model.value=data.model;fitMs.value=data.ms
    x.value=data.x;pos.value=data.ref.steps.length-1
   }
   reference.value={...data.ref,x:data.x};refMs.value=data.refMs
   meter.end('complete');stop()
  }
  meter.start();w.postMessage({p:{...props.p},key:key.value,index:index.value,lo:lo.value,hi:hi.value,
   count:count.value,retain:retain.value,value:check?x.value:null})
 }catch(e){fail(e.message)}
}
const size=computed(()=>props.p.n**2)
const prediction=computed(()=>{
 if(!model.value)return null
 const start=performance.now()
 const result=reconstruct(model.value,x.value,props.p,index.value,key.value)
 return result&&{...result,ms:performance.now()-start}
})
const checked=computed(()=>reference.value?.x===x.value)
const anchor=computed(()=>cfg.value?.some(v=>Math.abs(v-x.value)<1e-10))
function narrow(){
 const d=(hi.value-lo.value)/4
 const a=Math.max(lo.value,x.value-d),b=Math.min(hi.value,x.value+d)
 lo.value=a;hi.value=b
}
const part=(a,i)=>a.subarray(i*size.value,(i+1)*size.value)
const history=computed(()=>prediction.value&&reference.value.steps.map((step,i)=>{
 const y=part(prediction.value.data,i),item={step,time:reference.value.times[i],mean:average(y)}
 if(!checked.value)return item
 const ref=part(reference.value.data,i)
 return {...item,exact:average(ref),...compare(y,ref)}
}))
const stats=computed(()=>history.value?.[pos.value])
const high=computed(()=>Math.max(...history.value.map(r=>r.rmse)))
const images=computed(()=>{
 if(!prediction.value)return []
 const y=part(prediction.value.data,pos.value)
 const ref=checked.value&&part(reference.value.data,pos.value)
 const max=ref?Math.max(Math.max(...y),Math.max(...ref)):Math.max(...y)
 const min=ref?Math.min(Math.min(...y),Math.min(...ref)):Math.min(...y)
 const range=[min,max>min?max:min+1e-6],out=[{label:'予測',y,range}]
 if(ref)out.push({label:'通常計算',y:ref,range},{label:'絶対誤差',y:y.map((v,i)=>Math.abs(v-ref[i])),range:[0,stats.value.max||1e-12]})
 return out
})
const canvases=[]
function draw(){
 images.value.forEach(({y,range},i)=>{
  if(canvases[i])paint(canvases[i],{n:props.p.n},{fields:[y]},0,range)
 })
}
watch(x,pause)
watch(images,()=>nextTick(draw),{flush:'post'})
function play(){
 if(animation.value)return pause()
 if(pos.value===history.value.length-1)pos.value=0
 animation.value=true
 timer=setInterval(()=>{if(++pos.value>=history.value.length-1)pause()},260)
}
function save(grid){
 const n=props.p.n
 const header=grid?['step','x','y','prediction',...(checked.value?['reference','abs_error']:[])]:
 ['step','time','mean_prediction',...(checked.value?['mean_reference','RMSE','max_abs','R2']:[])]
 const rows=grid?Array.from({length:size.value},(_,i)=>[stats.value.step,i%n,n-1-Math.floor(i/n),...images.value.map(im=>im.y[i])]):
 history.value.map(r=>[r.step,r.time,r.mean,...(checked.value?[r.exact,r.rmse,r.max,r.r2]:[])])
 const params=[props.p.mode,index.value,key.value,x.value,lo.value,hi.value,count.value,model.value.basis.length,props.p.seed,Number(anchor.value)]
 download('phase-pod-'+(grid?'grid':'history')+'.csv',csvBlob([[...header,'mode','field_index','variable','value','min','max','count','rank','seed','is_training_point'],...rows.map(r=>[...r,...params])]))
}
async function saveMap(i){download('phase-pod-'+stats.value.step+'-'+i+'.png',await canvasPng(canvases[i]))}
</script>
<template>
 <details class="loops" @toggle="!$event.target.open&&pause()">
  <summary>組織の時間発展を予測 <small>時空間 POD サロゲート</small></summary>
  <div class="layout">
   <div>
    <p>下の計算条件と同じ初期シードで、1変数を変えた組織の時系列を学習します。範囲中央の通常計算を検証専用に確保します。</p>
    <fieldset :disabled="job">
     <label>予測する変数<select name="podKey" v-model="key"><option v-for="k in options" :key="k" :value="k">{{variable(k,p)[0]}}</option></select></label>
     <label>予測する分布<select name="podField" v-model="index"><option v-for="[i,name] in fields" :key="i" :value="i">{{name}}</option></select></label>
     <label>下限<input name="podLo" type="number" v-model.number="lo" step="any"></label>
     <label>上限<input name="podHi" type="number" v-model.number="hi" step="any"></label>
     <label>学習条件数<select v-model="count"><option v-for="n in [4,6,8]" :key="n" :value="n">{{n}}</option></select></label>
     <label>累積寄与率の目標<select v-model="retain"><option v-for="r in [.99,.999,.9999,1]" :key="r" :value="r">{{fmt(100*r)}}%</option></select></label>
    </fieldset>
    <p>{{p.n}} × {{p.n}} · {{p.steps}} step · {{Math.min(20,p.steps)+1}} <span>時点</span> · <span>通常計算</span> × {{count+1}}</p>
    <button class="primary" v-if="!job" :disabled="busy||!cfg||invalid" @click="run(false)">学習して中央で検証</button>
    <div v-else role="status"><progress max="100" :value="progress"></progress> {{progress}} %　<button @click="stop">中止</button></div>
    <p v-if="err||!cfg||invalid" role="alert">{{err||'計算条件と予測範囲を確認してください。'}}</p>
    <template v-if="model">
     <p><b>POD</b>　{{model.basis.length}} <span>モード</span> · {{model.retained>.99999&&model.retained<1?'> 99.999':fmt(model.retained*100)}} %<br><span>学習</span> {{fmt(fitMs)}} ms <template v-if="prediction">· <span>予測</span> {{fmt(prediction.ms)}} ms</template></p>
     <p><b>学習点</b>　{{cfg.map(fmt).join(' / ')}}</p>
     <label><b>予測条件</b>　{{variable(key,p)[0]}}
      <input type="number" name="podValue" :disabled="job" v-model.number="x" :min="lo" :max="hi" step="any">
     </label>
     <input type="range" :disabled="job" v-model.number="x" :min="lo" :max="hi" :step="(hi-lo)/240" :aria-label="variable(key,p)[0]">
     <p v-if="!prediction" class="notice">学習範囲内の数値を指定してください。</p>
     <p v-else-if="anchor">学習点での再構成です。点の間で予測できます。</p>
     <div v-else-if="!checked&&!job" class="samples">
      <button @click="x=reference.x">検証点に戻る</button>
      <button class="primary" :disabled="busy" @click="run(true)">通常計算で検証</button>
     </div>
    </template>
   </div>
   <div v-if="prediction" class="plot">
    <div class="legend"><b>{{title}}</b><button @click="save(false)">時系列 CSV</button><button @click="save(true)">分布 CSV</button></div>
    <div class="maps" :class="{single:!checked}">
     <div v-for="(im,i) in images" :key="i">
      <div><b>{{im.label}}</b> <button @click="saveMap(i)">PNG</button></div>
      <canvas :ref="el=>canvases[i]=el" :aria-label="im.label"/>
      <div class="scale" :style="{background:ramp('oxide')}"></div>
      <div class="ticks"><span>{{fmt(im.range[0])}}</span><span>{{fmt(im.range[1])}}</span></div>
     </div>
    </div>
    <div class="samples"><button @click="play">{{animation?'一時停止':'再生'}}</button>
     <input type="range" v-model.number="pos" min="0" :max="history.length-1" @input="pause" aria-label="予測時点">
     <span>{{stats.step}} step · t = {{fmt(stats.time)}}</span>
    </div>
    <template v-if="checked">
     <div class="scores"><b>RMSE　{{fmt(stats.rmse)}}</b>　R²　{{score(stats.r2)}}　max |Δ|　{{fmt(stats.max)}}</div>
     <svg viewBox="0 0 440 112" role="img" aria-label="予測誤差の時間変化">
      <path d="M84 12V87H416" fill="none" stroke="currentColor" opacity=".4"/>
      <text x="76" y="18" text-anchor="end">{{Number(high.toPrecision(3))}}</text><text x="76" y="86" text-anchor="end">0</text>
      <text x="84" y="106">0</text><text x="412" y="106" text-anchor="end">{{p.steps}} step</text><text x="6" y="54">RMSE</text>
      <polyline :points="history.map(r=>(84+332*r.step/p.steps)+','+(87-75*r.rmse/(high||1))).join(' ')" fill="none" stroke="#087e78" stroke-width="2.4"/>
      <circle :cx="84+332*stats.step/p.steps" :cy="87-75*stats.rmse/(high||1)" r="4" fill="#d26128"/>
     </svg>
     <p><span>通常計算</span> {{fmt(refMs)}} ms <template v-if="prediction.ms>0">· <span>速度比</span> {{fmt(refMs/prediction.ms)}}×</template> · <span>全時点の最大 RMSE</span> {{fmt(high)}}</p>
     <p class="notice" v-if="stats.r2!=null&&stats.r2<.95">この時点の R² は 0.95 未満です。学習範囲を狭め、局所誤差を確認してください。</p>
     <p class="notice" v-else-if="stats.max>.2*(images[0].range[1]-images[0].range[0])">最大誤差が表示範囲の20%を超えています。界面付近の分布を確認してください。</p>
     <button :disabled="job||hi-lo<1e-6" @click="narrow">予測条件の周囲に範囲を絞って設定し直す</button>
    </template>
    <p v-else>この条件は未検証です。通常計算で精度を確認できます。</p>
    <p><span>空間平均</span> {{fmt(stats.mean)}} <span v-if="checked"> / {{fmt(stats.exact)}} (PF)</span>
     <template v-if="prediction.drift!=null"> · <span>平均濃度の最大ずれ</span> {{fmt(prediction.drift)}}</template>
    </p>
   </div>
   <div v-else class="empty">
    <b>時空間 POD サロゲート</b>
    <p>学習が終わると予測・通常計算・絶対誤差の分布が並びます。予測と通常計算の色範囲は共通です。</p>
    <p>予測は選択した分布と保存時点に限定されます。初期条件や設定を変えると再学習が必要です。</p>
   </div>
  </div>
  <details class="theory">
   <summary>予測の原理と適用範囲</summary>
   <p>各条件の二次元分布を時刻順に連結し、条件間の平均を引きます。内積行列の固有ベクトルから変動の大きい順に直交基底を作る方法が固有直交分解（POD）です。各基底の係数を区分三次エルミート補間（PCHIP）し、平均分布に足し戻します。</p>
   <p>濃度の保存系では各時点の平均濃度を初期値に合わせます。相の割合と損傷度は 0 ～ 1 に制限し、き裂の損傷度は時間とともに減らないようにします。粒成長と再結晶は粒界指標を予測します。</p>
   <p>累積寄与率は学習データの変動を説明する割合です。予測性能は学習に使わない条件で、同じ時刻・格子点の値から RMSE と R² を求めて評価します。通常計算の空間分散がゼロの時点では R² を表示しません。</p>
   <p>相の出現・消失や界面の急な移動では局所誤差が大きくなります。学習範囲外には外挿しません。予測時間は保存時点の分布の再構成と補正に要した時間です。</p>
  </details>
 </details>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./surrogate-ui.css"></style>
<style scoped>
.maps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
.maps.single{grid-template-columns:minmax(0,300px)}
.maps canvas{width:100%;display:block;image-rendering:pixelated;margin:5px 0}
.maps button{font-size:11px;padding:2px 4px}
.maps>div{min-width:0}
.scale{height:7px}
.ticks{display:flex;justify-content:space-between;font-size:11px;overflow-wrap:anywhere}
.samples input{flex:1;min-width:70px}
@media(max-width:500px){.maps{gap:6px;font-size:12px}.ticks{font-size:10px;flex-wrap:wrap}.maps button{display:block}}
</style>
