<script setup>
import {toolPath} from '../tool-routes.mjs'
import {ref,shallowRef,computed,onMounted,onBeforeUnmount} from 'vue'
import {useData} from 'vitepress'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import {destinations} from '../structure-transfer.mjs'
import {presets,example,cluster,defaults,readModel} from './structure.mjs'
import {initial,calculate,measurement,measuredTransform,correctionKeys,omitted} from './spectra.mjs'
import {readZip,jobFor,inputZip,save,exportPlots} from './archive.mjs'
import {launch,request} from './local.mjs'
import Scene from './Scene.vue'
import Supercell from './Supercell.vue'
import Progress from './Progress.vue'
import {stage} from './progress.mjs'
import Plot from './Plot.vue'
const {frontmatter}=useData()
const model=shallowRef(example('fe')),name=ref(presets[0].name),preset=ref(presets[0])
const config=ref({...defaults}),settings=ref({...initial}),index=ref(0),sampling=ref('0'),extra=ref('')
const data=shallowRef(null),focus=ref(''),excluded=ref(new Set()),status=ref(''),issue=ref(''),busy=ref(false),key=ref('')
const raw=ref(false),components=ref(false),derivative=ref(false),compare=shallowRef(null),observed=shallowRef(null)
const upload=ref('energy'),observeError=ref(''),local=ref(null),sampleCount=ref(3)
const fields=[['cluster','クラスター半径 (Å)'],['scf','SCF 半径 (Å)'],['fms','FMS 半径 (Å)'],['rpath','最大半経路長 (Å)'],['kmax','最大 k (Å⁻¹)']]
const adjust=[['s02','S₀²',0,2,.01],['sigma2','σ² (Å²)',0,.03,.0001],['dr','ΔR (Å)',-.3,.3,.001],['e0','ΔE₀ (eV)',-15,15,.1]]
const durations={
 hematite:'Fe 1点 · EXAFS 12分44秒、XANES 34分40秒',
 magnetite:'Fe 1点 · EXAFS 5分43秒～9分4秒、XANES 32分51秒～33分43秒',
 zirconia:'Zr 1点 · EXAFS 9分20秒、XANES 27分52秒',
 fe:"Fe 1点 · EXAFS 3分16秒、XANES 15分9秒",fgt:"Fe 1点 · EXAFS 3分34秒～3分40秒、XANES 7分8秒～8分9秒",gst:"Ge 1点 · EXAFS 1分25秒～2分2秒、XANES 3分33秒～4分23秒"}
