<script setup>
import DomainSpectrum from './DomainSpectrum.vue'
import {ref,computed,watch,onBeforeUnmount,shallowRef,onMounted} from 'vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import PhaseExperiment from './PhaseExperiment.vue'
import {modes} from './phase-models.mjs'
import {alloys,parameters,settings,simulation} from './solidification.mjs'
import SimulationFiles from './SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from './simulation-files.mjs'
import {evaluate} from './analysis.mjs'
const p=ref(parameters()),frames=shallowRef([]),pos=ref(0),busy=ref(false),play=ref(false),err=ref('')
const read=ref(null),maps=[],adaptive=ref(true)
const mode=ref('solid'),expanded=ref(false),experiment=ref(null)
const keys=Object.keys(modes)
watch(mode,key=>{
 if(keys.indexOf(key)>=5)expanded.value=true
 if(key==='solid')preview()
 else stop()
})
function reset(){
 if(mode.value==='solid'){p.value=parameters();adaptive.value=true}
 else experiment.value.reset()
}
const config=computed(()=>evaluate(()=>settings(p.value)))
const alloy=computed(()=>alloys[p.value.key])
const frame=computed(()=>frames.value[pos.value])
const names=computed(()=>['フェーズフィールド φ',alloy.value.solute+' 濃度 (%)','温度 (K)'])
const colors=[['#111d38','#2d89ad','#a4ead9','#ffefaf'],['#211447','#5540a1','#b477db','#ffcf70'],['#11265c','#2a9cd9','#f8d552','#e13d21']]
const palette=colors.map(row=>Array.from({length:256},(_,i)=>{
 const x=i/85,j=Math.min(2,Math.floor(x))
 return [1,3,5].map(k=>Math.round(parseInt(row[j].slice(k,k+2),16)*(1-x+j)+parseInt(row[j+1].slice(k,k+2),16)*(x-j)))
}))
const limits=computed(()=>{
 if(!frame.value)return []
 return frame.value.fields.map((a,i)=>{
  if(!i)return [0,1]
  const {c0,heat}=p.value
  const lo=Math.min(...a),hi=Math.max(...a)
  if(adaptive.value&&hi-lo>1e-5)return [lo,hi]
  return i===1?[0,2*c0]:[config.value.T0,config.value.T0+Math.max(1,heat)]
 })
})
const main=[['c0','初期濃度 (%)',.1],['under','過冷度 (K)',.5],['anis','界面移動度の異方性',.05],['angle','優先成長方位 (°)',5],['steps','ステップ数',100]]
const extra=[['tm','溶媒の融点 (K)',1],['slope','液相線の傾き (K/%)',.1],['k','平衡分配係数',.01],['D','液相拡散係数 (10⁻⁹ m²/s)',.1],['diff','熱拡散係数（無次元）',.1],['heat','有効な潜熱昇温量 (K)',.5],['noise','界面の揺らぎ',.01],['seed','シード値',1]]
const fmt=v=>Number(v.toFixed(4))
let worker,timer
function stop(){
 worker?.terminate();worker=null;busy.value=false
 clearInterval(timer);play.value=false
}
function preview(){
 stop()
 err.value='';read.value=null;pos.value=0
 frames.value=config.value.error?[]:[simulation(p.value).frame()]
}
watch(p,preview,{deep:true,immediate:true})
onBeforeUnmount(stop)
function run(){
 preview()
 if(config.value.error)return
 busy.value=true
 const w=new Worker(new URL('./solidification.worker.mjs',import.meta.url),{type:'module'})
 worker=w
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){err.value=data.error;stop();return}
  frames.value=[...frames.value,data]
  pos.value=frames.value.length-1
  if(data.step===p.value.steps)stop()
 }
 w.onerror=()=>{if(w===worker){err.value='計算できません。ページを再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
}
function replay(){
 if(play.value)return stop()
 if(pos.value===frames.value.length-1)pos.value=0
 play.value=true
 timer=setInterval(()=>{if(++pos.value>=frames.value.length-1)stop()},105)
}
function draw(){
 if(!frame.value)return
 const n=p.value.n
 frame.value.fields.forEach((a,i)=>{
  const canvas=maps[i]
  if(!canvas)return
  canvas.width=n;canvas.height=n
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(n,n)
  const [lo,hi]=limits.value[i]
  for(let k=0;k<a.length;k++){
   const rgb=palette[i][Math.max(0,Math.min(255,Math.round(255*(a[k]-lo)/(hi-lo))))]
   image.data.set(rgb,4*k);image.data[4*k+3]=255
  }
  ctx.putImageData(image,0,0)
 })
}
onMounted(draw)
watch([frame,adaptive],draw,{flush:'post'})
function probe(e){
 const {left,top,width,height}=e.currentTarget.getBoundingClientRect(),n=p.value.n
 const cell=x=>Math.min(n-1,Math.max(0,Math.floor(x*n)))
 read.value=cell((e.clientX-left)/width)+cell((e.clientY-top)/height)*n
}
function saveMap(i){
 const a=document.createElement('a')
 a.download=p.value.key+'-'+['phi','concentration','temperature'][i]+'-'+frame.value.step+'.png'
 a.href=maps[i].toDataURL()
 a.click()
}
const timePlot=ref(null)
const files=computed(()=>{
 const {n,key}=p.value,{step,fields:[a,b,c]}=frame.value,params=Object.keys(p.value)
 return [
  ...['phi','concentration','temperature'].map((field,i)=>file(key+'-'+field+'-'+step+'.png','',()=>canvasPng(maps[i]))),
  file(key+'-'+step+'.csv','分布をCSVで保存',()=>[['x_cell','y_cell','phi',alloy.value.solute+'_pct','temperature_K','step'],...Array.from(a,(v,i)=>[i%n,n-1-Math.floor(i/n),v,b[i],c[i],step])]),
  file(key+'-history.csv','時系列をCSVで保存',()=>[['step','scaled_time','solid_fraction','mean_solute_pct','mean_T_K',...params],...frames.value.map(r=>[r.step,r.time,r.solid,r.mean,r.temp,...params.map(k=>p.value[k])])]),
  plotFile('history.png','固相率 PNG',()=>timePlot.value,'固相率の推移'),
  jsonFile('conditions.json','条件 JSON',()=>({settings:p.value,step,limits:limits.value}))
 ]
})
</script>
<template>
 <div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap"><p class="tool-label">Tools</p><h1>フェーズフィールドシミュレーション</h1>
   <p class="tool-desc">9種類の現象から一つを選び、組織や物性の変化を二次元で観察できます。</p>
  </div></header>
  <main class="tool-wrap tool-body" data-conditions>
   <ToolGuide @reset="reset" :hide-sources="mode!=='solid'"/>
   <section class="mode-box">
    <select v-model="mode" hidden aria-hidden="true" tabindex="-1" aria-label="現象"><option v-for="key in keys" :key="key" :value="key">{{modes[key]}}</option></select>
    <div class="mode-row">
     <button v-for="key in keys.slice(0,5)" :key="key" :aria-pressed="mode===key" @click="mode=key">{{modes[key]}}</button>
     <button class="expand" :aria-expanded="expanded" aria-controls="extra-modes" @click="expanded=!expanded"><span>{{expanded?'閉じる':'さらに開く'}}</span> {{expanded?'−':'＋'}}</button>
    </div>
    <div id="extra-modes" v-show="expanded" class="mode-row">
     <button v-for="key in keys.slice(5)" :key="key" :aria-pressed="mode===key" @click="mode=key">{{modes[key]}}</button>
    </div>
    <p class="hint">モードや条件を変更すると、前の計算結果は消えます。</p>
   </section>
   <PhaseExperiment v-if="mode!=='solid'" :key="mode" :mode="mode" ref="experiment"/>
   <template v-else>
   <div class="workbench">
    <section class="editor">
     <div class="bar"><h2>凝固条件</h2><button class="reset" @click="p=parameters(p.key)">この合金の初期値</button></div>
     <div class="fields">
      <label>合金<select :value="p.key" @change="p=parameters($event.target.value)"><option v-for="(a,key) in alloys" :value="key" :key="key">{{a.name}}</option></select></label>
      <label v-for="[k,title,step] in main" :key="k">{{k==='c0'?alloy.solute+' ':''}}{{title}}<input type="number" :step="step" v-model.number="p[k]"></label>
      <label>格子数<select v-model="p.n"><option v-for="n in [64,96,128,160,192]" :value="n" :key="n">{{n}} × {{n}}</option></select></label>
     </div>
     <details><summary>合金の物性値とモデル係数</summary>
      <div class="fields"><label v-for="[k,title,step] in extra" :key="k">{{title}}<input type="number" :step="step" v-model.number="p[k]"></label></div>
     </details>
     <p class="hint">合金を選ぶと物性と計算条件が切り替わります。条件を変更すると前の結果は消えます。</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>凝固の進み方</h2><button class="action" v-if="busy" @click="stop">停止</button><button class="action" v-else :disabled="!!config.error" @click="run">計算開始</button></div>
     <p class="problem" role="alert" v-if="err||config.error">{{err||config.error}}</p>
     <template v-if="frame">
      <dl><div class="primary"><dt>固相率</dt><dd>{{(frame.solid*100).toFixed(2)}} %</dd></div>
       <div><dt>液相線温度 ／ 初期温度</dt><dd>{{fmt(config.liquidus)}} ／ {{fmt(config.T0)}} K</dd></div>
       <div><dt>平均{{alloy.solute}}濃度</dt><dd>{{frame.mean.toFixed(5)}} %</dd></div>
       <div><dt>平均温度</dt><dd>{{frame.temp.toFixed(3)}} K</dd></div>
      </dl>
      <svg ref="timePlot" viewBox="0 0 430 122" aria-label="固相率の推移">
       <path d="M44 8V95H413" stroke="currentColor" fill="none" opacity=".5"/>
       <text x="0" y="15">100%</text><text x="20" y="99">0%</text><text x="180" y="117">ステップ</text><text x="383" y="117">{{p.steps}}</text>
       <polyline stroke="var(--accent)" stroke-width="3" fill="none" :points="frames.map(a=>[44+369*a.step/p.steps,95-87*a.solid].join(',')).join(' ')"/>
       <circle :cx="44+369*frame.step/p.steps" :cy="95-87*frame.solid" r="4" fill="var(--accent)"/>
      </svg>
      <p class="hint">教育用の二次元モデルです。時間・距離と熱拡散は無次元化し、潜熱による昇温も調整しています。実際の成長速度を予測する用途には使えません。</p>
     </template>
    </section>
   </div>
   <section v-if="frame" class="results">
    <div class="timing" data-playback>
     <button v-if="busy" @click="stop">停止</button>
     <button v-else @click="replay" :disabled="frames.length<2">{{play?'一時停止':'再生'}}</button>
     <input type="range" min="0" :max="frames.length-1" v-model.number="pos" aria-label="表示ステップ" :disabled="busy||play">
     <span>{{frame.step}} / {{p.steps}} step</span>
    </div>
    <div class="views">
     <div v-for="(title,i) in names" :key="title">
      <div class="bar"><h3>{{title}}</h3><button @click="saveMap(i)">PNG</button></div>
      <div class="plot">
       <canvas :ref="c=>maps[i]=c" :aria-label="title" @pointermove="probe" @click="probe"/>
       <i v-if="read!=null" :style="{left:100*(read%p.n+.5)/p.n+'%',top:100*(Math.floor(read/p.n)+.5)/p.n+'%'}"></i>
      </div>
      <div class="scale" :style="{background:'linear-gradient(90deg,'+colors[i].join(',')+')'}"></div>
      <div class="bar"><span>{{i?fmt(limits[i][0]):'0 液相'}}</span><strong v-if="read!=null">{{fmt(frame.fields[i][read])}}</strong><span>{{i?fmt(limits[i][1]):'1 固相'}}</span></div>
     </div>
    </div>
    <p v-if="read==null">図をタップすると、同じ位置の値を3枚の図に表示します。</p>
    <p v-else>格子点 ({{read%p.n}}, {{p.n-1-Math.floor(read/p.n)}})　φ = {{fmt(frame.fields[0][read])}}　{{alloy.solute}} {{fmt(frame.fields[1][read])}} %　{{fmt(frame.fields[2][read])}} K</p>
    <p>組成保存誤差（平均濃度の初期値との差） {{(frame.mean-frames[0].mean).toExponential(3)}} ％ポイント</p>
    <DomainSpectrum :frames="frames" :pos="pos" :n="p.n" :field="1" label="溶質濃度"/>
    <h3 class="save-title">計算結果を以下の形式で保存</h3>
    <div class="tools"><label><input type="checkbox" v-model="adaptive"> 濃度・温度の色範囲を時刻ごとに調整</label>
    </div>
    <SimulationFiles :name="'phase-'+p.key+'-'+frame.step" :items="files"/>
   </section>
   </template>
   <div v-show="mode==='solid'" class="vp-doc notes"><slot/></div>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.mode-box{margin:16px 0 20px}.mode-box [hidden]{display:none}
.mode-row{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:8px}
.mode-row button{padding:10px 13px;border-radius:9px;background:var(--vp-c-bg-soft);font-weight:600;font-size:14px;flex:1 1 auto;line-height:1.55}
.mode-row button:hover,.mode-row .expand{background:var(--vp-c-brand-soft);color:var(--accent)}
.mode-row button[aria-pressed=true]{background:var(--vp-c-brand-3);color:var(--vp-c-white)}
.mode-box .hint{margin:8px 0 0}
.save-title{margin-top:20px}
.physics-tool :deep(mjx-container[display="true"] > svg){max-width:100%;height:auto}
.notes{width:100%;max-width:none}
@media(max-width:520px){
 .notes :deep(table){display:table;table-layout:fixed;width:100%}
 .notes :deep(:is(td,th)){padding:6px 4px;font-size:12px;overflow-wrap:anywhere}
 .notes :deep(:is(td,th):first-child){width:42%}
}
@media(max-width:600px){.mode-row{display:grid;grid-template-columns:1fr 1fr}.mode-row button{padding:10px 2px;font-size:13px;overflow-wrap:anywhere}}
.fields,.views{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
label{font-size:14px;display:block;min-width:0}.fields input,.fields select{width:100%;margin-top:4px}
.reset,summary,.results button{cursor:pointer;color:var(--accent);font-weight:600;font-size:14px}
summary{margin:18px 0}.hint,.results{font-size:14px;line-height:1.7}
svg{display:block;width:100%;fill:currentColor;font-size:13px;margin-top:14px}
.views{grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin-top:20px}
.timing,.tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:18px}
.timing input{flex:1;min-width:95px;accent-color:var(--accent)}
.tools label{display:flex;align-items:center;gap:6px;margin-right:auto}
.tools input{width:16px;height:16px;accent-color:var(--accent)}
.results button{padding:6px 11px;border-radius:7px;background:var(--vp-c-brand-soft)}
.plot{position:relative}.plot i{position:absolute;width:13px;height:13px;border-radius:50%;border:2px solid white;box-shadow:0 0 0 1px #151d30;transform:translate(-50%,-50%);pointer-events:none}
canvas{display:block;width:100%;aspect-ratio:1;cursor:crosshair;image-rendering:pixelated;border-radius:9px}
.scale{height:8px;border-radius:6px;margin:9px 0 4px}.bar{margin-bottom:10px}h3{font-weight:650;font-size:17px}
@media(max-width:720px){.views{grid-template-columns:1fr}.fields{gap:10px 6px}.fields label{font-size:13px;display:flex;flex-direction:column;justify-content:flex-end}.timing{font-size:13px}.editor{padding:18px 14px}.reset{font-size:13px}}
</style>
