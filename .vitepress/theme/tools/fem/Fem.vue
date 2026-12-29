<script setup>
import {ref,shallowRef,computed,watch,onMounted,onBeforeUnmount} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Plot from '../md/Plot.vue'
import ResultViews from '../ResultViews.vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from '../simulation-files.mjs'
import {defaults,choices,modes,keys,inputs,divisions,validate,labels,histories} from './model.mjs'
import {mesh} from './mesh.mjs'
import {supportsFit} from './elastic-fit.mjs'
import {centroids,section,draw,fmt,snapshot,table} from './view.mjs'

const p=ref(defaults()),grid=shallowRef(),frames=shallowRef(),pos=ref(0),selected=ref(0)
const method=ref('fem'),report=shallowRef()
const modelUrls={
 8:new URL('./elastic-8.bin',import.meta.url).href,
 16:new URL('./elastic-16.bin',import.meta.url).href,
 24:new URL('./elastic-24.bin',import.meta.url).href,
 32:new URL('./elastic-32.bin',import.meta.url).href
}
const busy=ref(false),progress=ref(0),issue=ref(''),playing=ref(false)
const canvas=ref(),profilePlot=ref(),historyPlot=ref(),showMesh=ref(false),vertical=ref(false)
const field=ref(''),metric=ref(''),deform=ref(false),lock=ref(true),retained=shallowRef()
const title=computed(()=>choices[p.value.mode]?.[p.value.kind]||modes[p.value.mode])
const frame=computed(()=>frames.value?.[pos.value])
const samples=computed(()=>frame.value&&centroids(grid.value,frame.value.values[field.value]))
const cell=computed(()=>grid.value?.cells[selected.value])
const profile=computed(()=>samples.value?section(grid.value,samples.value,selected.value,vertical.value):[])
const axis=computed(()=>vertical.value?'y (mm)':'x (mm)')
const history=computed(()=>histories[p.value.kind])
const trace=computed(()=>history.value&&frames.value?.map(({metrics:m})=>[m[history.value[0]],m[metric.value]]))
const last=computed(()=>frames.value?.length-1)
const limits=computed(()=>frames.value?.map(f=>{
 const d=centroids(grid.value,f.values[field.value])
 return [Math.min(...d),Math.max(...d)]
}))
const range=computed(()=>!frames.value?null:lock.value?
 [Math.min(...limits.value.map(r=>r[0])),Math.max(...limits.value.map(r=>r[1]))]:limits.value[pos.value])