const labels={...destinations,'crystal-ai':'結晶構造予測',sqs:'SQS',interface:'界面',trajectory:'軌跡解析','local-md':'局所構造',neb:'反応経路'}
const blocked=ref(false),progress=shallowRef(null)
let serial=0,observation=0,controller
const original=shallowRef(null)
const averages=computed(()=>data.value?.sites??original.value?.data?.sites??[])
const species=computed(()=>[...new Set(model.value.atoms.map(a=>a.s))])
const element=computed(()=>model.value.atoms[index.value]?.s)
const choices=computed(()=>model.value.atoms.flatMap((a,i)=>a.s===element.value?[i]:[]))
const spec=computed(()=>{
 if(sampling.value==='custom'){
  const ids=extra.value.trim().split(/[\s,、]+/).map(s=>Number(s)-1)
  return {indices:ids,weights:ids.map(()=>1)}
 }
 if(sampling.value==='mean'&&averages.value.length)return {indices:averages.value.map(s=>s.index),weights:averages.value.map(s=>s.weight)}
 return {indices:[index.value],weights:[1]}
})
const customError=computed(()=>{
 if(sampling.value!=='custom')return ''
 const ids=spec.value.indices
 if(!extra.value.trim()||ids.length>32||new Set(ids).size!==ids.length||ids.some(i=>!choices.value.includes(i)))
  return element.value+' の異なる通し番号を1～32点指定してください。'
 return ''
})
function job(){
 if(blocked.value||customError.value)throw Error(customError.value||'構造を読み直してください。')
 const {indices,weights}=spec.value
 return jobFor(model.value,indices,weights,config.value,name.value)
}
function attempt(fn){try{return fn()}catch(e){return {error:e.message}}}
const same=computed(()=>data.value&&JSON.stringify(config.value)===JSON.stringify(data.value.job.p))
const selectedSites=computed(()=>{
 if(!data.value||sampling.value==='custom')return []
 return data.value.sites.filter(s=>sampling.value==='mean'||s.index===index.value)
})
const sites=computed(()=>same.value?selectedSites.value:[])
const awaitingExample=computed(()=>preset.value&&!data.value&&!busy.value)
const paths=computed(()=>sites.value.flatMap(s=>s.paths))
const chosen=computed(()=>paths.value.find(t=>t.key===focus.value))
const graph=computed(()=>sites.value.length?attempt(()=>calculate(sites.value,settings.value,excluded.value,focus.value)):null)
const activeStage=computed(()=>busy.value?stage(status.value,spec.value.indices):null)
const center=computed(()=>{
 if(busy.value)return activeStage.value?activeStage.value.atom-1:spec.value.indices[0]
 if(sampling.value==='custom'&&!customError.value)return spec.value.indices[0]
 return chosen.value?.index??index.value
})
const scene=computed(()=>blocked.value||customError.value?{error:customError.value||'構造例またはファイルを選択してください。'}:attempt(()=>cluster(model.value,center.value,config.value.cluster)))
const firstShell=computed(()=>{
 const a=scene.value
 if(!a.length||a.length<2)return '周囲に原子がありません'
 return a[1].r.toFixed(4)+' Å · '+a.filter(t=>Math.abs(t.r-a[1].r)<.001).length+' 原子'
})
function clearSelection(){focus.value='';excluded.value=omitted(selectedSites.value)}
function choose(i){
 extra.value='';index.value=i;sampling.value=String(i);clearSelection()
}
function sample(){
 const n=Math.min(32,choices.value.length,Math.max(1,Math.round(sampleCount.value||1)))
 extra.value=Array.from({length:n},(_,i)=>choices.value[Math.floor(i*choices.value.length/n)]+1).join(', ')
 sampling.value='custom';clearSelection()
}
function pickResult(v){
 if(v==='mean'){choose(averages.value[0].index);sampling.value='mean';clearSelection()}
 else choose(Number(v))
}
function expandCell(next,ns){
 ++serial
 if(!original.value)original.value={
  model:model.value,name:name.value,data:data.value,preset:preset.value,index:index.value,
  sampling:sampling.value,extra:extra.value,config:{...config.value},settings:{...settings.value}
 }
 const src=original.value
 model.value=next;name.value=src.name+' · '+ns.join(' × ')
 preset.value=null;data.value=null;issue.value=''
 // Copies retain the original site order. Preserve the representative orbits and weights.
 if(index.value>=src.model.atoms.length){
  index.value%=src.model.atoms.length
  if(sampling.value!=='custom')choose(index.value)
 }
 if(sampling.value==='mean'&&!averages.value.length)choose(index.value)
 clearSelection()
 status.value='入力構造を '+next.atoms.length+' 原子に変更しました。'
}
function restoreCell(){
 ++serial
 const src=original.value
 original.value=null;model.value=src.model;name.value=src.name;preset.value=src.preset;data.value=src.data
 index.value=src.index;sampling.value=src.sampling;extra.value=src.extra
 config.value=src.config;settings.value=src.settings;issue.value='';status.value='元のセルに戻しました。'
 clearSelection()
}
function assign(source,title,example=null){
 original.value=null
 blocked.value=false;observation++;model.value=source;name.value=title;preset.value=example
 data.value=null;config.value={...defaults};choose(0);extra.value='';settings.value={...initial}
 observeError.value='';observed.value=null;issue.value='';status.value=''
}
function resetCorrections(){
 const kmax=Math.min(initial.kmax,config.value.kmax,...data.value.sites.map(s=>s.chi.at(-1)[0]))
 // The energy axis, shift and chosen paths belong to other controls.
 settings.value={...settings.value,...Object.fromEntries(correctionKeys.map(k=>[k,initial[k]])),kmax}
}
function apply(result,example){
 const {job}=result
 assign(job.model,job.name,example)
 config.value={...job.p};data.value=result
 pickResult(result.sites.length>1?'mean':String(result.sites[0].index))
 resetCorrections()
 status.value='読込結果 · FEFF10 · '+result.sites.length+' サイト計算済み'
}
async function loadExample(p){
 if(busy.value)return
 const seq=++serial
 assign(example(p.id),p.name,p)
 choose(p.sites[0]);status.value='読込中…'
 try{
  const r=await fetch('/tools/feff/'+p.id+'.zip')
  if(!r.ok)throw Error('計算例を読み込めません。')
  const result=readZip(new Uint8Array(await r.arrayBuffer()))
  if(seq===serial)apply(result,p)
 }catch(e){if(seq===serial){issue.value=e.message;status.value=''}}
}
function loadFailed(e){
 blocked.value=true;data.value=null;preset.value=null;status.value='';issue.value=e.message
}
async function openFile(e){
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 const seq=++serial
 try{
  if(f.size>40000000)throw Error('ファイルが大きすぎます。')
  if(/\.zip$/i.test(f.name)){
   const result=readZip(new Uint8Array(await f.arrayBuffer()))
   if(seq===serial)apply(result)
  }else{
   const source=readModel(await f.text())
   if(seq===serial)assign(source,f.name)
  }
 }catch(e){if(seq===serial)loadFailed(e)}
}
function download(){
 try{save('feff-input.zip',inputZip(job()));issue.value=''}catch(e){issue.value=e.message}
}
const connection=ref(''),checking=ref(false)
async function checkConnection(){
 checking.value=true
 try{
  const result=await request('check',{},key.value)
  connection.value=result.missing.length?'実行ファイルを確認してください。 '+result.missing.join(', '):'接続成功 · '+result.count+' モジュール確認済み'
 }catch(e){connection.value=e.message+' 最新の起動用ファイルを使ってください。'}
 finally{checking.value=false}
}
async function start(){
 issue.value='';++serial
 try{
  const next=job()
  progress.value=null;busy.value=true;controller=new AbortController()
  status.value='FEFF10 に接続中'
  const bytes=await launch(next,key.value,(step,info)=>{
   status.value=step
   progress.value=info
  },controller.signal)
  const source=original.value
  apply(readZip(bytes))
  original.value=source
 }catch(e){status.value='';issue.value=e.message}
 finally{busy.value=false}
}
onMounted(()=>{
 const query=new URLSearchParams(location.search),from=query.get('from')
 if(!from)return loadExample(presets.find(p=>p.id===query.get('example'))??presets[0])
 try{
  const input=sessionStorage.getItem('bussei:feff:input')
  if(!input)throw Error('転送元で構造を選び直してください。')
  const metadata=JSON.parse(sessionStorage.getItem('bussei:feff:source')||'{}')
  if(metadata.from&&from!==metadata.from)throw Error('転送元が一致しません。構造を再転送してください。')
  assign(readModel(input),(labels[from]||'転送構造')+' からの構造'+(metadata.caption?' · '+metadata.caption:''))
  if(model.value.atoms[metadata.index])choose(metadata.index)
  local.value.open=true
 }catch(e){loadFailed(e)}
})
onBeforeUnmount(()=>{serial++;controller?.abort()})
function selectOnly(type){
 excluded.value=new Set(paths.value.filter(t=>type==='default'?!t.used:type==='single'?t.legs!==2:type==='multi'?t.legs===2:type==='focus'?t.key!==focus.value:false).map(t=>t.key))
}
function toggle(path,on){
 if(on)excluded.value.delete(path.key)
 else excluded.value.add(path.key)
}
function clearObserved(){observation++;observed.value=null;observeError.value=''}
async function observe(e){
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 const seq=++observation,kind=upload.value
 observed.value=null;observeError.value=''
 try{
  if(file.size>2000000)throw Error('2 MB 以下の2列データを指定してください。')
  const rows=measurement(await file.text())
  if(seq===observation)observed.value={kind,rows,name:file.name}
 }catch(e){if(seq===observation)observeError.value=e.message}
}
function conditions(){
 return {name:name.value,params:{...config.value},settings:{...settings.value},sites:spec.value,excluded:[...excluded.value],focus:focus.value,ef:graph.value.ef}
}
function freeze(){
 compare.value={result:graph.value,name:name.value,axis:settings.value.axis,power:settings.value.power,conditions:conditions()}
}
const measuredFT=computed(()=>observed.value?.kind==='k'?measuredTransform(observed.value.rows,settings.value):null)
const plots=computed(()=>{
 const r=graph.value,p=settings.value
 if(!r||r.error)return []
 const line=(label,rows,color='#6c39ce',dash=false)=>({label,rows,color,dash})
 const axis=p.axis==='absolute'?'E (eV)':'E − EF (eV)'
 const mu='μ (FEFF)',ft='|FT| (a.u.)'
 const weight=['χ(k)','kχ(k) (Å⁻¹)','k²χ(k) (Å⁻²)','k³χ(k) (Å⁻³)'][p.power]
 const a=[line('XANES',r.near),line('EXAFS',r.far,'#027d87',true)]
 const b=[line(derivative.value?'一次微分':'全多重散乱',derivative.value?r.derivative:r.near)]
 const c=[line('経路和',r.oscillations)],d=[line('絶対値',r.ft)]
 if(chosen.value)c.push(line('選択経路'+(excluded.value.has(focus.value)?'（合算外）':''),r.selected,'#d36a0c'))
 if(raw.value)c.push(line('chi.dat',r.raw,'#007b85',true))
 if(components.value)for(const [j,t,color] of [[2,'実部','#00838b'],[3,'虚部','#c97019']])d.push(line(t,r.ft.map(row=>[row[0],row[j]]),color))
 const old=compare.value
 if(old){
  const prev=rows=>line('比較 · '+old.name,rows,'#b34c75',true)
  if(old.axis===p.axis){
   a.push(prev(old.result.near),prev(old.result.far))
   b.push(prev(derivative.value?old.result.derivative:old.result.near))
  }
  if(old.power===p.power){c.push(prev(old.result.oscillations));if(old.result.ft.length)d.push(prev(old.result.ft))}
 }
 if(observed.value){
  const {kind,rows}=observed.value
  if(kind==='energy'){
   const data=rows.map(([x,y])=>[x-(p.axis==='relative'?r.ef+p.shift:0),y])
   a.push(line('実験',data,'#36536f'))
   const near=data.filter(([x])=>x>=r.near[0][0]&&x<=r.near.at(-1)[0])
   if(!derivative.value&&near.length>1)b.push(line('実験',near,'#36536f'))
  }else{
   c.push(line('実験',rows.map(([x,y])=>[x,y*x**p.power]),'#36536f'))
   if(measuredFT.value)d.push(line('実験',measuredFT.value,'#36536f'))
  }
 }
 return [
  {id:'xafs',title:'XAFS 全域',lines:a,x:axis,y:mu,band:[r.near[0][0],r.near.at(-1)[0]],note:'重なりでは両計算法の出力を併記。経路展開は k ≥ 3 Å⁻¹。'},
  {id:'xanes',title:'XANES · 吸収端近傍',x:axis,y:derivative.value?'dμ/dE (eV⁻¹)':mu,lines:b,note:'吸収端の形状を比較。絶対エネルギーの校正は別途必要です。'},
  {id:'chi',title:'EXAFS · 振動成分',x:'k (Å⁻¹)',y:weight,lines:c,band:[p.kmin,p.kmax],note:'網掛けは FT 範囲。経路選択と補正は下段の2図に反映します。'},
  {id:'ft',title:'フーリエ変換',x:'R (Å)',y:ft,lines:d,note:'位相補正なし。ピーク位置と実際の結合距離は異なります。'}
 ].filter(plot=>plot.id!=='ft'||!r.ftError)
})
function savePlots(){
 save('xafs-curves.zip',exportPlots(plots.value,{...conditions(),comparison:compare.value?.conditions,measurement:observed.value?.name,ftError:graph.value.ftError}))
}
function reset(){if(!busy.value){compare.value=null;raw.value=false;components.value=false;derivative.value=false;loadExample(presets[0])}}
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <p class="tool-label">Tools</p><h1>{{frontmatter.title}}</h1><p class="tool-desc">{{frontmatter.description}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <ToolGuide @reset="reset"/>
  <div class="workbench">
   <section class="editor">
    <div class="bar"><h2>構造と吸収サイト</h2></div>
    <p class="hint">構造例は計算済みです。経路の選択・補正・FT はブラウザだけで実行できます。</p>
    <p class="guide"><a href="https://notes.bussei.jp/calc/feff10" target="_blank" rel="noopener">Notes｜FEFF10 の導入と XAFS 計算 ↗</a><br>
     端末での起動、接続キーの入力、計算結果の読み方を解説しています。<br>
     <a v-for="[id,os] in [['windows','Windows'],['macos','macOS'],['linux','Linux']]" :key="id" :href="'https://notes.bussei.jp/calc/feff10#'+id" target="_blank" rel="noopener">{{os}}</a></p>
    <fieldset :disabled="busy">
     <div class="switch"><button v-for="p in presets" :key="p.id" :aria-pressed="preset?.id===p.id" @click="loadExample(p)">{{p.name}}</button></div>
     <label class="action file">CIF・POSCAR・XYZ・結果 ZIP を開く<input type="file" @change="openFile"></label>
     <details class="transfer"><summary>他のツールで作った構造を使う</summary>
      <p>下のツールで構造を用意し、各画面の「XAFS」ボタンで送ります。新しいタブに表示された転送元と原子数を確認してください。</p>
      <div class="row"><a v-for="id in ['crystal','xrd','md','dft','trajectory','sqs','tem','rietveld']" :key="id" :href="toolPath(id)" target="_blank" rel="noopener">{{labels[id]}} ↗</a></div>
      <p><a href="https://notes.bussei.jp/calc/feff10#structure" target="_blank" rel="noopener">Notes｜構造の転送とスーパーセルの作り方 ↗</a></p>
      <p>MD は表示中のステップ、DFT は入力または緩和後の構造、XRD は回折計算に使った構造を渡します。</p>
     </details>
     <template v-if="!blocked">
     <p class="info">{{name}} · <strong>{{model.atoms.length}} 原子</strong> · {{model.base?'周期セル':'有限系'}}<br>{{preset?.info}}</p>
     <p v-if="preset&&sites.length" class="hint"><a :href="'/tools/feff?example='+preset.id" target="_blank" rel="noopener">この計算例の初期結果を別タブで開く ↗</a></p>
     <Supercell v-if="model.base" :source="original?.model??model" :model="model" @apply="expandCell" @restore="restoreCell"/>
     <p v-else class="hint">有限系のため周期複製は行いません。スーパーセルには格子情報のある構造を指定してください。</p>
     <div class="fields">
      <label>吸収元素<select :value="element" @change="choose(model.atoms.findIndex(a=>a.s===$event.target.value))"><option v-for="s in species" :key="s">{{s}}</option></select></label>
      <label>吸収端<select v-model="config.edge"><option v-for="s in ['K','L1','L2','L3']" :key="s">{{s}}</option></select></label>
     </div>
     <label>サイト（構造中の通し番号）
      <select :value="sampling" @change="pickResult($event.target.value)">
       <option v-if="averages.length>1&&element===model.atoms[averages[0].index].s" value="mean">サイト平均 · {{averages.map(a=>'#'+(a.index+1)).join(' + ')}}（{{averages.map(a=>a.weight).join(' : ')}}）</option>
       <option v-if="sampling==='custom'" value="custom" disabled>複数サイト</option>
       <option v-for="i in choices" :key="i" :value="String(i)">#{{i+1}} {{element}}{{preset?.id==='magnetite'&&element==='Fe'?(i<8?' A（四面体）':' B（八面体）'):''}} · {{model.atoms[i].p.map(x=>x.toFixed(3)).join(' ')}} {{data?.sites.some(a=>a.index===i)?'✓':''}}</option>
      </select>
     </label>
     <details><summary>複数サイトの平均を計算</summary>
      <p>同一元素の通し番号をカンマで区切ります。最大32点、等重み。候補は原子リストから等間隔に選びます。</p>
      <div class="row"><input type="number" v-model.number="sampleCount" min="1" max="32" aria-label="抽出点数"><button class="action" @click="sample">候補を抽出</button></div>
      <label>通し番号<input v-model="extra" @input="sampling='custom';clearSelection()"></label>
     </details>
     <details><summary>FEFF10 の計算条件</summary>
      <div class="fields">
       <label v-for="[k,title] in fields" :key="k">{{title}}<input type="number" step=".1" v-model.number="config[k]"></label>
       <label>Core hole<select v-model="config.hole"><option>FSR</option><option>RPA</option><option>NONE</option></select></label>
      </div>
      <label>直線偏光 x, y, z（空欄で無偏光）<input v-model.trim="config.polarization" placeholder="例  0 0 1"></label>
      <label><input type="checkbox" v-model="config.quad"> XANES に四重極遷移を含める</label>
      <button class="action" @click="config={...(data?.job.p||defaults)}">元の計算条件に戻す</button>
     </details>
     </template>
    </fieldset>
    <details v-show="!blocked" ref="local" :open="!sites.length&&!preset">
     <summary>この PC の FEFF10 で新規計算</summary>
     <p>Python 3.9 以降と FEFF10 が必要です。構造は端末内で処理します。新規計算は各サイトについて EXAFS、XANES の順に実行します。</p>
     <p>{{durations[preset?.id]?'収録例の実測時間（最大6ジョブ並列時）':'計算時間の目安'}}<br>{{durations[preset?.id]||"1点 · EXAFS 約1～13分、XANES 約4～35分"}}。構造、半径、PC の負荷により変わります。複数サイトは順番に実行します。</p>
     <a href="https://notes.bussei.jp/calc/feff10#connect" target="_blank" rel="noopener">起動・接続の手順 ↗</a> · <a download="feff-local.py" href="/tools/feff/feff-local.py">起動用 Python ファイル ↓</a>
     <p>上の「起動・接続の手順」（Notes）に従い、PowerShell またはターミナルで起動します。端末を開いたまま、<code>Local key:</code> の右側の文字列だけを下の欄に貼り付けてください。終了は端末で Ctrl+C。</p>
     <label>接続キー<input type="password" autocomplete="off" :disabled="busy||checking" v-model.trim="key" @input="connection=''"></label>
     <button class="action" :disabled="busy||checking||!key" @click="checkConnection">{{checking?'確認中…':'接続テスト'}}</button>
     <button v-if="!busy" class="action run" :disabled="!key||checking||!!customError" @click="start">FEFF10 計算開始 · {{spec.indices.length}} 点</button>
     <button v-else class="action" @click="controller?.abort()">中止</button>
     <p v-if="connection" role="status">{{connection}}</p>
     <p>接続できない場合は <a href="https://notes.bussei.jp/calc/feff10#offline" target="_blank" rel="noopener">ZIP 方式 ↗</a> を利用できます。</p>
    </details>
    <div v-if="!blocked" class="row buttons"><button class="action" :disabled="busy||!!customError" @click="download">入力 ZIP ↓</button>
     <button v-if="data&&same&&!busy" class="action" @click="save('feff-result.zip',data.bytes)">計算済み全サイト ZIP ↓</button></div>
    <p v-if="issue" class="problem" role="alert">{{issue}}</p>
    <p v-if="status" role="status" class="info">{{status}}</p>
   </section>
   <section class="answers" :class="{running:busy}">
    <div class="bar"><h2>局所構造</h2><b v-if="!blocked&&!customError">{{element}} {{config.edge}} 端 · #{{center+1}}</b></div>
    <p v-if="scene.error" class="problem" role="alert">{{scene.error}}</p>
    <template v-else>
     <Scene :atoms="scene" :path="busy?null:chosen" :params="config"/>
     <div class="metrics"><div>半径 {{config.cluster}} Å<strong>{{scene.length}} 原子</strong></div><div>最近接殻<strong>{{firstShell}}</strong></div>
      <div>散乱経路<strong>{{busy?'計算中':awaitingExample?(status||'—'):sites.length?paths.length+' 本':'未計算'}}</strong></div></div>
     <div v-if="chosen&&!busy" class="pathline">{{chosen.vertices.map(t=>t.s).join(' → ')}} → {{element}} · R<sub>eff</sub> = {{chosen.r.toFixed(4)}} Å <button class="action" @click="focus=''">解除</button></div>
     <p v-if="!sites.length&&!busy&&!awaitingExample" class="info">この条件のスペクトルは未計算です。入力 ZIP を保存するか、この PC の FEFF10 で計算してください。</p>
     <details v-if="sites.length&&!busy"><summary>計算ログと収束状況</summary>
      <p v-for="s in sites" :key="s.index">#{{s.index+1}} · {{s.log}}</p>
      <p>IEEE フラグは実行中の浮動小数点演算の警告です。出力値の有限性と SCF 収束を確認しています。半径・ポテンシャルに対する収束は別途確認してください。</p>
     </details>
     <details><summary>周辺の原子と距離</summary><div class="scroll"><table><thead><tr><th>原子</th><th v-for="s in ['x','y','z','距離']" :key="s">{{s}} (Å)</th></tr></thead><tbody>
     <tr v-for="(t,j) in scene" :key="j"><td>{{t.s}} #{{t.i+1}}</td><td v-for="(v,h) in [...t.v,t.r]" :key="h">{{v.toFixed(4)}}</td></tr></tbody></table></div></details>
    </template>
    <Progress v-if="busy" :step="status" :info="progress" :current="activeStage" :element="element" :edge="config.edge"/>
   </section>
  </div>
  <template v-if="sites.length&&!busy">
   <section class="panel">
    <div class="bar"><h2>吸収スペクトル</h2><div class="row">
     <a href="https://notes.bussei.jp/calc/feff10#theory" class="action" target="_blank" rel="noopener">図の読み方と原理 ↗</a>
     <button class="action" :disabled="!plots.length" @click="freeze">比較用に保持</button>
     <button v-if="compare" class="action" @click="compare=null">比較を解除</button>
     <button class="action" :disabled="!plots.length" @click="savePlots">CSV・条件 ZIP ↓</button>
    </div></div>
    <div class="row checks">
     <select v-model="settings.axis" aria-label="エネルギー軸"><option value="relative">E − EF</option><option value="absolute">絶対エネルギー E</option></select>
     <label>計算軸シフト (eV) <input type="number" v-model.number="settings.shift" step=".1"></label>
     <label><input type="checkbox" v-model="derivative"> 一次微分</label>
     <label><input type="checkbox" v-model="raw"> FEFF 元データ</label>
     <label><input type="checkbox" v-model="components"> FT 実部・虚部</label>
    </div>
    <p v-if="compare" class="hint">比較中 · {{compare.name}} · FT {{compare.conditions.settings.kmin}}～{{compare.conditions.settings.kmax}} Å⁻¹ · {{compare.conditions.settings.window}}（エネルギー軸または k 重みが異なる図では非表示）</p>
    <details><summary>実験データを重ねる</summary>
     <div class="row"><select v-model="upload" @change="clearObserved" aria-label="実験データの列"><option value="energy">E (eV), 規格化 μ</option><option value="k">k (Å⁻¹), χ(k)</option></select>
      <label class="file action">2列の CSV / テキスト<input type="file" @change="observe"></label><button v-if="observed" class="action" @click="clearObserved">実験値を解除</button></div>
     <p>昇順、背景除去済みの値を指定してください。相対軸では計算値の原点を固定し、実験値を逆方向にシフトします。</p><p class="problem">{{observeError}}</p>
     <p v-if="observed?.kind==='k'" class="hint">{{measuredFT?'χ(k) は、計算値と同じ k 重み・窓関数でフーリエ変換し、FT の図にも重ねています。':'実験データが FT の k 範囲を満たさないため、FT の図には重ねていません。k 下限と上限を実験の範囲内にしてください。'}}</p>
    </details>
    <p v-if="graph.error||graph.ftError" class="problem" role="alert">{{graph.error||graph.ftError}}</p>
    <div class="plots"><Plot v-for="plot in plots" :key="plot.id" :plot="plot"/></div>
    <div class="bar"><h2>EXAFS の経路合成と FT</h2><button class="action" @click="resetCorrections">補正と FT 条件を戻す</button></div>
    <div class="adjust">
     <label v-for="[k,title,min,max,step] in adjust" :key="k">{{title}}
      <input type="number" v-model.number="settings[k]" :min="min" :max="max" :step="step">
      <input type="range" :aria-label="title" v-model.number="settings[k]" :min="min" :max="max" :step="step">
     </label>
     <label>k 重み<select v-model.number="settings.power"><option v-for="n in [0,1,2,3]" :key="n">{{n}}</option></select></label>
     <label>k 下限 (Å⁻¹)<input type="number" step=".1" v-model.number="settings.kmin"></label>
     <label>k 上限 (Å⁻¹)<input type="number" step=".1" v-model.number="settings.kmax"></label>
     <label>窓関数<select v-model="settings.window"><option value="hann">Hann</option><option value="box">矩形</option></select></label>
    </div>
   </section>
   <section class="panel">
    <div class="bar"><h2>散乱経路 · {{paths.length-excluded.size}} / {{paths.length}} 本</h2>
     <div class="row"><button v-for="[id,t] in [['default','FEFF 準拠'],['all','全経路'],['single','単一散乱'],['multi','多重散乱'],['focus','選択した1本']]" :key="id" :disabled="id==='focus'&&!chosen" class="action" @click="selectOnly(id)">{{t}}</button></div>
    </div>
    <p class="hint">経路名を押すと局所構造と EXAFS にその経路を表示します。左のチェックで合算する経路を変更できます。選択経路にはサイト平均の重みを掛け、合算外でも表示します。* は FEFF の振幅フィルターで除外された経路です。</p>
    <div class="scroll"><table>
     <thead><tr><th>合算</th><th>サイト</th><th>経路</th><th>脚数</th><th>縮重度</th><th>R<sub>eff</sub> (Å)</th></tr></thead>
     <tbody><tr v-for="t in paths" :key="t.key" :class="{active:focus===t.key}">
      <td><input type="checkbox" :aria-label="t.key" :checked="!excluded.has(t.key)" @change="toggle(t,$event.target.checked)"></td>
      <td>#{{t.index+1}}</td><td><button :aria-pressed="focus===t.key" @click="focus=focus===t.key?'':t.key">{{t.key.slice(-8,-4)}}{{t.used?'':' *'}} · {{t.vertices.map(a=>a.s).join(' → ')}} → {{element}}</button></td>
      <td>{{t.legs}}</td><td>{{t.deg}}</td><td>{{t.r.toFixed(4)}}</td>
     </tr></tbody>
    </table></div>
    <button v-if="chosen" class="action" @click="$el.querySelector('.answers').scrollIntoView({block:'center'})">選択経路を局所構造で見る ↑</button>
   </section>
  </template>
  <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details>
  <ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.answers.running{display:flex;flex-direction:column}.running .progress{margin-top:auto}.running details{margin-bottom:16px}
@media(max-width:850px){.running .progress{order:-1;margin:0 0 16px}}
.editor .switch{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-radius:15px;gap:3px}.editor .switch button{font-size:13px;border-radius:11px;white-space:normal}.transfer a{font-size:13px}
.editor>.hint{margin-bottom:6px}.guide{font-size:14px;margin:6px 0 16px;line-height:1.8}.guide a{display:inline-block;margin-right:14px}.guide a:not(:first-child){font-size:13px}fieldset{min-width:0;margin:0;padding:0;border:0}
.panel{background:var(--vp-c-bg);border:1px solid var(--line);border-radius:14px;padding:22px;margin-top:20px}
.editor,.answers{padding:22px}.row,.metrics{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.metrics{justify-content:space-evenly;background:var(--vp-c-bg);padding:14px 6px;border-radius:12px;text-align:center;font-size:12px;color:var(--muted);margin:16px 0}
.metrics strong{display:block;font-size:16px;color:var(--vp-c-text-1)}
.info,details p,.pathline{font-size:14px;line-height:1.7;margin:10px 0;overflow-wrap:anywhere}
.fields,.plots,.adjust{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
.plots{margin:16px 0 24px}.adjust{grid-template-columns:repeat(4,minmax(0,1fr))}
.row select{width:auto}.row input[type=number]{width:88px;display:inline-block}
input[type=checkbox]{width:auto;min-height:0;display:inline;vertical-align:middle}
input[type=range]{height:20px;min-height:0;padding:0;border:0;cursor:pointer}
input,select{margin-top:4px}
.file{position:relative;display:inline-block;overflow:hidden;vertical-align:middle;cursor:pointer;margin:0}
.file input{position:absolute;inset:0;opacity:0;cursor:pointer}.file:focus-within{outline:2px solid var(--accent)}
.run{background:var(--vp-c-brand-3);color:white}
details:not(.notes){padding:9px 0;border-top:1px solid var(--line);font-size:14px}
summary{cursor:pointer;font-weight:600}
.buttons,.pathline{margin-top:12px}.checks{gap:12px;margin-bottom:12px}.checks label{margin:0}
a,td button{color:var(--accent);font-weight:600}a{text-decoration:underline}
.scroll{overflow:auto;max-height:310px;margin:12px 0}
table{font-size:13px;font-variant-numeric:tabular-nums;width:100%;white-space:nowrap}
th,td{padding:6px 10px;text-align:left;border-bottom:1px solid var(--line)}
th{position:sticky;top:0;background:var(--vp-c-bg-soft);z-index:1}
.active{background:var(--vp-c-brand-soft)}
@media(max-width:850px){.plots{grid-template-columns:1fr}.adjust{grid-template-columns:repeat(2,minmax(0,1fr))}.panel,.editor,.answers{padding:14px}.workbench{grid-template-columns:1fr}.answers{border-left:none}}
</style>
