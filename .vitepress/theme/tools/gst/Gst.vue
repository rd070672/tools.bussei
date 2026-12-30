<script setup>
import {downloadResult} from '../../measure.mjs'
import {axisViews,angles} from '../axis-views.mjs'
function setAxis(indices){
 const [a,e]=angles(indices)
 az.value=a;alt.value=e
}
import {ref,computed,shallowRef,watch,watchPostEffect,onMounted,onBeforeUnmount,nextTick} from 'vue'
import {useData} from 'vitepress'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import PathPlot from '../PathPlot.vue'
import {csv} from '../path-export.mjs'
import {loadGST,inspect} from './analysis.mjs'
import {render,colors,groups} from './render.mjs'
import Reference from './Reference.vue'
import Temperature from './Temperature.vue'
import LocalCluster from '../LocalCluster.vue'
import Series from '../local-structure/Series.vue'
import {materials,selectionFromQuery} from '../local-structure/series.mjs'

const material=ref('GST225'),extra=ref()
const {frontmatter}=useData()
const frames=shallowRef([]),scan=shallowRef(null),progress=ref(0),failed=ref(false)
const cut=ref(3.5),tol=ref(.5),teCut=ref(5.2),keep=ref(3),mode=ref(0),t=ref(240),q=ref(58)
const scene=ref(),az=ref(-.47),alt=ref(-.07),playing=ref(false)
const event=shallowRef(null),v=computed(()=>event.value?.v||groups[mode.value-2]||[])
const pivot=computed(()=>event.value?.t||[240,220,90,132,180][mode.value])
const modes=['原子の近傍','全元素の秩序','6員環の分割','逆変化と再形成','八面体と4員環']
const atoms=computed(()=>frames.value[t.value]?.atoms)
const row=computed(()=>scan.value?.data[t.value]||(atoms.value&&inspect(frames.value[t.value],t.value,cut.value,tol.value,teCut.value)))
const name=i=>atoms.value[i].el+' #'+(i+1)
const d=(a,b)=>Math.hypot(...atoms.value[a].r.map((x,k)=>x-atoms.value[b].r[k]))
const near=computed(()=>atoms.value.flatMap((_,i)=>i!==q.value&&d(i,q.value)<cut.value?[i]:[]))
const local=computed(()=>row.value.sites.filter(s=>s.ids.includes(q.value)||s.k===q.value))
const n=g=>g.filter(ids=>ids.every(i=>v.value.includes(i))).length
const marked=computed(()=>row.value.sites.filter(s=>v.value.includes(s.k)).map(s=>name(s.k)))
const events=computed(()=>scan.value?.events.filter(e=>e.life>=keep.value&&e.hexLife>=keep.value)||[])
const forward=computed(()=>events.value.filter(e=>e.direction===1).length)
const cols=computed(()=>mode.value<2?[6,7,5,8]:[2,3,4])
const legends=['','','4員環','6員環','直角に近い4員環','Te FCC','Ge @ Te₆','Sb @ Te₆','空孔候補']
const series=computed(()=>cols.value.map((k,i)=>({color:['#138fa0','#dc702a','#9b65d6','#b59a18'][i],data:scan.value?.data.map(r=>[r.t,r.table[k]])})))
const focus=computed(()=>mode.value<2?q.value:v.value[0])
const cluster=ref(),pair=ref(false)
function showLocal(i,center){
 mode.value=0;event.value=null;q.value=center;jump(i)
 scene.value.scrollIntoView({block:'center'})
}
let worker,timer,drag,disposed=false
function run(){
 worker?.terminate()
 scan.value=null;progress.value=0;failed.value=false
 if(event.value)select(4)
 if(!frames.value.length||material.value!=='GST225')return
 const current=new Worker(new URL('./scan.worker.mjs',import.meta.url),{type:'module'})
 worker=current
 current.onmessage=({data})=>{
  if(disposed||current!==worker)return
  if(data.data){scan.value=data;current.terminate()}
  else progress.value=data.progress
 }
 current.onerror=()=>{if(current===worker)failed.value=true;current.terminate()}
 worker.postMessage({frames:frames.value,cut:cut.value,tol:tol.value,teCut:teCut.value})
}
watch([cut,tol,teCut],run)
let loading=false
async function loadOriginal(){
 if(loading)return
 loading=true
 try{
  frames.value=await loadGST()
  if(disposed||material.value!=='GST225')return
  const query=new URLSearchParams(location.search)
  const initial=selectionFromQuery(query,frames.value,240,58)
  pair.value=initial.pair;q.value=initial.center;t.value=initial.t
  run()
  if(location.hash==='#local')nextTick(()=>scene.value?.closest('#local')?.scrollIntoView())
 }catch{failed.value=true}finally{loading=false}
}
function changeMaterial(key){
 if(key===material.value)return
 stop()
 worker?.terminate()
 worker=null
 material.value=key
 const url=new URL(location.href)
 url.hash=''
 for(const name of ['material','atom','frame','pair'])url.searchParams.delete(name)
 if(key!=='GST225')url.searchParams.set('material',key)
 history.replaceState(history.state,'',url)
 if(key==='GST225'){
  pair.value=false
  if(!frames.value.length)loadOriginal()
  else if(!scan.value)run()
 }
}
onMounted(()=>{
 const key=new URLSearchParams(location.search).get('material')
 if(Object.hasOwn(materials,key))material.value=key
 else loadOriginal()
})
onBeforeUnmount(()=>{disposed=true;stop();worker?.terminate()})
watchPostEffect(()=>{
 if(scene.value&&row.value)render(scene.value.getContext('2d'),atoms.value,row.value,mode.value,q.value,v.value,cut.value,teCut.value,az.value,alt.value)
})
function rotate(e){
 if(drag){az.value=drag[2]+.012*(e.clientX-drag[0]);alt.value=drag[3]-.012*(e.clientY-drag[1])}
}
function startDrag(e){drag=[e.clientX,e.clientY,az.value,alt.value];scene.value.setPointerCapture(e.pointerId)}
function stop(){clearInterval(timer);playing.value=false}
function jump(k){stop();t.value=Math.max(0,Math.min(240,k))}
function select(m,e=null){
 event.value=e;mode.value=m
 az.value=[-.47,.7,-1.13,.08,-.305][m];alt.value=[-.07,.46,-.015,.15,-.565][m]
 if(m===0)q.value=58
 jump(pivot.value)
}
function reset(){
 if(material.value!=='GST225')return extra.value?.reset()
 cut.value=3.5;tol.value=.5;teCut.value=5.2;keep.value=3;select(0);pair.value=false
 nextTick(()=>cluster.value?.reset())
}
function play(){
 if(playing.value)return stop()
 const a=mode.value<2?0:Math.max(0,pivot.value-7),b=mode.value<2?240:Math.min(240,pivot.value+7)
 if(t.value>=b||t.value<a)t.value=a
 playing.value=true
 timer=setInterval(()=>{if(++t.value>=b)stop()},mode.value<2?180:660)
}
function png(){
 const a=document.createElement('a')
 a.href=scene.value.toDataURL();a.download='GST225-F'+t.value+'.png';downloadResult(a)
}
function save(kind){
 const data=scan.value.data,fmt=x=>Number(x.toFixed(5))
 const file='GST225-'+kind+'-'+cut.value+'-'+tol.value+'-'+teCut.value
 if(kind==='frames')csv(file,[['frame','source_index','ABAB','ABABAB','four_angles_pm20','Te_FCC','Ge_at_Te6','Sb_at_Te6','vacancy_candidate','ambiguous'],...data.map(r=>r.table)])
 if(kind==='sites')csv(file,[['frame','label','center_ID','x_A','y_A','z_A','dmin_A','Te1','Te2','Te3','Te4','Te5','Te6'],...data.flatMap(r=>r.sites.map(s=>[r.t,s.label,s.k==null?'':s.k+1,...s.c.map(fmt),fmt(s.d),...s.ids.map(i=>i+1)]))])
 if(kind==='events')csv(file+'-'+keep.value,[['from','to','type','ID1','ID2','ID3','ID4','ID5','ID6','distance14_before_A','distance14_after_A','double_four_frames','hex_frames'],...events.value.map(e=>[e.t-1,e.t,e.direction===1?'split':'merge',...e.v.map(i=>i+1),fmt(e.d1),fmt(e.d2),e.life,e.hexLife])])
}
</script>
<template>
 <div class="physics-tool lab" data-share-wait="#local">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p><h1>{{frontmatter.title}}</h1>
   <p class="tool-desc">{{frontmatter.description}}</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset"/>
   <div class="row materials" role="group" aria-label="対象物質">
    <button v-for="key in ['GST225',...Object.keys(materials)]" :key="key" class="action" :class="{run:material===key}" :aria-pressed="material===key" @click="changeMaterial(key)">{{materials[key]?.label||'Ge₂Sb₂Te₅ · GST225'}}</button>
   </div>
   <Series v-if="material!=='GST225'" ref="extra" :key="material" :material="material"/>
   <template v-else>
   <div class="row links">
    <a href="#local">原子の近傍と環</a>
    <a href="#extract" @click="stop">局所構造の切り出し · DFT / NEB</a>
    <a href="#temperature">600 K・610 K の結晶化</a>
    <a href="#reference">ガラスと液体の比較</a>
   </div>
   <p v-if="failed" class="problem">軌跡の照合または全フレームの解析に失敗しました。再読み込みしてください。</p>
   <div v-if="row" class="workbench" id="local" data-conditions>
    <section class="editor">
     <h2>どこで局所秩序が生まれるか</h2>
     <div class="choices" role="group" aria-label="解析の種類" data-share-switch><button v-for="(m,i) in modes" :key="m" :aria-pressed="!event&&mode===i" @click="select(i)">{{m}}</button></div>
     <template v-if="mode===0">
      <label>中心原子<select v-model="q"><option v-for="(a,i) in atoms" :key="i" :value="i">{{name(i)}}</option></select></label>
      <div class="strip">{{name(q)}} · {{row.fcc.includes(q)?'Te FCC':row.sites.some(s=>s.k===q)?'Te₆':'—'}}<br>
       &lt; {{cut}} Å　{{near.map(name).join(' · ')||'—'}}<br>
       隣接する空孔候補　{{local.filter(s=>s.label==='V').length}}
      </div>
      <p>F240 の Te #59 から始めます。周囲の Ge・Sb と、黄色い破線の先にある空いた位置に注目してください。薄紫の球は遠い側の Te です。</p>
      <div class="row"><button class="action" v-for="k in [204,210,223,240]" :key="k" @click="jump(k)">F{{k}}</button></div>
      <details><summary>関連する八面体の中心と最近接距離 ({{local.length}})</summary>
       <p v-for="(s,i) in local" :key="i">{{s.k==null?s.label:name(s.k)}} · ({{s.c.map(x=>x.toFixed(2)).join(', ')}}) Å · d = {{s.d.toFixed(2)}} Å</p>
      </details>
     </template>
     <template v-else-if="mode===1">
      <p>全315原子のうち、Te の FCC 中心と Te₆ 八面体内の Ge・Sb を緑で囲みます。各元素の判定が異なるため、合計を結晶化率として使えません。</p>
      <div class="strip">Te FCC　{{row.table[5]}} / 175<br>Ge @ Te₆　{{row.table[6]}} / 70<br>Sb @ Te₆　{{row.table[7]}} / 70<br>V　{{row.table[8]}}　保留　{{row.table[9]}}</div>
     </template>
     <template v-else>
      <div class="read">{{name(v[0])}} – {{name(v[3])}}</div>
      <div class="strip">{{d(v[0],v[3]).toFixed(3)}} Å · {{d(v[0],v[3])<cut?'結合あり':'閾値以上'}}<br>
       6員環　{{n(row.r6)}}　4員環　{{n(row.r4)}}<br>
       直角に近い4員環　{{n(row.squares)}}<br>Te₆　{{marked.join(' · ')||'—'}}<br>Te FCC　{{v.filter(i=>row.fcc.includes(i)).length}}</div>
      <p v-if="event">連続フレーム数　6員環 × {{event.hexLife}} · 4+4 × {{event.life}}</p>
      <p v-else-if="mode===2">F89 の外周に 3.499 Å の対があります。結合距離を 3.4 Å に変えると、分割前の6員環が残るか確認できます。</p>
      <p v-else-if="mode===3">F126、127、132 を順に見てください。初期条件では二つの4員環が一度開き、同じ6原子で再び閉じます。</p>
      <p v-else>F179 と F180 の Ge の緑の縁を比較します。新しい4員環の形成と Te の FCC 判定は同時でしょうか。</p>
      <div class="row"><button class="action" v-for="k in [pivot-6,pivot-5,pivot-1,pivot,pivot+1,pivot+6].filter(x=>x>=0&&x<=240)" :key="k" @click="jump(k)">F{{k}}</button></div>
      <button class="action" @click="stop();cluster.showPair(pivot-1,focus,v)">F{{pivot-1}} → F{{pivot}} · 環を含めて NEB 用に切り出す</button>
     </template>
     <h2>判定条件と環の検索</h2>