const factor=computed(()=>{
 const u=frames.value?.at(-1).values
 if(!deform.value||!u?.ux)return 0
 const span=Math.max(...u.ux.map(Math.abs),...u.uy.map(Math.abs))
 return Math.min(100,.08*p.value.height/(span||1))
})
const hints={
 elastic:'左端の x 変位と左下の y 変位を固定し、右端を引っ張ります。幅減少率を 0 にすると一様引張です。',
 plastic:'右端の変位を段階的に増やします。降伏後の相当塑性ひずみと公称応力を比較できます。',
 crack:'対称な二重片持ちはりの上半分を表示します。高さは片腕の値です。赤線はき裂面、赤丸は先端です。',
 steady:'左右の温度を固定し、上下を断熱します。中央の長方形だけが発熱します。',
 transient:'初期温度から左端だけを瞬時に変更します。上下は断熱、中央の長方形は一定発熱です。',
 electric:'左端に電圧をかけて右端を接地します。中央の長方形に誘電体を置き、上下の法線電束をゼロとします。',
 magnetic:'左右の導体に紙面と垂直な逆向きの電流を流します。中央は磁性体、外周は Az = 0 です。'
}
let worker,timer,locate
function pause(){clearInterval(timer);playing.value=false}
function stop(){pause();worker?.terminate();worker=null;busy.value=false}
function play(){
 if(playing.value)return pause()
 if(pos.value===last.value)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value>=last.value)pause()},140)
}
function change(mode,kind){
 p.value=defaults(mode,kind)
 method.value='fem'
 retained.value=null;showMesh.value=false;deform.value=false;vertical.value=false;lock.value=true
}
watch([p,method],([a])=>{
 if(busy.value)stop()
 pause();frames.value=null;report.value=null;pos.value=0;issue.value='';grid.value=null;locate=null
 try{
  validate(a)
  const g=mesh(a)
  grid.value=g;selected.value=2*((g.nx/2)*g.ny+g.ny/2)
 }catch(e){issue.value=e.message}
},{deep:true,immediate:true})
function run(){
 if(busy.value||!grid.value||method.value!=='fem'&&!supportsFit(p.value))return
 pause();progress.value=0;issue.value=''
 try{
  const w=worker??new Worker(new URL('./fem.worker.mjs',import.meta.url),{type:'module'})
  worker=w;busy.value=true
  w.onmessage=({data})=>{
   if(worker!==w)return
   if(data.progress!=null){progress.value=data.progress;return}
   busy.value=false
   if(data.error){stop();issue.value=data.error;return}
   report.value=data.report
   field.value=({elastic:'mises',plastic:'plastic',crack:'sy'})[p.value.mode]||Object.keys(data.frames[0].values)[0]
   metric.value=history.value?.[1]
   pos.value=data.frames.length-1
   frames.value=data.frames
  }
  w.onerror=()=>{if(worker===w){stop();issue.value='計算を開始できません。ページを再読み込みしてください。'}}
  w.postMessage({params:{...p.value},method:method.value,url:modelUrls[p.value.n]})
 }catch(e){stop();issue.value=e.message}
}
function render(){
 if(!canvas.value||!grid.value)return
 locate=draw(canvas.value,p.value,grid.value,{samples:samples.value,range:range.value,selected:selected.value,
  profile:profile.value,mesh:showMesh.value,values:frame.value?.values,amplify:factor.value,crack:frame.value?.metrics.crack})
}
watch([canvas,grid,samples,profile,range,showMesh,factor],render,{flush:'post'})
function pick(e){
 if(!frame.value||!locate)return
 const el=canvas.value,b=el.getBoundingClientRect()
 const i=locate((e.clientX-b.left)*el.width/b.width,(e.clientY-b.top)*el.height/b.height)
 if(i>=0)selected.value=i
}
onMounted(()=>{render();if(!location.hash)run()})
onBeforeUnmount(stop)
const reference=computed(()=>retained.value?.field===field.value&&retained.value.vertical===vertical.value?retained.value.points:null)
const files=computed(()=>{
 const {values,metrics}=frame.value,g=grid.value,k=field.value,m=metric.value
 const rows=profile.value.map(([x,v,i])=>[i,g.cells[i].x,g.cells[i].y,v])
 const step=pos.value,all=frames.value,scale=range.value,header=Object.keys(metrics)
 const caption=title.value+(report.value.method==='fem'?'':' (Surrogate)')+' · '+labels[k]+'   #'+step+(factor.value?'   ×'+fmt(factor.value):'')
 const items=[
  file('field.png','分布 PNG',()=>canvasPng(snapshot(canvas.value,caption,scale))),
  file('nodes.csv','節点 CSV',()=>table(g,values,true)),
  file('elements.csv','要素 CSV',()=>table(g,values,false)),
  file('profile.csv','断面 CSV',()=>[['element','x_mm','y_mm',labels[k]],...rows]),
  plotFile('profile.png','断面 PNG',()=>profilePlot.value.svg,caption),
  jsonFile('conditions.json','条件 JSON',()=>({settings:p.value,units:Object.fromEntries(keys(p.value).map(x=>[x,inputs[x][0]])),
   solver:report.value,step,metrics,labels,field:k,scale,displacementScale:factor.value,element:selected.value,axis:axis.value,mesh:showMesh.value}))
 ]
 if(trace.value)items.push(
  file('history.csv','履歴 CSV',()=>[header.map(x=>labels[x]),...all.map(f=>header.map(x=>f.metrics[x]))]),
  plotFile('history.png','履歴 PNG',()=>historyPlot.value.svg,title.value+' · '+labels[m]))
 if(reference.value)items.push(file('reference.csv','比較断面 CSV',()=>[[axis.value,labels[k]],...reference.value.map(([x,v])=>[x,v])]))
 return items
})
</script>

