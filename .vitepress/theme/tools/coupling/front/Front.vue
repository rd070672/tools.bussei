<script setup>
import Reading from '../Reading.vue'
import AutoProperties from '../AutoProperties.vue'
import Milestones from '../Milestones.vue'
import {ref,computed,shallowRef,watch,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase,useData} from 'vitepress'
import {tables,parseEam} from '../../md/eam.mjs'
import {groups,all,integers,defaults,material,enabled,metals,geometries,boundaries,issue,plan} from './settings.mjs'
import {referenceData,referenceKey} from './references.mjs'
import {nuclei,displacement} from './phase.mjs'
import {fmt,measures,errors,measured} from './labels.mjs'
import {clean} from './archive.mjs'
import {exportData,save,loadArchive} from './io.mjs'
import Kinetics from './Kinetics.vue'
const kinetics=ref(false),tracked=ref(null)
import ScalePanel from './ScalePanel.vue'
import Plot from './Plot.vue'
import Guide from './Guide.vue'
import Preview from './Preview.vue'
import ToolFooter from '../../ToolFooter.vue'

const p=ref(defaults()), info=computed(()=>plan(p.value))
const config=ref(-1), message=ref(''),origin=ref(''), busy=ref(false),paused=ref(false)
const saving=ref(false),loading=ref(false),expanded=ref(''),index=ref(0),playing=ref(false),follow=ref(true)
const rows=shallowRef([]), progress=shallowRef(null)
const primary=ref('speed'),secondary=ref('solid'),download=ref('history')
const snapshots=computed(()=>rows.value.filter(r=>r.snapshot))
const frame=computed(()=>snapshots.value[index.value])
const stats=computed(()=>frame.value?.stats)
const mdTime=computed(()=>rows.value.map(r=>r.stats.mdTime))
const pfTime=computed(()=>rows.value.map(r=>r.stats.pfTime))
const metric=(s,k)=>measured(s,k,p.value.window)??NaN
const history=k=>rows.value.map(r=>metric(r.stats,k))
const driving=computed(()=>rows.value.at(-1)?.stats.index??0)
const potential=computed(()=>p.value.eam?parseEam(p.value.eam.name,p.value.eam.text):null)
const warning=computed(()=>{
  try{
    if(potential.value&&!potential.value.symbols.includes(p.value.metal))return 'eam'
    const bad=issue(p.value,potential.value?.cut)
    if(bad)return bad
    nuclei(p.value)
    return ''
  }catch(e){return e.message==='packing'?'packing':'eam'}
})
const warnField=computed(()=>all.find(([key])=>key===warning.value))
const preview=computed(()=>({...p.value}))
const summaries=['材料と寸法','原子運動と融解','核と界面','温度と境界','連成と精度']
const files={
 history:'全ステップ履歴 CSV',trials:'連成反復 CSV',
 atoms:'原子座標・物性 CSV',layers:'Z 断面 CSV',rdf:'動径分布 CSV',
 field:'PF 全格子 CSV',archive:'再生用データ一式'
}
const groupsOfStats=[
 ['原子系',['mdShift','Q','mdT','cn','msd','potential','kinetic','total','pressure']],
 ['組織と熱',['pfShift','solid','area','equivalent','length','meanT','minT','maxT','exchange']],
 ['連成状態',['speed','raw','scatter','target','interfaceT','residual','iterations','sub','drift']]
]
const references=shallowRef(null),reuseRef=ref(true)
const sameRef=computed(()=>p.value.autoHeat&&references.value?.key===referenceKey(p.value))
const stages={calibrate:'固液参照セルを計算中',heat:'中央層を加熱中',relax:'全体を調温中',trial:'連成計算中'}
let worker,timer,token=0
function endPlay(){clearInterval(timer);playing.value=false}
function stop(){
  worker?.terminate()
  worker=null
  busy.value=false
  progress.value=null
  paused.value=false
  endPlay()
}
function invalidate(){
  token++
  stop()
  loading.value=false
  tracked.value=null
  rows.value=[]
  index.value=0
  follow.value=true
  message.value=''
  origin.value=''
  expanded.value=''
}
watch(p,invalidate,{deep:true,flush:'sync'})
function changeMetal(name){
  p.value={...p.value,...material(name),eam:undefined}
}
function changeShape(i){
  const q=p.value
  q.shape=i
  if(i===1&&q.radius>=q.length/8) q.radius=Number((q.length/14).toFixed(3))
}
function preset(kind) {
  const q=defaults(p.value.metal)
  if(p.value.nep)Object.assign(q,{nep:true,outer:p.value.outer})
  if(kind==='large')Object.assign(q,{shape:0,nx:10,ny:10,nz:24,n:256,length:80,radius:14,steps:48,stride:2})
  if(kind==='wave')Object.assign(q,{shape:3,n:192,length:60,gradX:4,steps:36,wave:3})
  if(kind==='many')Object.assign(q,{shape:1,count:9,radius:3,n:192,length:60,steps:36})
  p.value=q
}
function show(i){
  index.value=Math.min(Math.max(i,0),snapshots.value.length-1)
  follow.value=index.value===snapshots.value.length-1
}
function atStep(i){
  endPlay()
  let a=0
  snapshots.value.forEach((r,k)=>{if(Math.abs(r.stats.index-i)<Math.abs(snapshots.value[a].stats.index-i))a=k})
  show(a)
}
function play(){
  if(playing.value){endPlay();return}
  if(index.value===snapshots.value.length-1)show(0)
  playing.value=true
  timer=setInterval(()=>{if(index.value===snapshots.value.length-1)endPlay();else show(index.value+1)},260)
}
function run(){
  if(warning.value)return
  invalidate()
  busy.value=true
  const current=token
  function fail(e){
    if(current!==token)return
    stop()
    message.value=errors[e]??errors.numeric
  }
  try{
    worker=new Worker(new URL('./front.worker.mjs',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if(current!==token)return
      if(data.failed)return fail(data.failed)
      if(data.row){
        if(!data.row.stats.index&&p.value.autoHeat)references.value=referenceData(p.value,data.row.stats)
        rows.value=rows.value.concat(displacement(p.value,data.row,rows.value[0],rows.value.at(-1)))
        if(data.row.snapshot&&follow.value)show(snapshots.value.length-1)
      }
      if(data.phase)progress.value=data
      if(data.paused)paused.value=true
      if(data.done){stop();origin.value='done'}
    }
    worker.onerror=()=>fail('numeric')
    worker.postMessage({p:toRaw(p.value),cache:sameRef.value&&reuseRef.value?references.value:null})
  }catch{fail('numeric')}
}
function pause(){
  worker.postMessage(paused.value?'resume':'pause')
  paused.value=false
}
async function restore(input) {
  invalidate()
  const current=token
  loading.value=true
  try{
    if(!input){
      const response=await fetch(withBase('/tools/eam/md-pf-ni.bin'))
      if(!response.ok)throw Error()
      input=await response.blob()
    }
    const data=await loadArchive(input)
    if(current!==token)return
    p.value=data.p
    if(!input.name)references.value=referenceData(data.p,data.rows[0].stats)
    data.rows.forEach((r,i)=>displacement(data.p,r,data.rows[0],data.rows[i-1]))
    rows.value=data.rows
    show(snapshots.value.length-1)
    origin.value=input.name?'import':'example'
  }catch{if(current===token)message.value=input?.name?errors.file:errors.load}
  finally{if(current===token)loading.value=false}
}
async function open(e){
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  if(file.name.endsWith('.mdpf'))return restore(file)
  if(file.size>16*1024*1024){message.value=errors.file;return}
  const current=++token
  loading.value=false
  try{
    const text=await file.text()
    if(current!==token)return
    if(file.name.endsWith('.json')) p.value=clean(JSON.parse(text))
    else{
      if(!parseEam(file.name,text).symbols.includes(p.value.metal))throw Error()
      p.value={...p.value,nep:false,outer:1,autoHeat:false,eam:{name:file.name,text}}
    }
  }catch{message.value=errors.file}
}
async function exportFile(){
  saving.value=true
  try{await exportData(download.value,p.value,rows.value,frame.value)}
  catch{message.value=errors.file}
  finally{saving.value=false}
}
onMounted(()=>restore())
onUnmounted(()=>{token++;stop()})
const {frontmatter}=useData()
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero"><div class="tool-wrap">
      <a class="tool-label" :href="withBase('/tools/multiscale#md-pf')">← <span>マルチスケール計算</span></a>
      <h1>{{frontmatter.title}}</h1>
      <p class="tool-desc">界面温度を原子セルに渡し、結晶秩序から求めた移動速度を凝固組織に戻します。</p>
    </div></header>
    <main class="tool-wrap tool-body">
  <Reading id="md-pf"/>
      <section class="setup">
        <div class="bar">
          <h2>計算条件</h2>
          <div class="row">
            <button :disabled="busy" @click="p=defaults()">初期設定</button>
            <button :disabled="busy||loading" @click="restore()">Ni 計算例</button>
            <button :disabled="!!warning" @click="save('md-pf.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
            <label class="btn" v-if="!busy">条件・結果読込<input type="file" accept=".json,.mdpf" @change="open"></label>
          </div>
        </div>
        <fieldset :disabled="busy">
          <div class="row potential">
            <button id="quick-front" type="button" @click="p={...defaults(),nx:4,ny:4,nz:12,n:96,steps:24}">Ni · EAM 短時間設定</button>
            <label for="engine">原子間ポテンシャル</label>
            <select id="engine" :value="p.nep?'nep':'eam'" @change="p={...p,nep:$event.target.value==='nep',outer:$event.target.value==='nep'?5:1,eam:undefined}">
              <option value="eam">EAM</option><option value="nep">NEP89 · ML</option>
            </select>

          </div>
          <div class="quick">
            <label>金属<select id="metal" :value="p.metal" @change="changeMetal($event.target.value)"><option v-for="m in metals" :key="m">{{m}}</option></select></label>
            <label>初期構造<select id="shape" :value="p.shape" @change="changeShape(+$event.target.value)"><option v-for="(m,i) in geometries" :key="m" :value="i">{{m}}</option></select></label>
            <label>過冷度 (K)<input id="under" type="number" v-model.number="p.under" step="any"></label>
            <label>連成ステップ数<input id="steps" type="number" min="1" max="5000" v-model.number="p.steps"></label>
          </div>
          <AutoProperties kind="front" :p="p" :s="stats" :cached="sameRef&&reuseRef" @change="p=$event"/>
          <label v-if="sameRef" class="row"><input id="reuse-ref" v-model="reuseRef" type="checkbox"><span>固液の参照値を再利用</span></label>
          <div class="row tabs">
            <button v-for="(name,i) in summaries" :key="i" :aria-expanded="config===i" @click="config=config===i?-1:i"><span>{{name}}</span> {{config===i?'−':'＋'}}</button>
          </div>
          <div v-if="config>=0" class="config">
            <div v-if="config===0&&!p.nep" class="row">
              <strong>EAM</strong><small>{{p.eam?.name||tables[p.metal][0]}}</small>
              <label class="btn">EAM 表読込<input type="file" accept=".eam,.alloy,.fs" @change="open"></label>
              <button v-if="p.eam" @click="delete p.eam">標準表に戻す</button>
            </div>
            <div class="inputs">
              <label v-if="config===3">外周の境界条件<select v-model="p.boundary"><option v-for="(v,i) in boundaries" :key="i" :value="i">{{v}}</option></select></label>
              <template v-for="[key,title,unit,min,max,,kind] in groups[config][1]" :key="key">
                <label v-if="key!=='steps'&&key!=='under'&&!(key==='latent'&&p.autoHeat)&&enabled(p,kind)">
                  <span>{{title}}</span> <small>{{unit}}</small>
                  <input :id="key" type="number" v-model.number="p[key]" :min="min" :max="max" :step="integers.has(key)?1:'any'" :aria-invalid="warning===key">
                </label>
              </template>
            </div>
            <div class="row preset">
              <small>条件セット</small>
              <button @click="preset('large')">大規模単一核</button>
              <button @click="preset('wave')">温度勾配と波状界面</button>
              <button @click="preset('many')">多核凝固</button>
            </div>
          </div>
        </fieldset>
        <p v-if="warning" class="problem" role="alert">
          <template v-if="warnField">{{warnField[1]}} · {{warnField[3]}} – {{warnField[4]}} {{warnField[2]}}</template>
          <template v-else>{{errors[warning]}}</template>
        </p>
        <div class="runline">
          <div v-if="!warning" class="plan">
            <span><b>MD</b> {{info.N.toLocaleString('en-US')}} <span>原子</span> · {{fmt(info.md*p.steps)}} ps</span>
            <span><b>PF</b> {{p.n}} × {{p.n}} · {{fmt(info.pf*p.steps)}} ps</span>
            <small>≈ {{info.memory}} MiB</small>
          </div>
          <div class="row">
            <button v-if="busy" @click="pause">{{paused?'再開':'一時停止'}}</button>
            <button class="launch" :disabled="!!warning" @click="busy?(stop(),origin='stopped'):run()">{{busy?'停止':'連成計算を実行'}}</button>
          </div>
        </div>
        <div v-if="busy" class="progress" role="status">
          <span v-if="progress">{{stages[progress.phase]}} {{progress.step}} <span v-if="progress.iter">· Iter. {{progress.iter}} {{progress.sub||''}}</span></span>
          <progress :max="p.steps" :value="driving"></progress><span>{{driving}} / {{p.steps}}</span>
          <small v-if="paused">停止中</small>
        </div>
        <p v-if="message" class="problem" role="alert">{{message}}</p>
      </section>
      <section v-if="frame" class="timeline">
        <strong v-if="origin==='example'">保存済みの Ni 計算例</strong>
        <strong v-else-if="origin==='import'">読込結果</strong>
        <strong v-else-if="origin==='done'">計算完了</strong>
        <strong v-else>確定済みの結果</strong>
        <button :disabled="snapshots.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
        <input v-model.number="index" aria-label="表示時点" type="range" min="0" :max="snapshots.length-1" @input="endPlay();follow=+$event.target.value===snapshots.length-1">
        <small>Step {{stats.index}} / {{driving}}</small>
        <span class="clock">MD {{fmt(stats.mdTime)}} ps　PF {{fmt(stats.pfTime)}} ps</span>
      </section>
      <Milestones v-if="frame" id="md-pf" :rows="snapshots" :index="index" :p="p" @pick="show($event);endPlay()"/>
      <div class="row tabs" v-if="frame">
       <button :aria-expanded="!kinetics" @click="kinetics=false">連成履歴と物性</button>
       <button id="kinetics" :aria-expanded="kinetics" @click="kinetics=true">原子の取り込みと凝固熱</button>
      </div>
      <div v-if="frame" class="pairing">
        <ScalePanel :tracked="tracked" v-show="expanded!==2" md :p="p" :row="frame" :expanded="expanded===1" @expand="expanded=expanded===1?'':1"/>
        <ScalePanel :initial="rows[0].snapshot.phi" v-show="expanded!==1" :p="p" :row="frame" :expanded="expanded===2" @expand="expanded=expanded===2?'':2"/>
      </div>
      <template v-else-if="!warning">
        <div class="timeline"><strong>{{loading?'計算例の読込中':'計算前の初期構造'}}</strong>
        <small>条件変更後は実行ボタンで再計算してください。</small></div>
        <Preview :p="preview"/>
      </template>
      <template v-if="frame">
        <Kinetics v-if="kinetics" :rows="rows" :frames="snapshots" :p="p" :index="index" @pick="show($event);endPlay()" @atom="tracked={id:$event};expanded=''"/>
        <section class="analysis">
          <div class="bar">
            <h2>連成履歴</h2>
            <div class="row">
              <select v-model="download" aria-label="出力項目"><option v-for="(name,key) in files" :key="key" :value="key">{{name}}</option></select>
              <button class="save" :disabled="saving" @click="exportFile"><span>保存</span> ↓</button>
            </div>
          </div>
          <div class="pairing">
            <div>
              <select aria-label="MD 時間軸の表示量" v-model="primary">
                <option v-for="([title],key) in measures" :key="key" :value="key">{{title}}</option>
              </select>
              <Plot :title="measures[primary][0]" :unit="measures[primary][1]" :x="mdTime" :y="history(primary)" axis="MD (ps)" :selected="stats.index" @pick="atStep"/>
            </div>
            <div>
              <select aria-label="PF 時間軸の表示量" v-model="secondary">
                <option v-for="([title],key) in measures" :key="key" :value="key">{{title}}</option>
              </select>
              <Plot :title="measures[secondary][0]" :unit="measures[secondary][1]" :x="pfTime" :y="history(secondary)" axis="PF (ps)" color="#0f9996" :selected="stats.index" @pick="atStep"/>
            </div>
          </div>
          <p class="caption">グラフをクリックすると最寄りの保存時点を表示します。分布と断面の出力は表示中の時点に対応します。</p>
          <div class="metrics">
            <section v-for="[label,keys] in groupsOfStats" :key="label"><h3>{{label}}</h3>
              <dl><div v-for="key in keys" :key="key"><dt>{{measures[key][0]}}</dt><dd>{{fmt(metric(stats,key))}} <small>{{measures[key][1]}}</small></dd></div></dl>
            </section>
          </div>
          <details v-if="frame.trials.length" class="trace">
            <summary><span>温度収束の内訳</span> · Step {{stats.index}}</summary>
            <table>
              <thead><tr><th>Iter.</th><th>MD (K)</th><th>PF (K)</th><th>|ΔT| (K)</th><th>v (m/s)</th></tr></thead>
              <tbody><tr v-for="t in frame.trials" :key="t.iter"><td>{{t.iter}}</td><td>{{fmt(t.target)}}</td><td>{{fmt(t.mid)}}</td><td>{{fmt(t.residual)}}</td><td>{{fmt(t.speed)}}</td></tr></tbody>
            </table>
          </details>
        </section>
      </template>
      <Guide/>
      <ToolFooter/>
    </main>
  </div>
</template>

<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.potential{margin-bottom:13px}.potential label{margin:0}.potential select{width:auto;margin:0}
</style>
