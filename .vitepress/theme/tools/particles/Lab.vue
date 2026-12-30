<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import ResultViews from '../ResultViews.vue'
import {computed,ref,shallowRef,onMounted,onBeforeUnmount,watch,nextTick} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Plot from '../md/Plot.vue'
import Scan from './Scan.vue'
import {mc,mcDefaults,mcControls,thermal,vector,is3} from './models.mjs'
import {monteCarlo,checkMC,readNpy} from './mc.mjs'
import {sites} from './grid.mjs'
import {plasma as plasmaMenu,plasmaDefaults,plasmaControls,checkPlasma} from './plasma-models.mjs'
import {scales} from './plasma.mjs'
import {name,inputs,fmt,horizontal,subAxis,legend,drawPlasma,drawMC} from './display.mjs'
import SimulationFiles from '../SimulationFiles.vue'
import {file,plotFile} from '../simulation-files.mjs'
import {restore,resultFiles} from './io.mjs'
const props=defineProps({plasma:Boolean}),plasma=props.plasma,menu=plasma?plasmaMenu:mc,defaults=plasma?plasmaDefaults:mcDefaults
const p=ref(defaults()),canvas=ref(),busy=ref(false),paused=ref(false),playing=ref(false),progress=ref(0),task=ref(''),error=ref(''),ready=ref(false)
const r=shallowRef(),initial=shallowRef(),live=shallowRef(),scan=shallowRef(),restart=shallowRef(),reference=shallowRef()
const pos=ref(0),slice=ref(0),voltage=ref(false),view=ref('xy'),key=ref(''),secondary=ref(''),pick=ref(null)
const groups=computed(()=>(plasma?plasmaControls:mcControls)(p.value).map(group=>group.map(k=>inputs(p.value,k,plasma))))
const mode=computed(()=>p.value.mode),model=computed(()=>menu[mode.value][1][p.value.model])
const f=computed(()=>live.value||r.value?.frames[pos.value]||initial.value)
const dims=computed(()=>plasma?1:sites(p.value)/(p.value.n*p.value.h))
const quantities=computed(()=>Object.keys(r.value?.frames[0]?.stats||{}))
const byStep=ref(false),showOverlay=ref(true)
const timeAxis=computed(()=>horizontal(p.value).startsWith('t ('))
const axisLabel=computed(()=>timeAxis.value&&byStep.value?'ステップ':horizontal(p.value))
const series=computed(()=>r.value?.frames.map(a=>[timeAxis.value&&byStep.value?a.step:(a.stats.ns??a.stats.time??a.step),a.stats[key.value]])||[])
const seriesID=computed(()=>mode.value+'-'+key.value+'-'+axisLabel.value)
const other=computed(()=>{
 if(!r.value)return []
 const v=r.value
 if(mode.value==='sheath')return Object.keys(v.profile[0]).slice(1)
 return ['histogram','corr','structure','history','distribution','angles','profile',...(mode.value==='pic'?['density','field']:[])].filter(k=>v[k]||f.value?.[k])
})
const second=computed(()=>analysisFor(secondary.value))
function analysisFor(k){
 if(!r.value||!k)return null
 let rows
 if(mode.value==='sheath')rows=r.value.profile.map(row=>[row.distance,row[k]])
 else if(k==='density'||k==='field')rows=Array.from(f.value[k],(v,i)=>[i*p.value.length/p.value.cells,v])
 else rows=r.value[k]
 if(!rows?.length)return null
 return {rows,key:k,axis:subAxis(p.value,k)}
}
const metricLabel=k=>name(p.value,k)
// Keep long SI inputs legible on small screens. Preserve the user's notation
// during editing and when the shared settings are restored.
const scientific=ref({})
const fieldValue=k=>scientific.value[k]??(Math.abs(p.value[k])>=1e8?p.value[k].toExponential().replace('e+','e'):p.value[k])
function editNumber(k,el){
 scientific.value[k]=el.value
 p.value[k]=el.value===''?'':el.valueAsNumber
}
const info=computed(()=>plasma?scales(p.value):null)
const canExtend=computed(()=>!plasma&&p.value.schedule!=='ramp')
const hasFrames=computed(()=>r.value?.frames.length>0)
const coordinate=computed(()=>{
 if(!pick.value||!f.value?.data)return null
 const [i,j]=pick.value
 return [i,j,fmt(f.value.data[(slice.value*p.value.h+j)*p.value.n+i])]
})
const pendingMap=shallowRef(null),loadIssue=ref(''),loading=ref(false)
let worker,timer,mounted=false,previewTimer
function pause(){clearInterval(timer);playing.value=false}
function stop(){meter.end();pause();worker?.terminate();worker=null;busy.value=false;paused.value=false;live.value=null}
function play(){
 if(playing.value)return pause()
 playing.value=true
 timer=setInterval(()=>{pos.value=(pos.value+1)%r.value.frames.length},85)
}
function clear(){
 pendingMap.value=null;loadIssue.value=''
 stop();clearTimeout(previewTimer);error.value='';r.value=null;initial.value=null;restart.value=null;ready.value=false
 scan.value=null;pos.value=0;slice.value=0;voltage.value=false;pick.value=null
 try{
  const a=p.value
  if(plasma)checkPlasma(a)
  else checkMC(a)
  ready.value=true
  if(mounted&&!plasma)previewTimer=setTimeout(()=>{
   if(!busy.value&&!r.value){
    if(p.value.mode==='grain'&&p.value.grains*sites(p.value)>3000000||p.value.model==='network'&&sites(p.value)>4096)return
    const q=monteCarlo(p.value)
    initial.value=p.value.mode==='perc'?q.advance():q.frame()
   }
  },90)
 }catch(e){error.value=e.message}
}
watch(p,clear,{deep:true,immediate:true,flush:'sync'})
function change(m,k,a){
 scientific.value={};p.value=a||defaults(m,k);reference.value=null
 view.value=m==='orbit'?(p.value.model==='helix'||p.value.model==='accel'?'xz':'xy'):'potential'
 if(mounted){
  const url=new URL(location.href)
  url.searchParams.set('mode',m);url.searchParams.set('model',p.value.model);url.hash=''
  history.replaceState(history.state,'',url)
 }
}
function togglePause(){paused.value=!paused.value;worker?.postMessage({pause:paused.value})}
function run(sweep=null,extend=false){
 if(!ready.value||busy.value)return
 pause();clearTimeout(previewTimer);progress.value=0;error.value='';scan.value=null
 const checkpoint=extend?r.value.checkpoint:restart.value
 if(!sweep){r.value=null;voltage.value=false;pos.value=0;initial.value=null;pick.value=null}
 const w=new Worker(new URL('./session.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true;task.value=sweep?'scan':'run'
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.progress!=null){progress.value=data.progress;if(data.frame)live.value=data.frame;return}
  meter.end(data.error?'error':'complete');stop()
  if(data.error){error.value=data.error;return}
  if(data.scan){scan.value=data.scan;return}
  r.value=data.result;restart.value=null
  pos.value=Math.max(0,data.result.frames.length-1)
  const main=({spin:p.value.model==='anti'?'stagger':'M',alloy:'alpha',grain:'diameter',kinetic:'msd',perc:'horizontal',pic:'electric',orbit:'energy'})[mode.value]
  key.value=quantities.value.includes(main)?main:quantities.value[0]
  secondary.value=other.value[0]
 }
 w.onerror=()=>{if(worker!==w)return;meter.end('error');stop();error.value='計算に失敗しました。設定と格子数を確認してください。'}
 meter.start();w.postMessage({p:JSON.parse(JSON.stringify(p.value)),checkpoint,plasma,scan:sweep})
}
function draw(){
 if(!canvas.value)return
 if(!plasma&&f.value)drawMC(canvas.value,p.value,f.value,slice.value,voltage.value)
 if(plasma&&r.value)drawPlasma(canvas.value,p.value,r.value,f.value,view.value)
}
watch([canvas,r,f,slice,view,voltage],draw,{flush:'post'})
function inspect(e){
 if(plasma)return
 const box=canvas.value.getBoundingClientRect()
 pick.value=[Math.floor((e.clientX-box.left)*p.value.n/box.width),Math.floor((e.clientY-box.top)*p.value.h/box.height)]
}
function applyMap(buffer,resize=false){
 try{
  const map=readNpy(buffer,resize)
  p.value={...p.value,...map}
 }catch(e){pendingMap.value=e.resize?buffer:null;loadIssue.value=e.message}
}
async function load(e,npy=false){
 const file=e.target.files[0];if(!file||loading.value)return
 const target=p.value
 loading.value=true;pendingMap.value=null;loadIssue.value=''
 try{
  if(file.size>(npy?17_000_000:12_000_000))throw Error()
  if(npy){
   const buffer=await file.arrayBuffer()
   if(p.value===target)applyMap(buffer)
  }else{
   const data=restore(await file.text(),plasma)
   if(p.value!==target)return
   change(data.p.mode,data.p.model,data.p)
   restart.value=data.checkpoint
   if(restart.value){clearTimeout(previewTimer);const q=monteCarlo(p.value,restart.value);initial.value=p.value.mode==='perc'?q.advance():q.frame()}
  }
 }catch{if(p.value===target)loadIssue.value='ファイルの形式、配列サイズ、計算条件を確認してください。'}
 finally{loading.value=false;e.target.value=''}
}
const timePlot=ref(null),analysisPlot=ref(null)
const files=computed(()=>{
 const items=resultFiles(p.value,r.value,f.value,canvas.value,plasma,canExtend.value,mode.value==='alloy'&&is3(p.value))
 if(hasFrames.value)items.push(plotFile('time.png','時間変化 PNG',()=>timePlot.value.svg,metricLabel(key.value)))
 if(reference.value?.id===seriesID.value)items.push(file('reference.csv','比較曲線 CSV',()=>[[axisLabel.value,key.value],...reference.value.rows]))
 for(const k of other.value){
  const data=analysisFor(k)
  if(data)items.push(file(p.value.model+'-'+k+'.csv',metricLabel(k)+' CSV',()=>[[data.axis,k],...data.rows]))
 }
 if(second.value)items.push(plotFile('analysis.png','解析 PNG',()=>analysisPlot.value.svg,metricLabel(secondary.value)))
 const sw=scan.value
 if(sw)items.push(file('scan.csv','',()=>[[sw.x.key,sw.y.key||'unused',sw.key,'SE'],...sw.rows]))
 return items
})
onMounted(()=>{
 const url=new URL(location.href),m=url.searchParams.get('mode'),k=url.searchParams.get('model')
 if(Object.hasOwn(menu,m)&&!location.hash.startsWith('#settings='))change(m,Object.hasOwn(menu[m][1],k)?k:undefined)
 mounted=true
 if(!location.hash.startsWith('#settings='))nextTick(()=>run())
 else clear()
})
onBeforeUnmount(()=>{stop();clearTimeout(previewTimer)})
</script>
<template>
 <div class="physics-tool particles">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>{{plasma?'プラズマシミュレーション':'モンテカルロシミュレーション'}}</h1>
   <p class="tool-desc">{{plasma?'荷電粒子の軌道から集団振動、電極近傍の電位、基板への入射エネルギーまでを調べます。':'確率的な更新を繰り返し、磁気秩序、原子配置、粒成長、拡散と連結性を調べます。'}}</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide hide-sources @reset="change(mode,p.model)"/>
   <h2 class="tool-heading">モデルを選択</h2>
   <div class="modes" :class="{five:!plasma}">
    <button v-for="([s],k) in menu" :key="k" :aria-pressed="k===mode" @click="change(k)">{{s}}</button>
   </div>
   <div class="workbench">
    <section class="editor">
     <div class="bar"><h2>{{menu[mode][0]}}</h2><button class="link" @click="change(mode,p.model)">初期値に戻す</button></div>
     <div data-conditions>
      <select class="hidden" aria-label="mode" :value="mode" @change="change($event.target.value)">
       <option v-for="([s],k) in menu" :key="k" :value="k">{{s}}</option>
      </select>
      <label>解析モデル<select name="model" :value="p.model" @change="change(mode,$event.target.value)">
       <option v-for="(s,k) in menu[mode][1]" :key="k" :value="k">{{s}}</option>
      </select></label>
      <p v-if="mode==='grain'&&p.imported" class="hint">初期粒番号は読み込んだ配列を使用します。</p>
      <template v-for="(group,i) in groups" :key="i">
       <component v-if="group.length" :is="i?'details':'div'" :class="{'condition-fold':i}" >
       <summary v-if="i">計算条件の詳細<small>{{group.slice(0,3).map(item=>item.name).join(' · ')}}</small></summary>
        <div class="fields">
         <label v-for="v in group" :key="v.key" v-show="!p.imported||v.key!=='init'"><span>{{v.name}}</span>
          <select v-if="v.opts" :name="v.key" v-model="p[v.key]">
           <option v-for="id in v.list" :key="id" :value="id">{{v.opts[id]}}</option>
          </select>
          <input v-else-if="v.key==='density'||v.key==='attempt'" type="number" :name="v.key" :min="v.lo" :max="v.hi" step="any" :value="fieldValue(v.key)" @input="editNumber(v.key,$event.target)" @blur="delete scientific[v.key]">
          <input v-else :name="v.key" type="number" :readonly="!!p.imported&&['grains','n','h'].includes(v.key)" :min="v.lo" :max="v.hi" :step="v.step||'any'" v-model.number="p[v.key]">
         </label>
        </div>
       </component>
      </template>
     </div>