<template>
 <div class="physics-tool fem">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>有限要素法（FEM）シミュレーション</h1>
   <p class="tool-desc">二次元の三角形要素で変形、き裂進展、熱伝導、電磁場を計算します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="change(p.mode,p.kind)"/>
   <h2 class="tool-heading">解析モデルを選択</h2>
   <div class="modes" data-share-switch>
    <button v-for="(name,key) in modes" :key="key" :aria-pressed="p.mode===key" @click="change(key)">{{name}}</button>
   </div>
   <div class="workbench">
    <section class="editor" data-conditions>
     <div class="bar"><h2>{{modes[p.mode]}}</h2><button class="action" @click="change(p.mode,p.kind)">初期値に戻す</button></div>
     <label v-if="choices[p.mode]">解析条件<select name="kind" :value="p.kind" @change="change(p.mode,$event.target.value)">
      <option v-for="(name,k) in choices[p.mode]" :key="k" :value="k">{{name}}</option>
     </select></label>
     <p class="hint">{{hints[p.kind]}}</p>
     <div class="parameters">
      <label v-for="key in keys(p)" :key="key">{{inputs[key][0]}}
       <input :name="key" type="number" v-model.number="p[key]" :min="inputs[key][1]" :max="inputs[key][2]" :step="key==='steps'?1:'any'">
      </label>
      <label>長さ方向の分割数<select name="divisions" v-model="p.n"><option v-for="n in divisions" :key="n" :value="n">{{2*n}}</option></select></label>
     </div>
     <template v-if="p.mode==='elastic'">
      <label class="method">計算方法<select name="method" v-model="method">
       <option value="fem">直接 FEM</option>
       <option value="fit">サロゲート（高速推定）</option>
       <option value="compare">サロゲートと FEM を比較</option>
      </select></label>
      <p v-if="method!=='fem'" :class="supportsFit(p)?'hint':'problem'">適用範囲は長さ／高さ 1.5〜3、ポアソン比 0.2〜0.4、幅減少率 0〜60% です。</p>
     </template>
     <p class="hint" v-if="p.mode==='crack'&&grid">実際の初期き裂長さ　{{fmt(Math.round(2*p.n*p.initial/p.length)*p.length/(2*p.n))}} mm</p>
     <p class="hint">初期値は教材用です。条件を変更すると計算結果が消えます。</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>{{title}}</h2>
      <button v-if="busy" class="action" @click="stop">停止 {{Math.round(progress*100)}}%</button>
      <button v-else class="action run" data-bs-run :disabled="!grid||method!=='fem'&&!supportsFit(p)" @click="run">計算開始</button>
     </div>
     <p v-if="issue" class="problem" role="alert">{{issue}}</p>
     <div v-if="report&&p.mode==='elastic'" class="report" aria-live="polite">
      <strong>{{report.method==='fem'?'直接 FEM':'サロゲート推定値'}}</strong>　{{fmt(report.ms)}} ms
      <template v-if="report.errors">
       <span> / FEM　{{fmt(report.femMs)}} ms</span>
       <p>最終ステップの FEM に対する相対誤差</p>
       <div><span>ミーゼス応力分布（L²）</span><b>{{fmt(report.errors.mises)}}%</b></div>
       <div><span>公称応力</span><b>{{fmt(report.errors.nominal)}}%</b></div>
       <div><span>最大ミーゼス応力</span><b>{{fmt(report.errors.peak)}}%</b></div>
      </template>
      <small>計算時間はモデル読込・通信・描画を除きます。</small>
     </div>
     <template v-if="grid">
      <div class="bar">
       <select v-if="frame" name="display" v-model="field" aria-label="表示量"><option v-for="(_,k) in frame.values" :key="k" :value="k">{{labels[k]}}</option></select>
       <span>{{grid.nodes.length}} 節点 · {{grid.cells.length}} 要素</span>
      </div>
      <canvas ref="canvas" width="1040" :height="Math.max(280,Math.round(104+952*p.height/p.length))" @click="pick" :aria-label="frame?labels[field]:'要素分割'"/>
      <template v-if="frame">
       <div class="scale"><span>{{fmt(range[0])}}</span><div/><span>{{fmt(range[1])}}</span></div>
       <div class="controls">
        <button :aria-pressed="showMesh" @click="showMesh=!showMesh">メッシュ</button>
        <button v-if="frame.values.ux" :aria-pressed="deform" @click="deform=!deform">変形図 <span v-if="factor">×{{fmt(factor)}}</span></button>
        <button v-if="last" :aria-pressed="lock" @click="lock=!lock">色範囲を固定</button>
       </div>
       <div class="controls" v-if="last">
        <button @click="play">{{playing?'一時停止':'再生'}}</button>
        <input type="range" min="0" :max="last" v-model.number="pos" @input="pause" aria-label="表示ステップ">
        <span>{{pos}} / {{last}}</span>
       </div>
       <div class="metrics">
        <div v-for="(v,k) in frame.metrics" :key="k"><span>{{labels[k]}}</span><strong>{{fmt(v)}}</strong></div>
       </div>
       <p v-if="p.mode==='crack'&&frame.metrics.release===null" class="problem">き裂が計算範囲の上限に達しました。右端の1区間を残して進展を停止しています。</p>
       <p class="hint">図をタップすると要素重心の値を表示します。座標は変形前の値です。</p>
       <p class="point">#{{selected}}　(x, y) = ({{fmt(cell.x)}}, {{fmt(cell.y)}}) mm<br>{{labels[field]}}　<strong>{{fmt(samples[selected])}}</strong></p>
      </template>
      <p v-else class="hint">分割数と形状を確認し、「計算開始」を押してください。</p>
     </template>
    </section>
   </div>
   <template v-if="frame">
    <ResultViews v-slot="{view}" :options="[['profile','断面プロファイル'],trace&&['history','履歴']]">
     <section v-show="view==='profile'" class="plot">
      <div class="bar"><h2>{{labels[field]}}</h2><button class="action" @click="vertical=!vertical">{{vertical?'縦断面 ↕':'横断面 ↔'}}</button></div>
      <p class="hint">白線は選択した行または列の要素重心を結びます。横軸は各重心の座標です。</p>
      <Plot ref="profilePlot" precise :points="profile" :axis="axis" :reference="reference" :index="profile.findIndex(row=>row[2]===selected)" @pick="selected=profile[$event][2]"/>
      <div class="controls">
       <button @click="retained={field,vertical,points:profile}">この断面を比較用に保持</button>
       <button v-if="retained" @click="retained=null">比較を解除</button>
       <span v-if="reference">破線は保存した断面です。</span>
      </div>
     </section>
     <section v-if="trace" v-show="view==='history'" class="plot">
      <label>縦軸<select name="metric" v-model="metric"><option v-for="k in history.slice(1)" :key="k" :value="k">{{labels[k]}}</option></select></label>
      <Plot ref="historyPlot" precise :points="trace" :axis="labels[history[0]]" :index="pos" @pick="pause();pos=$event"/>
      <p class="hint">グラフをタップすると該当ステップの分布に切り替わります。</p>
     </section>
    </ResultViews>
    <details class="tool-fold"><summary>結果を保存<small>分布・断面・計算条件</small></summary>
     <p>節点と要素は表示ステップの値です。要素 CSV の節点番号は節点 CSV に対応します。</p>
     <SimulationFiles :name="'fem-'+p.kind+(report.method==='fem'?'':'-surrogate')" :items="files"/>
    </details>
   </template>
   <details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
    <div class="vp-doc"><slot :mode="p.mode" :kind="p.kind"/></div>
   </details>
   <ToolFooter/>
  </main>
 </div>