<details class="tool-fold settings" data-fold-settings><summary>距離と持続時間のしきい値<small>結合 {{cut}} Å · Te CNA {{teCut}} Å · 持続 {{keep}} フレーム</small></summary>
     <div class="controls">
      <label>結合距離 (Å)<select v-model="cut"><option v-for="x in [3.3,3.4,3.5,3.6,3.7]" :key="x" :value="x">{{x}}</option></select></label>
      <label>Te CNA (Å)<select v-model="teCut"><option v-for="x in [4.8,5,5.2,5.4,5.6]" :key="x" :value="x">{{x}}</option></select></label>
      <label>中点の許容差 (Å)<select v-model="tol"><option v-for="x in [.3,.4,.5,.6]" :key="x" :value="x">{{x}}</option></select></label>
      <label>前後の最短持続数<select v-model="keep" @change="event&&select(4)"><option v-for="x in [1,2,3,4,5,6,8]" :key="x" :value="x">{{x}}</option></select></label>
     </div>
</details>





     <template v-if="scan">
      <div class="strip">6 → 4+4　{{forward}}　 /　4+4 → 6　{{events.length-forward}}</div>
      <label>同じ6原子を追跡<select :value="events.indexOf(event)" @change="select(2,events[+$event.target.value])">
       <option disabled value="-1">変化を選択 ({{events.length}})</option>
       <option v-for="(e,i) in events" :key="i" :value="i">F{{e.t}} · {{e.direction===1?'6 → 4+4':'4+4 → 6'}} · {{name(e.v[0])}} – {{name(e.v[3])}}</option>
      </select></label>
      <div class="row"><button data-bs-export class="action" v-for="k in ['frames','sites','events']" :key="k" @click="save(k)">{{k}} CSV</button></div>
     </template>
     <p v-else-if="!failed" role="status">全フレームを解析中　{{progress}} / 241</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>{{event?'環の追跡':modes[mode]}}</h2><button class="action" @click="png">PNG ↓</button></div>
     <div class="buttons"><button v-for="{indices,label} in axisViews" :key="label" type="button" class="action" @click="setAxis(indices)">{{label}}</button></div>
     <canvas ref="scene" width="1240" height="840" @pointerdown="startDrag" @pointermove="rotate" @lostpointercapture="drag=null" :aria-label="modes[mode]"></canvas>
     <div class="row legend"><span v-for="(c,k) in colors" :key="k"><b :style="{color:c}">{{k==='V'||k==='FCC'?'◯':'●'}}</b> {{k==='V'?legends[8]:k==='FCC'?'局所秩序':k}}</span></div>
     <div class="row">
      <button class="action run" @click="play">{{playing?'停止':'再生'}}</button>
      <button class="action" :disabled="t===0" @click="jump(t-1)">−1</button>
      <input type="range" min="0" max="240" :value="t" @input="jump(+$event.target.value)" aria-label="Frame">
      <button class="action" :disabled="t===240" @click="jump(t+1)">+1</button>
      <strong>F{{t}} / 240</strong>
     </div>
     <template v-if="scan">
      <div class="row"><span v-for="(k,i) in cols" :key="k"><b :style="{color:series[i].color}">━</b> {{legends[k]}} {{row.table[k]}}</span></div>
      <PathPlot :series="series" :cursor="t" selectable xlabel="Frame" ylabel="Count" @pick="jump"/>
     </template>
    </section>
   </div>
   <p v-else-if="!failed">軌跡を読み込み中</p>
   <LocalCluster v-if="row" ref="cluster" data-conditions :frames="frames" :frame="t" :atom="focus" :pair="pair" :ring="v" :rings="events" :order="scan?.data" @show="showLocal"/>
   <div class="row links">
    <a :href="'/tools/trajectory?gstFrame='+t+'&atom='+(focus+1)">軌跡解析で開く · F{{t}} #{{focus+1}}</a>
    <a href="/tools/dft?mode=gst">結晶のフォノン（MACE）</a>
    <a href="/tools/gst225.txt">GAP-MD · CC BY-SA 4.0</a>
   </div>
   <Temperature/>
   <Reference :cut="cut" :row="row"/>
   </template>
   <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>
canvas{touch-action:none;cursor:grab}
.materials{margin-bottom:18px}
#local{scroll-margin-top:110px}
.legend{color:#f5faff;background:#102235;padding:8px 12px;font-size:13px;border-radius:9px;justify-content:space-around}
</style>