<details class="tool-fold import" ><summary>ファイルから設定・再開</summary>
     <div class="files">
      <label v-if="mode==='grain'">初期粒番号 NPY<input type="file" :disabled="loading||busy" accept=".npy" @change="load($event,true)"></label>
      <label>{{plasma?'条件 JSON を読込':'条件・再開 JSON を読込'}}<input type="file" :disabled="loading||busy" accept=".json" @change="load($event)"></label>
     </div>
</details>



     <p v-if="loadIssue" role="alert" class="problem">{{loadIssue}}
      <button v-if="pendingMap" class="action" @click="applyMap(pendingMap,true)">最近傍法で縮小して読込</button>
      <button class="action" @click="pendingMap=null;loadIssue=''">前の条件に戻す</button>
     </p>
     <p v-if="!plasma&&ready" class="hint">{{p.n}} × {{p.h}} {{dims>1?'× '+dims:''}} · {{sites(p)}} <span>格子点</span></p>
     <p class="hint" v-if="thermal(p)&&p.schedule==='fixed'"><span>平衡化 / 測定</span>　{{Math.floor(p.steps*p.warm/100)}} / {{p.steps-Math.floor(p.steps*p.warm/100)}} {{horizontal(p)}}</p>
     <p v-if="mode==='spin'&&p.model==='ferro'&&p.lattice==='square'&&p.field===0&&p.j2===0&&p.j>0" class="hint"><span>無限正方格子の厳密解</span>　kBTc = {{fmt(2.269185314*p.j)}}</p>
     <p v-if="plasma&&mode!=='orbit'&&ready" class="hint">λD = {{fmt(info.lambda*1e6)}} µm　fₚₑ = {{fmt(info.omega/2/Math.PI/1e6)}} MHz</p>
     <p v-if="mode==='pic'&&ready" class="hint">Δx / λD = {{fmt(p.length/p.cells)}} · Δt = {{fmt(p.dt/info.omega*1e12)}} ps</p>
     <p v-if="mode==='impact'&&p.model==='charge'" class="hint">断面積は例示値です。ガス種や衝突エネルギーに応じて設定してください。</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>{{model}}</h2>
      <div class="tools" v-if="busy"><button v-if="!plasma&&task==='run'" @click="togglePause">{{paused?'再開':'一時停止'}}</button><button class="action" @click="stop">停止 {{Math.round(progress*100)}}%</button></div>
      <button data-bs-run v-else class="action run" :disabled="!ready||loading||!!loadIssue" @click="run()">{{restart?'再開':'計算開始'}}</button>
     </div>
     <progress v-if="busy" max="1" :value="progress"/>
     <p v-if="error" role="alert" class="problem">{{error}}</p>
     <div v-if="plasma&&!r||!plasma&&!f" class="placeholder">
      <strong>{{busy?'計算中':'条件を設定して計算開始'}}</strong>
      <p v-if="mode==='orbit'&&ready">{{p.cycles*p.res}} steps</p>
      <p v-if="mode==='pic'">{{p.particles}} × {{p.steps}} steps</p>
     </div>
     <template v-if="f||r">
      <div class="tools" v-if="mode==='orbit'"><button v-for="k in ['xy','xz','yz']" :key="k" :aria-pressed="view===k" @click="view=k">{{k.toUpperCase()}}</button></div>
      <select v-if="mode==='sheath'" v-model="view" name="view"><option v-for="k in other" :key="k" :value="k">{{metricLabel(k)}}</option></select>
      <div v-if="dims>1" class="tools"><label>表示断面 {{slice+1}} / {{dims}}</label><input type="range" min="0" :max="dims-1" v-model.number="slice" aria-label="slice"></div>
      <canvas ref="canvas" :width="plasma?940:800" :height="plasma?580:Math.round(800*Math.max(.5,Math.min(1.4,p.h/p.n)))" :aria-label="model" @click="inspect"/>
      <p v-if="mode==='pic'" class="caption">位相空間（位置と速度、最大1,800点を表示）</p>
      <p v-if="!plasma" class="caption">{{voltage?'貫通経路の電位（左 1 V、右 0 V）':vector(p.model)?'色相と矢印が面内方向、明るさが面外成分です。':legend(p)}}</p>
      <button v-if="f?.voltage" class="link" @click="voltage=!voltage">{{voltage?'集団を表示':'電位を表示'}}</button>
      <p v-if="coordinate" class="caption">i, j = {{coordinate[0]}}, {{coordinate[1]}}　 <span>格子値</span> {{coordinate[2]}}</p>
      <div class="timing" v-if="hasFrames">
       <button @click="play">{{playing?'一時停止':'再生'}}</button>
       <input type="range" min="0" :max="r.frames.length-1" v-model.number="pos" @input="pause" aria-label="frame">
       <span>{{f.step}} / {{r.frames.at(-1).step}}</span>
      </div>
      <p class="caption" v-if="!plasma&&r&&mode==='perc'">各コマは独立な配置です。確率は表示試行までの累積値です。</p>
      <p class="caption" v-if="r&&thermal(p)&&p.schedule==='fixed'"><span>以下は平衡化区間を除いた統計量です。測定間隔</span> {{r.measure}} {{horizontal(p)}}</p>
      <div class="metrics" v-if="r||live">
       <div v-for="(v,k) in r?.metrics||live.stats" :key="k"><span>{{metricLabel(k)}}</span><strong>{{fmt(v)}}</strong></div>
      </div>
      <p v-for="w in r?.warnings" :key="w" class="warning">{{w}}</p>
      <button data-bs-run v-if="r&&canExtend" class="link" :disabled="busy" @click="run(null,true)">最終配置から同じステップ数を追加</button>
     </template>
    </section>
   </div>
   <template v-if="r">
    <ResultViews :key="mode" v-slot="{view:chart}" :options="[hasFrames&&['evolution',timeAxis?'時間変化':'ステップ変化'],second&&['analysis',plasma?'分布・解析':'最終配置の解析']]">
    <div class="plots single-plot">
     <section v-show="chart==='evolution'" v-if="hasFrames">
      <div class="plot-controls">      <label>評価量<select v-model="key" name="metric"><option v-for="k in quantities" :key="k" :value="k">{{metricLabel(k)}}</option></select></label>
       <label v-if="timeAxis">横軸<select v-model="byStep"><option :value="false">{{horizontal(p)}}</option><option :value="true">ステップ</option></select></label>
      </div>
      <label v-if="reference?.id===seriesID" class="plot-check"><input type="checkbox" v-model="showOverlay">保持した条件を重ねる（破線）</label>
      <Plot ref="timePlot" precise :points="series" :axis="axisLabel" :reference="showOverlay&&reference?.id===seriesID?reference.rows:null" :index="pos" @pick="pause();pos=$event"/>
      <p>{{axisLabel}}　{{fmt(series[pos][0])}} · {{metricLabel(key)}}　{{fmt(f.stats[key])}}　グラフ上で表示位置を選べます。</p>
      <button @click="showOverlay=true;reference={id:seriesID,rows:series}">比較用に時系列を保持</button>
      <button v-if="reference" @click="reference=null">比較を解除</button>
     </section>
     <section v-show="chart==='analysis'" v-if="second">
      <label>追加解析<select v-model="secondary" name="analysis"><option v-for="k in other" :key="k" :value="k">{{metricLabel(k)}}</option></select></label>
      <Plot ref="analysisPlot" precise :axis="second.axis" :points="second.rows"/>
      <p v-if="!plasma" class="caption">最終配置で評価します。</p>
     </section>
    </div>
    </ResultViews>
    <details class="tool-fold"><summary>結果を保存<small>{{plasma?'図・データ・計算条件':'図・格子データ・再開ファイル'}}</small></summary>

     <p>{{plasma?'PNG は表示図、CSV は計算系列や分布、JSON は条件と評価量です。':'PNG と NPY は表示時点、再開ファイルは最終時点です。多層の格子は断面順に縦に連結します。'}}</p>
     <SimulationFiles :name="(plasma?'plasma-':'mc-')+p.model" :items="files"/>
    </details>
