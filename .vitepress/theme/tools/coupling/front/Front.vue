<script setup>
import {ref,computed,shallowRef,watch,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase} from 'vitepress'
import {tables,parseEam} from '../../md/eam.mjs'
import {groups,all,integers,defaults,material,enabled,metals,geometries,boundaries,issue,plan} from './settings.mjs'
import {nuclei,displacement} from './phase.mjs'
import {fmt,measures,errors} from './labels.mjs'
import {clean} from './archive.mjs'
import {exportData,save,loadArchive} from './io.mjs'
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
const history=k=>rows.value.map(r=>r.stats[k])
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
const stages={heat:'中央層を加熱中',relax:'全体を調温中',trial:'連成計算中'}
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
  if(kind==='large')Object.assign(q,{nx:10,ny:10,nz:24,n:256,length:80,radius:14,steps:48,stride:2})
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
        rows.value=rows.value.concat(displacement(p.value,data.row,rows.value[0],rows.value.at(-1)))
        if(data.row.snapshot&&follow.value)show(snapshots.value.length-1)
      }
      if(data.phase)progress.value=data
      if(data.paused)paused.value=true
      if(data.done){stop();origin.value='done'}
    }
    worker.onerror=()=>fail('numeric')
    worker.postMessage(toRaw(p.value))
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
      p.value.eam={name:file.name,text}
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
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero"><div class="tool-wrap">
      <a class="tool-label" :href="withBase('/tools/multiscale#md-pf')">← <span>マルチスケール計算</span></a>
      <h1>MD–PF · 固液界面の移動と凝固</h1>
      <p class="tool-desc">界面温度を原子セルに渡し、結晶秩序から求めた移動速度を凝固組織に戻します。</p>
    </div></header>
    <main class="tool-wrap tool-body">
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
          <div class="quick">
            <label>金属<select id="metal" :value="p.metal" @change="changeMetal($event.target.value)"><option v-for="m in metals" :key="m">{{m}}</option></select></label>
            <label>初期構造<select id="shape" :value="p.shape" @change="changeShape(+$event.target.value)"><option v-for="(m,i) in geometries" :key="m" :value="i">{{m}}</option></select></label>
            <label>過冷度 (K)<input id="under" type="number" v-model.number="p.under" step="any"></label>
            <label>連成ステップ数<input id="steps" type="number" min="1" max="5000" v-model.number="p.steps"></label>
          </div>
          <div class="row tabs">
            <button v-for="(name,i) in summaries" :key="i" :aria-expanded="config===i" @click="config=config===i?-1:i"><span>{{name}}</span> {{config===i?'−':'＋'}}</button>
          </div>
          <div v-if="config>=0" class="config">
            <div v-if="config===0" class="row">
              <strong>EAM</strong><small>{{p.eam?.name||tables[p.metal][0]}}</small>
              <label class="btn">EAM 表読込<input type="file" accept=".eam,.alloy,.fs" @change="open"></label>
              <button v-if="p.eam" @click="delete p.eam">標準表に戻す</button>
            </div>
            <div class="inputs">
              <label v-if="config===3">外周の境界条件<select v-model="p.boundary"><option v-for="(v,i) in boundaries" :key="i" :value="i">{{v}}</option></select></label>
              <template v-for="[key,title,unit,min,max,,kind] in groups[config][1]" :key="key">
                <label v-if="key!=='steps'&&key!=='under'&&enabled(p,kind)">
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
      <div v-if="frame" class="pairing">
        <ScalePanel v-show="expanded!==2" md :p="p" :row="frame" :expanded="expanded===1" @expand="expanded=expanded===1?'':1"/>
        <ScalePanel :initial="rows[0].snapshot.phi" v-show="expanded!==1" :p="p" :row="frame" :expanded="expanded===2" @expand="expanded=expanded===2?'':2"/>
      </div>
      <template v-else-if="!warning">
        <div class="timeline"><strong>{{loading?'計算例の読込中':'計算前の初期構造'}}</strong>
        <small>条件変更後は実行ボタンで再計算してください。</small></div>
        <Preview :p="preview"/>
      </template>
      <template v-if="frame">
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
              <dl><div v-for="key in keys" :key="key"><dt>{{measures[key][0]}}</dt><dd>{{fmt(stats[key])}} <small>{{measures[key][1]}}</small></dd></div></dl>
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
<style scoped>
.tool-wrap{width:min(94%,1380px)}
.tool-hero{padding:30px 0 68px}
h1{font-size:clamp(24px,3vw,34px);margin:6px 0}
.setup,.analysis{border-radius:15px;border:1px solid var(--line);background:var(--vp-c-bg);padding:18px 24px;box-shadow:var(--vp-shadow-1)}
fieldset{border:none;padding:0;min-width:0;margin:0}
.quick,.inputs,.metrics,.pairing{display:grid;gap:14px 20px;grid-template-columns:repeat(4,minmax(0,1fr))}
.quick label,.inputs label{font-size:14px;color:var(--vp-c-text-1);min-width:0;margin:0;display:flex;flex-direction:column;justify-content:end}
.quick input,.inputs input,select{height:38px;margin-top:5px;font-size:15px}
.inputs small{line-height:1}
.inputs label{display:block;align-self:end}
.inputs label>span{font-size:14px;font-weight:550;color:inherit}
.row,.runline,.plan,.timeline,.progress{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.row button,.btn,.timeline button{color:var(--accent);font-weight:550;padding:6px 10px;border-radius:7px;background:var(--vp-c-bg-soft);font-size:13px;min-height:32px;line-height:1.5}
button:enabled:hover,.btn:hover,.tabs button[aria-expanded=true]{background:var(--vp-c-brand-soft)}
.btn{cursor:pointer;margin:0;position:relative}
.btn input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.btn:focus-within{outline:2px solid var(--accent)}
.tabs{margin:16px 0 12px}
.tabs button{padding:8px 13px}
.config{border-top:1px solid var(--line);padding:12px 0}
.config .inputs{margin:10px 0}
.preset{padding-top:6px}
.plan{gap:18px}
.plan b{color:var(--accent)}
.runline{justify-content:space-between;border-top:1px solid var(--line);padding-top:13px}
.progress{margin-top:12px}
progress,.timeline input{flex:1;min-width:120px}
input[type=range]{padding:0;height:28px;background:none;border:none}
.row .launch,.row .save{background:var(--vp-c-brand-3);color:white;font-size:15px;padding:10px 18px}
.row .launch:enabled:hover,.row .save:enabled:hover{background:var(--vp-c-brand-2)}
.timeline,.plan,.progress{font-variant-numeric:tabular-nums;font-size:14px}
.timeline{gap:11px;margin:14px 0;padding:4px 0}
.timeline strong{font-size:14px;font-weight:600}
.clock,small,.caption{color:var(--muted);font-size:13px}
.pairing{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.analysis{margin-top:20px}
.analysis select{margin:0 0 12px;appearance:auto}
.analysis .row select{margin:0;width:auto;max-width:100%}
.metrics{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:18px}
.metrics section{padding:14px;background:var(--vp-c-bg-soft);border-radius:12px;min-width:0}
.metrics h3{font-weight:650;margin-bottom:8px}
dl>div{padding:7px 0}
dt,dd{font-size:13px}
dd small{font-size:11px}
.trace{padding-top:15px;overflow:auto}
.trace summary{font-weight:600;cursor:pointer}
table{margin:12px 0;min-width:470px;width:100%;font-size:14px;text-align:right;font-variant-numeric:tabular-nums}
td,th{padding:6px 9px;border-bottom:1px solid var(--line)}
input[aria-invalid=true]{border-color:var(--vp-c-danger-1)}
@media(max-width:900px){
  .inputs,.quick,.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
  .setup,.analysis{padding:14px}
}
@media(max-width:740px){
  .pairing,.metrics{grid-template-columns:1fr}
  .tool-hero{padding:22px 0 54px}
  .tool-desc{font-size:14px}
  .row,.tabs{gap:6px}
  .tabs button,.row button,.btn{font-size:12px;padding:7px}
  .plan{gap:4px 14px}
  .timeline input{min-width:36%}
  .clock{width:100%;text-align:right}
  .bar{margin-bottom:12px}
  .row .launch{padding:10px 15px;font-size:14px}
  .analysis .row{width:100%}
  .analysis .row select{flex:1}
}
</style>