</template>

<style scoped src="../tools.css"></style>
<style scoped>
.modes,.parameters,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.modes{grid-template-columns:repeat(5,minmax(0,1fr));margin:16px 0;gap:7px}
.modes button,.controls button{padding:9px 12px;border-radius:9px;font-size:14px;font-weight:600;background:var(--vp-c-brand-soft);color:var(--accent)}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1)}
.modes button[aria-pressed=true],.controls button[aria-pressed=true],.run{background:var(--vp-c-brand-3);color:white}
.workbench{margin-bottom:18px}
.method{display:block;margin-top:16px}
.report{margin:12px 0;padding:12px 14px;background:var(--vp-c-brand-soft);border-radius:9px;font-size:14px;line-height:1.7}
.report p{margin:8px 0 4px;font-weight:600}
.report div{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap}
.report small{display:block;margin-top:4px;color:var(--muted)}
.hint{margin:10px 0 16px}
.parameters label{display:flex;flex-direction:column;justify-content:end;font-size:13px;overflow-wrap:anywhere}
.parameters input,.parameters select{margin-top:4px}
canvas{cursor:crosshair;width:100%;display:block;border-radius:8px}
.scale,.controls{display:flex;align-items:center;gap:10px;margin:12px 0;flex-wrap:wrap}
.controls input,.scale div{flex:1;min-width:80px;padding:0}
.scale div{height:9px;border-radius:6px;background:linear-gradient(90deg,#0d173a,#1c529e,#0fafc6,#efd560,#f34e38)}
.scale,.controls,.bar span,.point,.metrics span{font-size:13px;line-height:1.7}
.bar select{flex:1 1 220px;max-width:100%}
.metrics div{padding:6px 0;border-top:1px solid var(--line)}
.metrics span{display:block;color:var(--muted)}.metrics strong{color:var(--accent);font-size:19px}
.plot{border:1px solid var(--line);border-radius:14px;padding:18px}
.plot svg{max-width:750px;margin:auto}.plot select{max-width:380px}
.notes{width:100%;max-width:none}.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .workbench{grid-template-columns:1fr}.modes{grid-template-columns:repeat(3,minmax(0,1fr))}
 .editor,.answers,.plot{padding:16px 12px}.modes button{padding:10px 4px;font-size:13px}
 .metrics strong{font-size:16px}
}
</style>