<details class="tool-fold scan-options" ><summary>パラメータスイープ</summary>
    <Scan :p="p" :plasma="plasma" :inputs="groups.flat()" :result="r" :busy="busy" :scan="scan" @run="run"/>
</details>
    <div v-if="busy&&task==='scan'" class="tools">{{Math.round(progress*100)}}% <button @click="stop">停止</button></div>
   </template>
<details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
   <div class="vp-doc"><slot :mode="mode" :p="p"/></div>
</details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.hidden{display:none}
.modes,.plots,.metrics,.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.modes{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:16px 0}
.modes.five{grid-template-columns:repeat(5,minmax(0,1fr))}
.modes button,.tools button,.plots button,.timing button{padding:9px 12px;font-size:14px;line-height:1.5;background:var(--vp-c-brand-soft);color:var(--accent);border-radius:9px;font-weight:600}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1)}
.modes button[aria-pressed=true],.tools button[aria-pressed=true],.run{background:var(--vp-c-brand-3);color:white}
.link,summary,.files label{color:var(--accent);font-size:14px;cursor:pointer}
summary{font-weight:600;margin:12px 0}
.workbench{margin-bottom:18px}
canvas{display:block;width:100%;background:#101b31;border-radius:9px;margin:10px 0;cursor:crosshair}
.fields{align-items:end;gap:6px 12px;margin-top:10px}
.fields label span{color:var(--vp-c-text-1);font-size:14px}
.files input{height:auto;font-size:13px;padding:7px}.files{margin-top:14px}
.tools,.timing{display:flex;gap:8px;align-items:center;margin:10px 0;flex-wrap:wrap}
.bar .tools{margin:0}
input[type=range]{flex:1;min-width:80px;padding:0;accent-color:var(--accent)}
progress{display:block;width:100%;accent-color:var(--accent)}
.timing,.caption,.plots p,.warning,.save p{font-size:13px;line-height:1.8}
.caption{color:var(--muted)}.warning{color:var(--vp-c-warning-1);margin:10px 0}
.placeholder{background:#101b31;color:white;padding:75px 15px;text-align:center;border-radius:12px}
.metrics{margin:14px 0}.metrics div{border-top:1px solid var(--line);padding:6px 0}
.metrics span{display:block;color:var(--muted);font-size:13px}.metrics strong{color:var(--accent);font-size:20px;overflow-wrap:anywhere}
.plots section,.save,.scan{border:1px solid var(--line);border-radius:14px;padding:20px;min-width:0}
.plots section:only-child{grid-column:1/-1}.plots :deep(svg){max-width:660px;margin:auto}
.save,.scan{margin:16px 0}.save h2,.scan :deep(h2){font-size:17px;font-weight:650;margin:0 0 10px}
.notes{width:100%;max-width:none}.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .workbench,.plots{grid-template-columns:1fr}.modes,.modes.five{grid-template-columns:1fr 1fr}
 .modes.five button:last-child{grid-column:1/-1}
 .editor,.answers,.plots section,.save,.scan{padding:16px 12px}
 .modes button{padding:10px 5px;font-size:13px}.metrics strong{font-size:17px}
}
</style>
