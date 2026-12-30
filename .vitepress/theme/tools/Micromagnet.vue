<script setup>
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {toRaw,ref,computed,shallowRef,watch,onBeforeUnmount,onMounted,defineAsyncComponent,nextTick} from 'vue'
import {frameIndex} from './plot-position.mjs'
import LabPanel from './LabPanel.vue'
import MagnetTimeline from './MagnetTimeline.vue'
import MagnetSweep from './MagnetSweep.vue'
import MagnetAccuracy from './MagnetAccuracy.vue'
import MagnetLoop from './MagnetLoop.vue'
import {standard,disk,preset,extraMaterial,materials,integrationPlan,flipStep,isCycle,waveform,frequencies,maxLengthNm,maxDivisions} from './magnetics.mjs'
import {seriesFor,sweepRows} from './magnet-sweep.mjs'
import {evaluate} from './analysis.mjs'
import workerUrl from './magnet.worker.mjs?worker&url'
import MagnetSave from './MagnetSave.vue'
import {exportData,download,csvBlob,canvasPng,chartPng,archive} from './magnet-export.mjs'
const defaults=preset('single')
const MagnetChat=defineAsyncComponent(()=>import('./ask/MagnetChat.vue'))
const chatEnabled=ref(false),chatOpen=ref(false),chatButton=ref()
const previousRun=shallowRef(null),revision=ref(0)
onMounted(()=>{chatEnabled.value=!document.documentElement.lang.startsWith('en')})
function closeChat(){
 chatOpen.value=false
 nextTick(()=>chatButton.value?.focus())
}
const p=ref({...defaults}),frames=shallowRef([]),idx=ref(0),busy=ref(false),error=ref(''),canvas=ref()
const fast=computed(()=>p.value.demag&&p.value.demagInterval>1)
const loopBusy=ref(false)
const report=computed(()=>frames.value.at(-1)?.report)
const referenceTime=ref(null),notes=ref(),accuracy=ref()
async function showAccuracy(){
 notes.value.open=true
 await nextTick()
 accuracy.value.scrollIntoView({block:'start'})
}
const component=ref(0),playing=ref(false),arrows=ref(true)
const axes=['x','y','z'],names=['mₓ','mᵧ','m𝓏'],colors=['#008778','#d3612e','#9474d9']
const fmt=v=>Number(v.toPrecision(5))
const baseTerms=[['exchange','交換相互作用'],['demag','反磁場'],['crystal','磁気異方性'],['zeeman','外部磁場（ゼーマン）']]
const options=[['elastic','磁気弾性'],['dmi','界面DMI'],['surface','界面垂直異方性']]
const strains=[['exx','εxx'],['eyy','εyy'],['ezz','εzz'],['exy','εxy'],['eyz','εyz'],['ezx','εzx']]
const structures={
 single:['均質な単層膜',''],
 grains:['多結晶（ボロノイ分割）','結晶粒ごとに結晶方位を与え、粒界を隔てた交換相互作用を扱う構造です。'],
 nano:['二相組織（アモルファス母相＋ナノ結晶）','アモルファス母相に多数のナノ結晶を分散させ、粒径、結晶化率、各相の物性を分ける構造です。'],
 layers:['積層膜','各層の膜厚・材料定数を個別に指定し、層間の磁気結合を扱う構造です。']
}
const mode=computed(()=>p.value.mode||'single')
const layer=ref(0),map=ref('m'),borders=ref(true)
const media=computed(()=>[p.value,...(p.value.others||[])])
const labels=computed(()=>media.value.map((q,i)=>mode.value==='layers'?'L'+(i+1):mode.value==='nano'?(i?'ナノ結晶':'母相'):'全体'))
const regionSeries=computed(()=>labels.value.map((label,i)=>({label,key:'r'+i,color:['#2475cf','#c55321','#008778','#9561bf'][i]})))
const regionRows=computed(()=>frames.value.map(r=>({time:r.time,group:Object.fromEntries(r.groups.map((v,i)=>['r'+i,v[component.value]]))})))
// Keep temporarily excluded layers out of the calculation and shared URL.
const inactiveLayers=new Map()
const layerCount=computed({get:()=>media.value.length,set:n=>{
 const active=toRaw(p.value).others
 for(let i=n-1;i<active.length;i++)inactiveLayers.set(i,active[i])
 const others=active.slice(0,n-1)
 while(others.length<n-1)others.push(inactiveLayers.get(others.length)??{...extraMaterial(),t:3,gap:1,J:.5,invert:false})
 layer.value=0;p.value.others=others
}})
const configs=new Map()
async function offlineAssets(){
 await import('./dft/archive.mjs')
 return [workerUrl]
}
function changeMaterial(q,key){
 Object.assign(q,{material:key},materials[key])
}
const automatic=computed(()=>p.value.manualDt==null)
function parameters(){
 const {manualDt,...params}=toRaw(p.value)
 params.dt=grid.value.stepCap??manualDt??params.dt
 return params
}
function share(data){
 if(!data){
  if(grid.value.error)throw Error()
  const params=structuredClone(parameters())
  if(automatic.value)params.autoStepCap=p.value.dt
  return params
 }
 // Accept only finite numbers, booleans and known options, never arbitrary
 // strings from the URL in a CSV or a material selector.
 const base={...preset(data.mode??'single'),autoStepCap:0,demagInterval:1,checkDemag:false}
 const enums={mode:Object.keys(structures),material:Object.keys(materials),shape:['ellipse','ring','box'],
  start:['random','uniform','wall','vortex','angles'],axis:axes,anisotropy:['uniaxial','cubic'],
  boundary:['fixed','film','free'],waveform:Object.keys(waveNames),texture:['plane','aligned','isotropic']}
 function read(q,model){
  const result={...model}
  for(const [key,v] of Object.entries(q)){
   if(key==='others')continue
   if(v===''&&typeof model[key]==='number'){result[key]=v;continue}
   if(Object.hasOwn(enums,key)){
    if(!Object.hasOwn(model,key)&&key!=='waveform'&&key!=='mode')throw Error()
    if(!enums[key].includes(v))throw Error()
   }else if(typeof model[key]==='boolean'?typeof v!=='boolean':!Number.isFinite(v)||!(Object.hasOwn(model,key)||['theta','phi'].includes(key)))throw Error()
   result[key]=v
  }
  return result
 }
 const {autoStepCap,...next}=read(data,base)
 // Links saved before automatic stepping keep the original explicit dt.
 if(autoStepCap===0){next.manualDt=next.dt;next.dt=base.dt}
 else next.dt=autoStepCap
 if(base.others){
  if(!Array.isArray(data.others)||data.others.length>3)throw Error()
  next.others=data.others.map(q=>read(q,base.others[0]))
 }
 integrationPlan(next)
 example(next)
}
const view=ref('magnetization'),axis=ref('time')
const fieldViews=['loop','field','slope']
const waveNames={sine:'正弦波',triangle:'三角波',sinc:'Sinc 波',constant:'一定磁場',reverse:'磁場反転'}
const canSweep=computed(()=>swept.value&&!busy.value&&frames.value.length>1)
function seek(i){
 if(busy.value||!current.value)return
 pause()
 map.value='m'
 idx.value=i
}
function selectMode(key){
 if(key===mode.value)return
 configs.set(mode.value,toRaw(p.value))
 example(configs.get(key)||preset(key),true)
}
const drive=computed({
 get:()=>waveform(p.value),
 set:value=>{p.value={...toRaw(p.value),waveform:value,sine:value==='sine',reverse:value==='reverse'}}
})
const swept=computed(()=>isCycle(p.value))
const series=computed(()=>seriesFor(p.value))
const sweep=computed(()=>sweepRows(frames.value,series.value))
const grid=computed(()=>evaluate(()=>{
 const g=integrationPlan(p.value)
 const rows=[['計算セル',g.nx+' × '+g.ny+' × '+g.nz,''],['セル寸法',fmt(g.dx)+' × '+fmt(g.dy)+' × '+(g.nz===1?p.value.t:media.value.map(q=>q.t).join(' / ')),'nm']]
 if(g.ell)rows.push(['交換長',g.props.map(q=>fmt(q.ell)).join(' / '),'nm'])
 if(g.nz>1)rows.push(['総厚（スペーサー含む）',g.depth,'nm'])
 if(g.stats){
  rows.push(['実粒数',g.stats.count,''],['平均円相当径',g.stats.diameter,'nm'],['最小径 ～ 最大径',fmt(g.stats.smallest)+' ～ '+fmt(g.stats.largest),'nm'])
 }
 return {...g,rows}
}))
const wall=computed(()=>{
 const j=idx.value,rows=frames.value
 if(!rows[j]||grid.value.error)return null
 const pos=i=>wallCenter(grid.value,rows[i].m,component.value,layer.value)
 const x=pos(j),old=j?pos(j-1):null
 return x==null?null:{x,v:old==null?null:(x-old)*1000/(rows[j].time-rows[j-1].time)}
})
const current=computed(()=>frames.value[idx.value])
const complete=computed(()=>frames.value.at(-1)?.step===grid.value.steps)
const range=computed(()=>Math.max(1,...frames.value.map(r=>Math.abs(r.mechanical?.strain[component.value]||0)*1e6)))
const flip=computed(()=>flipStep(p.value))
function setAutomatic(enabled){
 p.value.manualDt=enabled?null:(grid.value.stepCap??p.value.dt)
}
function example(preset,switching=false){
 if(!switching&&preset.mode==='layers')inactiveLayers.clear()
 p.value={...preset}
 layer.value=0;map.value='m';borders.value=true;chatOpen.value=false
 component.value=0;arrows.value=true
}
let worker,timer
function pause(){clearInterval(timer);playing.value=false}
function play(){
 if(playing.value){pause();return}
 map.value='m'
 if(idx.value>=frames.value.length-1)idx.value=0
 playing.value=true
 timer=setInterval(()=>{
  if(idx.value<frames.value.length-1)idx.value++
  if(idx.value===frames.value.length-1)pause()
 },75)
}
function stop(){meter.end();worker?.terminate();worker=null;busy.value=false;referenceTime.value=null}
function clear(){view.value='magnetization';pause();stop();idx.value=0;frames.value=[];error.value='';previousRun.value=null;revision.value++}
watch(p,clear,{deep:true,flush:'sync'})
// 条件全体を一度だけ置換する。入力後に手動変更または計算開始があれば復元候補を破棄する。
function commitChat(next,expected){
 if(busy.value || expected!==revision.value)return false
 if(!next){
  const saved=previousRun.value
  if(!saved)return false
  p.value=saved.params
  frames.value=saved.frames;idx.value=saved.idx;component.value=saved.component;arrows.value=saved.arrows
  return true
 }
 const saved={params:{...toRaw(p.value)},frames:frames.value,idx:idx.value,component:component.value,arrows:arrows.value}
 example({...next})
 previousRun.value=saved
 return true
}
onBeforeUnmount(()=>{clear();exportController?.abort()})
function run(){
 clear()
 if(grid.value.error||grid.value.dt>grid.value.limit)return
 const w=new Worker(workerUrl,{type:'module'})
 worker=w;busy.value=true
 if(fast.value&&p.value.checkDemag)referenceTime.value=0
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){meter.end('error');error.value=data.error;stop();return}
  if(data.referenceTime!=null){referenceTime.value=data.referenceTime;return}
  referenceTime.value=null
  frames.value=[...frames.value,data];idx.value=frames.value.length-1
  if(data.step===grid.value.steps){meter.end('complete');stop()}
 }
 w.onerror=()=>{if(worker===w){meter.end('error');error.value='計算を開始できません。再読み込みしてください。';stop()}}
 try{meter.start();w.postMessage(parameters())}
 catch(e){meter.end('error');stop();error.value=e.message}
}
function draw(){paint(canvas.value,map.value)}
function paint(c,display){
 const g=grid.value
 if(!c||g.error)return
 const m=current.value?.m||g.initial,ctx=c.getContext('2d')
 const cells=g.cells.slice(layer.value*g.planeSize,(layer.value+1)*g.planeSize)
 const offset=3*g.planeSize*layer.value
 const stride=Math.ceil(p.value.n/64)
 const k=960/Math.max(p.value.lx,p.value.ly),len=.38*k*Math.min(g.dx,g.dy)*stride
 c.width=Math.round(k*p.value.lx);c.height=Math.round(k*p.value.ly)
 cells.forEach(({x,y,grain,group},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,w=m[offset+3*a+component.value]
  ctx.fillStyle=display==='structure'?(mode.value==='nano'?(group?'#dd8134':'#adcce3'):'hsl('+(grain*137.508%360)+' 52% 69%)'):'hsl('+(w>0?12:215)+' 80% '+(95-55*Math.abs(w))+'%)'
  ctx.fillRect(u-k*g.dx/2,v-k*g.dy/2,k*g.dx+.3,k*g.dy+.3)
 })
 if(g.stats&&borders.value){
  ctx.save()
  ctx.beginPath()
  ctx.lineCap='square'
  for(const {x,y,i,j,grain} of cells){
   const u=c.width/2+(x+g.dx/2)*k,v=c.height/2-(y+g.dy/2)*k
   const right=i<g.nx-1&&cells[g.index.get(i+1+j*g.nx)],top=cells[g.index.get(i+(j+1)*g.nx)]
   if(right&&right.grain!==grain){ctx.moveTo(u,v);ctx.lineTo(u,v+k*g.dy)}
   if(top&&top.grain!==grain){ctx.moveTo(u,v);ctx.lineTo(u-k*g.dx,v)}
  }
  const boundaryWidth=6.4
  // Keep a 1.2 px light edge on each side of the grain boundary.
  if(display==='m'){
   ctx.strokeStyle='rgba(255,255,255,.94)'
   ctx.lineWidth=boundaryWidth+2.4
   ctx.stroke()
  }
  ctx.strokeStyle='#000'
  ctx.lineWidth=boundaryWidth
  ctx.stroke()
  ctx.restore()
 }
 if(!arrows.value||display==='structure')return
 cells.forEach(({x,y,i,j},a)=>{
  if(i%stride||j%stride)return
  const u=c.width/2+x*k,v=c.height/2-y*k,dx=m[offset+3*a]*len,dy=-m[offset+3*a+1]*len
  ctx.strokeStyle=Math.abs(m[offset+3*a+component.value])>.65?'white':'#132740';ctx.lineWidth=Math.max(1.8,.13*len)
  ctx.beginPath();ctx.moveTo(u-dx,v-dy);ctx.lineTo(u+dx,v+dy)
  for(const s of [-1,1]){ctx.moveTo(u+dx,v+dy);ctx.lineTo(u+.35*dx+s*.47*dy,v+.35*dy-s*.47*dx)}
  ctx.stroke()
 })
}
watch([grid,current,canvas,component,arrows,layer,map,borders],draw,{flush:'post'})
onMounted(draw)
const regionPlot=ref(),timePlot=ref(),energyPlot=ref(),mxPlot=ref(),fieldPlot=ref(),slopePlot=ref(),strainPlot=ref()
const saving=ref(''),saveError=ref('')
let exportController
function cancelExport(){exportController?.abort()}
async function save(id,format){
 if(!current.value||saving.value)return
 pause()
 saveError.value=''
 saving.value=format.toUpperCase()
 exportController=new AbortController()
 const plots={
  'regions':regionPlot.value,'magnetization-time':timePlot.value,'energy-time':energyPlot.value,
  'mx-field':mxPlot.value,'energy-field':fieldPlot.value,'energy-derivative':slopePlot.value,
  mechanics:{svg:strainPlot.value,title:'実ひずみの時間変化 (ppm)',legend:[{label:strains[component.value][1],color:colors[component.value]}]}
 }
 const filename=map.value==='structure'&&id==='magnetization'&&format==='png'?'structure':id==='magnetization'&&format==='png'?id+'-m'+axes[component.value]+'-'+current.value.step:id
 try{
  const data=exportData(structuredClone(parameters()),frames.value,idx.value,grid.value.cells)
  data.settings.automatic_step=automatic.value
  data.settings.display_component=axes[component.value]
  data.settings.in_plane_arrows=arrows.value
  data.settings.display_layer=layer.value+1
  data.settings.display_map=map.value
  data.settings.draw_boundaries=borders.value
  if(grid.value.stats)data.settings.structure=grid.value.stats
  if(format==='csv')download(filename+'.csv',csvBlob(data.table(id)))
  else if(format==='png'){
   const image=id==='magnetization'?canvasPng(canvas.value):chartPng(plots[id],data.stamp)
   download(filename+'.png',await image)
  }else{
   // Capture all graphs before awaiting ZIP compression or another worker update.
   const entries=[]
   for(const display of grid.value.stats?['m','structure']:['m']){
    const image=document.createElement('canvas')
    paint(image,display)
    entries.push([display==='m'?'magnetization':'structure',canvasPng(image)])
   }
   for(const key of data.charts)if(plots[key]?.svg)entries.push([key,chartPng(plots[key],data.stamp)])
   const images=Object.fromEntries(await Promise.all(entries.map(async([key,blob])=>[key,await blob])))
   const zip=await archive(data,images,exportController.signal,name=>{saving.value=name})
   download(data.settings.complete?'micromagnetics.zip':'micromagnetics-partial.zip',zip)
  }
 }catch(e){
  if(e.name!=='AbortError')saveError.value='保存できませんでした。'+e.message
 }finally{saving.value='';exportController=null}
}
import {wallCenter} from './magnetics.mjs'
</script>
<template>
 <LabPanel label="薄膜の計算条件" :result="grid" data-share="llg-2" @tool-settings="$event.detail.request=share" @tool-offline="$event.detail.prepare=offlineAssets" @reset="configs.clear();inactiveLayers.clear();example(defaults)">
  <template #modes>
   <section class="modes">
    <h2>構造モード</h2>
    <div class="mode-row" role="group" aria-label="構造モード">
     <button v-for="([label],key) in structures" :key="key" :aria-pressed="mode===key" :disabled="busy" @click="selectMode(key)">
      {{label}}
     </button>
    </div>
    <p class="hint">計算条件を変更すると前の結果が消えます。必要な結果は先に保存してください。</p>
    <a class="surrogate-note" href="https://notes.bussei.jp/calc/llg-surrogate" target="_blank" rel="noopener">Notes｜反磁場の高速化とヒステリシス曲線の予測</a>
   </section>
   <MagnetLoop :p="p" :busy="busy" :invalid="!!grid.error" :worker-url="workerUrl" @running="loopBusy=$event"/>
  </template>
  <template #input>
   <div v-if="p.demag" class="demag-mode">
    <label>反磁場の計算
     <select name="demagInterval" :value="p.demagInterval??1" @change="p.demagInterval=Number($event.target.value)">
      <option value="1">通常計算（毎回評価）</option>
      <option value="2">サロゲート（最大 2 ステップ間隔）</option>
      <option value="4">サロゲート（最大 4 ステップ間隔）</option>
      <option value="8">サロゲート（最大 8 ステップ間隔）</option>
     </select>
    </label>
    <template v-if="fast">
     <label class="arrow"><input type="checkbox" name="checkDemag" v-model="p.checkDemag">通常計算も実行して誤差を確認</label>
     <p class="hint">磁化が急変すると通常計算に戻ります。磁化反転を調べる場合は誤差を確認してください。</p>
    </template>
   </div>
   <div v-if="mode!=='single'" class="intro">
    <p>{{structures[mode][1]}}</p>
    <button class="sample" @click="example(preset(mode))">この構造の計算例に戻す</button>
   </div>
   <details v-else class="fold examples"><summary>計算例を選ぶ（磁化反転・磁歪・渦）</summary>
   <div class="samples">
    <button class="action" @click="example(defaults)">Fe 自由膜・x 方向正弦波（1 GHz）</button>
    <button class="action" @click="example({...standard,...materials.Fe,material:'Fe',elastic:true,boundary:'free',start:'uniform',hy:800,dt:.02,steps:4000,n:24})">Fe 自由膜の磁化回転と磁歪</button>
    <button class="action" @click="example({...disk,boundary:'free'})">円盤の磁化反転（x 方向）</button>
    <button class="action" @click="example(standard)">楕円のランダム磁化と y 方向 2 T</button>
    <button class="action" @click="example({...standard,start:'vortex'})">楕円の渦と y 方向 2 T</button>
    <button class="action" @click="example({...standard,ly:96,start:'vortex',hy:0,hx:25,n:24,dt:.04,steps:3000})">円盤の渦と横磁場の例を使う</button>
   </div>
   </details>
   <div class="fields">
    <label>平面形状<select v-model="p.shape"><option value="box">長方形</option><option value="ellipse">楕円・円</option><option value="ring">リング</option></select></label>
    <label>初期磁化<select v-model="p.start" @change="p.theta??=90;p.phi??=0"><option value="random">ランダム</option><option value="uniform">一様（+x）</option><option value="vortex">渦</option><option value="wall">180° 磁壁</option><option value="angles">一様（角度指定）</option></select></label>
    <label>幅 x (nm)<input name="lx" type="number" v-model.number="p.lx" min="5" :max="maxLengthNm" step="any"></label>
    <label>高さ y (nm)<input name="ly" type="number" v-model.number="p.ly" min="5" :max="maxLengthNm" step="any"></label>
    <label v-if="mode!=='layers'">膜厚 (nm)<input type="number" v-model.number="p.t" step="any"></label>
   </div>
   <div class="fields" v-if="p.start==='angles'">
    <label>+z からの極角 θ (°)<input type="number" v-model.number="p.theta" step="any"></label>
    <label>+x からの方位角 φ (°)<input type="number" v-model.number="p.phi" step="any"></label>
   </div>
   <details class="fold"><summary>格子と初期配置<small>長辺 {{p.n}} 分割</small></summary>
   <div class="fields">
    <label><span>長辺分割数</span> (8–{{maxDivisions(p)}})<input name="divisions" type="number" v-model.number="p.n" min="8" :max="maxDivisions(p)"></label>
    <div v-if="p.start==='random'" class="wide seed">
     <label>シード値（3次元のランダム配向）<input type="number" min="0" max="4294967295" v-model.number="p.seed"></label>
     <button class="sample" @click="p.seed=(p.seed+1)>>>0">別の初期配置</button>
    </div>
   </div>
   <p class="hint">円は幅と高さを同じにします。リングの内径は外径の半分です。</p>
   <div class="switch grid-sizes">
    <button v-for="n in [24,32,64,128,256].filter(k=>k<=maxDivisions(p))" :key="n" :aria-pressed="p.n===n" @click="p.n=n">長辺 {{n}}</button>
   </div>
   <p class="hint">面内寸法は各辺 5 ～ 10,000 nm です。縦横比に応じて短辺を分割します。</p>
   </details>
   <fieldset v-if="mode==='grains'||mode==='nano'">
    <legend>{{mode==='nano'?'ナノ結晶の分散':'結晶粒の分布'}}</legend>
    <div class="fields">
     <template v-if="mode==='nano'">
      <label>粒径 (nm)<input v-model.number="p.diameter" type="number" step="any"></label>
      <label>目標結晶化率 (%)<input v-model.number="p.fraction" type="number" step="any"></label>
     </template>
     <label v-else>ボロノイ母点数<input v-model.number="p.grainCount" type="number" min="2" max="512"></label>
     <label v-if="p.crystal||p.elastic">結晶方位<select v-model="p.texture"><option value="isotropic">3次元ランダム</option><option value="plane">[001] 配向・面内ランダム</option><option value="aligned">全粒で軸を固定</option></select></label>
     <label>組織シード<input v-model.number="p.structureSeed" type="number" min="0" max="4294967295"></label>
     <button class="sample" @click="p.structureSeed=(p.structureSeed+1)>>>0">組織を再生成</button>
    </div>
    <p class="hint" v-if="mode==='nano'">円柱状の結晶を重なりなく配置します。母相には有効物性を指定します。初期値は比較用の仮定です。</p>
   </fieldset>
   <fieldset v-if="mode==='layers'">
    <legend>積層構造（下から +z 方向）</legend>
    <label>磁性層数<select v-model="layerCount"><option v-for="n in [2,3,4]" :value="n" :key="n">{{n}}</option></select></label>
    <div v-for="(q,i) in media" :key="i" class="fields sheet">
     <label>L{{i+1}}　膜厚 (nm)<input type="number" v-model.number="q.t" step="any"></label>
     <label v-if="i">直下の非磁性層 (nm)<input type="number" v-model.number="q.gap" step="any"></label>
     <label v-if="i" class="wide arrow"><input type="checkbox" v-model="q.invert">L1 と逆向きに初期化</label>
    </div>
    <p class="hint">層数を減らすと上層を計算から外します。層数を戻すと、同じ画面で入力した各層の設定が復元されます。</p>
    <p class="hint">各磁性層内では厚さ方向に一様です。非磁性層の厚さは層間反磁場に反映されます。</p>
   </fieldset>
   <details class="fold"><summary>相互作用と境界条件
    <small>{{[...baseTerms,...options,...(mode==='layers'?[['interlayer','層間交換']]:[])].filter(([k])=>p[k]).map(([,name])=>name.split('（')[0]).join('・')||'選択なし'}}</small>
   </summary>
   <fieldset>
    <legend>自由エネルギーの選択</legend>
    <div class="terms">
     <label v-if="mode==='layers'"><input type="checkbox" v-model="p.interlayer">層間交換</label>
     <label v-for="[key,label] in baseTerms" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
    </div>
    <div class="terms optional">
     <label v-for="[key,label] in options" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
     <label v-if="p.elastic"><input type="checkbox" :checked="p.boundary!=='fixed'||p.includeElastic" :disabled="p.boundary!=='fixed'" @change="p.includeElastic=$event.target.checked">弾性エネルギー</label>
    </div>
   </fieldset>
   <div class="fields">
    <p class="wide hint" v-if="mode==='layers'&&p.interlayer">J は隣接する磁性層ごとに指定します。正で平行、負で反平行が安定です。</p>
    <p class="wide hint" v-if="p.surface">Kₛ は両界面の合計です。正なら膜法線（±z）、負なら膜面内を好み、膜が薄いほど寄与が大きくなります。</p>
    <template v-if="p.elastic">
     <label class="wide">力学的境界条件<select v-model="p.boundary">
      <option value="free">自由膜（平均応力ゼロ）</option>
      <option value="film">基板拘束（面内ひずみ固定）</option>
      <option value="fixed">全ひずみ固定（片方向）</option>
     </select></label>
     <p class="wide hint" v-if="p.boundary!=='fixed'">弾性エネルギーを含めて一様ひずみを求めます。有効磁場には磁気弾性項を通じて反映します。弾性波は扱いません。</p>
     <p class="wide hint" v-else>全ひずみ固定では弾性エネルギーは一定です。加算しても磁化の運動は変わりません。</p>
     <template v-if="p.boundary!=='free'">
     <p class="wide hint">拘束ひずみ（%）。せん断成分は工学せん断ひずみの半分です。</p>
     <label v-for="[key,label] in strains.filter(([k])=>p.boundary==='fixed'||['exx','eyy','exy'].includes(k))" :key="key">{{label}} (%)<input type="number" v-model.number="p[key]" step="any"></label>
     </template>
    </template>
   </div>
   </details>
   <details class="fold constants"><summary>材料定数<small>{{media.map((q,i)=>(media.length>1?labels[i]+' · ':'')+q.material+' · Mₛ '+q.ms+' kA/m · α '+q.alpha).join(' ／ ')}}</small></summary>
    <p class="hint">選択した相互作用に必要な定数を表示します。材料を選び直すとその材料の標準値に戻ります。α、D、Kₛ は試料に合わせて指定してください。</p>
    <div class="fields" v-if="p.exchange&&(mode==='grains'||mode==='nano')">
     <label class="wide">{{mode==='grains'?'粒界':'異なる領域間'}}の交換係数（0～2）<input v-model.number="p.coupling" type="number" step="any"></label>
     <p class="wide hint">1 で両側の A の調和平均、0 で交換を遮断します。</p>
    </div>
    <fieldset v-for="(q,i) in media" :key="i">
     <legend v-if="media.length>1">{{labels[i]}}</legend>
     <div class="fields">
      <label class="wide">材料の初期値<select :value="q.material" @change="changeMaterial(q,$event.target.value)">
       <option value="Py">パーマロイ（Ni–Fe）</option><option value="Fe">Fe（bcc）</option><option value="Ni">Ni（fcc）</option>
      </select></label>
      <label>飽和磁化 Mₛ (kA/m)<input type="number" v-model.number="q.ms" step="any"></label>
      <label>減衰定数 α<input type="number" v-model.number="q.alpha" step="any"></label>
      <label v-if="p.exchange">交換定数 A (pJ/m)<input type="number" v-model.number="q.A" step="any"></label>
      <label v-if="i&&mode==='layers'&&p.interlayer">L{{i}}–L{{i+1}}　J (mJ/m²)<input type="number" v-model.number="q.J" step="any"></label>
      <template v-if="p.crystal">
       <label>磁気異方性<select v-model="q.anisotropy"><option value="uniaxial">一軸</option><option value="cubic">立方晶</option></select></label>
       <label>{{q.anisotropy==='cubic'?'K₁':'Kᵤ'}} (kJ/m³)<input v-model.number="q.K" type="number" step="any"></label>
       <label v-if="q.anisotropy==='uniaxial'">異方性軸<select v-model="q.axis"><option v-for="a in axes" :key="a">{{a}}</option></select></label>
      </template>
      <label v-if="p.dmi">界面 DMI D (mJ/m²)<input type="number" v-model.number="q.D" step="any"></label>
      <label v-if="p.surface">界面異方性 Kₛ (mJ/m²)<input type="number" v-model.number="q.Ks" step="any"></label>
      <template v-if="p.elastic">
       <label>B₁ (MJ/m³)<input type="number" v-model.number="q.B1" step="any"></label>
       <label>B₂ (MJ/m³)<input type="number" v-model.number="q.B2" step="any"></label>
       <label v-for="k in ['C11','C12','C44']" :key="k">{{k}} (GPa)<input type="number" v-model.number="q[k]" step="any"></label>
       <p class="wide hint" v-if="q.material==='Py'">パーマロイの弾性定数は Ni の仮値です。試料の値を指定してください。</p>
       <p class="wide hint" v-if="!q.B1&&!q.B2">磁気弾性係数がともにゼロです。</p>
      </template>
     </div>
     <button class="sample" @click="changeMaterial(q,q.material)">材料定数を戻す</button>
    </fieldset>
   </details>
   <details v-if="p.zeeman" class="fold"><summary>外部磁場
    <small>{{waveNames[drive]}} · {{swept?p.frequencyGHz+' GHz · ':''}} {{p.hx}}, {{p.hy}}, {{p.hz}} mT</small>
   </summary>
    <div class="fields">
     <label class="wide">印加方法<select v-model="drive">
      <option value="sine">x 方向の正弦波（1 周期）</option>
      <option value="triangle">x 方向の三角波（1 周期）</option>
      <option value="sinc">x 方向の Sinc 波（単発）</option>
      <option value="reverse">x 方向の磁場を反転</option>
      <option value="constant">一定磁場</option>
     </select></label>
     <label v-if="swept">{{drive==='sinc'?'遮断周波数':'周波数'}}<select v-model="p.frequencyGHz">
      <option v-for="f in frequencies" :key="f" :value="f">{{f===.1?'100 MHz':f+' GHz'}}</option>
     </select></label>
     <label>{{swept?'振幅 μ₀H₀':'μ₀Hₓ'}} (mT)<input v-model.number="p.hx" type="number" step="any"></label>
     <label v-if="drive==='reverse'">切替時点 (%)<input v-model.number="p.switchAt" type="number" min="1" max="99" step="any"></label>
     <label>μ₀Hᵧ (mT)<input v-model.number="p.hy" type="number" step="any"></label>
     <label>μ₀H𝓏 (mT)<input v-model.number="p.hz" type="number" step="any"></label>
    </div>
    <p class="hint" v-if="flip!==null&&!grid.error">μ₀Hₓ = {{-p.hx}} → {{p.hx}} mT　 ({{fmt(flip*grid.dt)}} ps)</p>
    <p class="hint" v-if="drive==='sinc'">中心 {{fmt(1000/p.frequencyGHz)}} ps で最大となる単発パルスです。周波数は理想波形の帯域上限です。y、z 方向は一定です。</p>
    <p class="hint" v-else-if="swept">0 → +{{p.hx}} → 0 → −{{p.hx}} → 0 mT（各 {{fmt(250/p.frequencyGHz)}} ps）。y、z 方向は一定です。</p>
   </details>
   <details class="fold"><summary>時間積分<small v-if="!grid.error">{{fmt(grid.dt)}} ps × {{grid.steps}} ステップ</small></summary>
   <div class="fields">
    <label class="wide arrow"><input type="checkbox" :checked="automatic" @change="setAutomatic($event.target.checked)">時間刻みを自動設定</label>
    <label v-if="automatic">時間刻み (ps)<input type="number" :value="grid.error?'':fmt(grid.dt)" readonly></label>
    <label v-else>{{swept?'時間刻みの上限':'時間刻み'}} (ps)<input type="number" v-model.number="p.manualDt" step="any"></label>
    <label v-if="!swept">ステップ数 (最大20000)<input type="number" v-model.number="p.steps" min="1" max="20000"></label>
    <p v-if="automatic" class="wide hint">格子・材料・相互作用に応じて、計算例の刻み以下に調整します。 <span v-if="swept">波形の終点に合うようにステップ数を調整します。</span></p>
    <p v-if="!grid.error" class="wide hint"><span v-if="swept">{{drive==='sinc'?'単発パルス':'1 周期'}}　</span>{{fmt(grid.dt)}} ps × {{grid.steps}} = {{fmt(grid.dt*grid.steps)}} ps</p>
   </div>
   </details>
  </template>
  <template #actions>
    <button class="action run" v-if="busy" @click="stop">停止</button>
    <button data-bs-run class="action run" v-else @click="run" :disabled="loopBusy||grid.dt>grid.limit">計算開始</button>
  </template>
  <template #summary>
   <div v-if="p.n>64||p.lx>1000||p.ly>1000" class="intro">
    <b>{{grid.nx}} × {{grid.ny}} × {{grid.nz}}</b> · {{grid.cells.length}} <span>磁性セル</span>
    <div><span>セル寸法</span>　{{fmt(grid.dx)}} × {{fmt(grid.dy)}} nm　<span>積分ステップ数</span>　{{grid.steps}}</div>
    <div><span>保存時点数</span>　{{grid.output.frames}}　<span>磁化配列の容量</span>　{{fmt(grid.output.bytes/1048576)}} MiB</div>
    <p v-if="p.n>64" class="hint">面内の矢印は間引いて表示します。色は全セルの値です。</p>
   </div>
   <div v-if="fast" class="intro" aria-live="polite">
    <b>反磁場サロゲート</b> · <span>最大更新間隔</span> {{p.demagInterval}}
    <template v-if="report">
     <div><span>反磁場の予測回数</span>　{{report.predicted}} / {{report.full+report.predicted}}（{{fmt(100*report.predicted/(report.full+report.predicted))}}%）</div>
     <div><span>磁化の変化による再評価</span>　{{report.fallback}}</div>
     <div><span>LLG 計算時間</span>　{{fmt(report.ms)}} ms</div>
     <p v-if="!report.predicted" class="warn">予測を使える時点がなく、全て通常計算で評価しました。</p>
     <template v-if="report.samples">
      <div><span>通常計算</span>　{{fmt(report.referenceMs)}} ms　<template v-if="report.ms>0&&report.predicted>0"><span>速度比</span> <b>{{fmt(report.referenceMs/report.ms)}}×</b></template></div>
      <div><span>平均磁化の最大ベクトル誤差</span>　{{fmt(report.maxMag)}}</div>
      <p class="warn" v-if="report.maxMag>0.01">平均磁化の差が 0.01 を超えました。反転時刻や最終状態は通常計算で確認してください。</p>
      <button class="sample" @click="showAccuracy">誤差グラフと計算原理を見る</button>
     </template>
    </template>
   </div>
   <details class="fold mesh">
    <summary>計算格子と交換長　{{grid.nx}} × {{grid.ny}} × {{grid.nz}}</summary>
    <dl><div v-for="[name,value,unit] in grid.rows" :key="name"><dt>{{name}}</dt><dd>{{typeof value==='number'?fmt(value):value}} {{unit}}</dd></div></dl>
   </details>
  </template>
  <template #output>
   <div v-if="grid.stats" class="structure-info">
    <b>実粒数 {{grid.stats.count}}　平均円相当径 {{fmt(grid.stats.diameter)}} nm</b>
    <p v-if="mode==='nano'">実結晶化率 {{fmt(grid.stats.fraction)}} %　目標 {{p.fraction}} %</p>
    <template v-if="mode==='nano'">
     <p class="warn" v-if="grid.stats.firstFraction>p.fraction">
      <span>最初の 1 粒の体積率</span> {{fmt(grid.stats.firstFraction)}} %<br>1 粒で目標を超えます。粒径を小さくするか、試料の面積を広げてください。
     </p>
     <p class="warn" v-else-if="Math.abs(grid.stats.fraction-p.fraction)>3">同じ粒径の結晶を重ならないように配置するため、目標との差が 3 ポイントを超えています。粒径や組織シードを変えてください。</p>
     <p class="hint">計算には格子上の実結晶化率を使います。</p>
    </template>
    <p class="warn" v-if="grid.stats.singletons||mode==='grains'&&grid.stats.count!==p.grainCount">格子上で消失した粒または 1 セルの粒があります。分割数を増やしてください。</p>
   </div>
   <p v-if="grid.ell&&grid.props.some(q=>Math.max(grid.dx,grid.dy)>q.ell)" class="warn">面内のセル寸法が交換長を超えています。分割数を増やすか、寸法を見直してください。</p>
   <p v-if="grid.ell&&grid.props.some(q=>q.t>q.ell)" class="warn">膜厚が交換長を超えています。各層は厚さ方向に 1 セルで計算するため、厚さ方向の磁化の変化は表せません。</p>
   <p class="reading" v-if="busy"><span v-if="referenceTime!=null">通常計算</span><span v-else>計算中</span>　{{fmt(referenceTime??current?.time??0)}} / {{fmt(grid.steps*grid.dt)}} ps</p>
   <button v-if="grid.dt>grid.limit" class="sample" @click="setAutomatic(true)">時間刻みを自動設定</button>
   <p v-if="grid.steps>1000000" class="warn">100 万ステップを超えるため、計算に時間がかかります。途中で停止して保存できます。</p>
   <p v-if="error" role="alert">{{error}}</p>
   <div class="legend" data-playback v-if="grid.stats">
    <div class="switch">
     <button :aria-pressed="map==='m'" @click="map='m'">磁化分布</button>
     <button :aria-pressed="map==='structure'" @click="pause();map='structure'">組織図</button>
    </div>
    <label class="arrow"><input type="checkbox" v-model="borders">粒界を重ねる</label>
   </div>
   <div class="legend" v-if="grid.nz>1" data-playback>
    <b>表示層</b>
    <div class="switch"><button v-for="(q,i) in media" :key="i" :aria-pressed="layer===i" @click="layer=i">L{{i+1}} · {{q.material}}</button></div>
   </div>
   <div class="legend" data-playback>
    <b>色で示す成分</b>
    <div class="switch"><button v-for="(name,i) in names" :key="i" :aria-pressed="component===i" @click="component=i;map='m'">{{name}}</button></div>
    <label class="arrow"><input type="checkbox" v-model="arrows" @change="map='m'">面内の矢印</label>
   </div>
   <canvas ref="canvas" :aria-label="map==='m'?'磁化分布':'組織図'" :aria-description="map==='m'?names[component]:null"/>
   <div class="map-key">
   <div v-if="grid.stats" :class="{concealed:map!=='structure'}" class="legend">
    <template v-if="mode==='nano'"><span class="swatch matrix">母相</span><span class="swatch particle">ナノ結晶</span></template>
    <span v-else>色は結晶粒の識別用です。</span>
   </div>
   <div class="legend" :class="{concealed:map!=='m'}"><span>−1</span><i/><span>+1</span><b>{{names[component]}}</b>　右 +x ／ 上 +y</div>
   </div>
   <template v-if="current">
    <div class="run" data-playback>
     <button :disabled="busy||frames.length<2" @click="play">{{playing?'一時停止':map==='structure'?'磁化分布を再生':'再生'}}</button>
     <input v-model.number="idx" type="range" min="0" :max="frames.length-1" aria-label="表示時刻" :disabled="busy" @input="pause();map='m'">
    </div>
    <p class="reading">{{current.step}} / {{grid.steps}} ステップ　{{fmt(current.time)}} ps</p>
    <p><span>平均磁化 / 平均 Mₛ</span>　{{current.avg.map(fmt).join(' , ')}}</p>
    <table v-if="media.length>1">
     <thead><tr><th>領域</th><th v-for="name in names" :key="name">{{name}}</th></tr></thead>
     <tbody><tr v-for="(group,i) in current.groups" :key="i"><th>{{labels[i]}}</th><td v-for="(v,k) in group" :key="k">{{v.toFixed(4)}}</td></tr></tbody>
    </table>
    <p><span>エネルギー密度</span>　{{fmt(current.E/1000)}} kJ/m³</p>
    <details class="fold"><summary>精度の確認・磁場・磁壁の運動</summary>
    <p v-if="p.zeeman">μ₀Hₓ = {{fmt(current.hx)}} mT<span v-if="p.hy">　μ₀Hᵧ = {{p.hy}} mT</span><span v-if="p.hz">　μ₀H𝓏 = {{p.hz}} mT</span></p>
    <p v-if="p.exchange">面内交換結合の最大隣接角　{{fmt(current.angle)}}°</p>
    <p>磁場の仕事　{{fmt(current.work/1000)}} kJ/m³<br>累積散逸量　{{fmt(current.loss/1000)}} kJ/m³</p>
    <p v-if="current.loss < -1e-7*Math.max(1,Math.abs(current.E))" class="warn">散逸量が負です。時間刻みを半分にして比較してください。</p>
    <p v-if="current.maxTorque!=null">最大 |m × B_eff|　{{fmt(current.maxTorque*1000)}} mT</p>
    <p v-if="grid.ell">最大セル幅 / 交換長　{{fmt(Math.max(grid.dx,grid.dy)/grid.ell)}} <b v-if="Math.max(grid.dx,grid.dy)>grid.ell">分割を細かくして比較してください。</b></p>
    <details><summary>単一磁壁の位置と速度</summary>
      <p>表示成分の y 方向平均が x に沿って一度だけ符号反転する位置を補間。単一磁壁を仮定し、速度は前の保存時刻から算出します。</p>
      <p v-if="wall">中心基準 {{fmt(wall.x)}} nm <span v-if="wall.v!=null"> · {{fmt(wall.v)}} m/s</span></p><p v-else>零交差が一つに定まりません。</p>
    </details>
    </details>
   </template>
   <div class="chart-tools" data-playback>
    <label>グラフ
     <select v-model="view">
      <option value="magnetization">平均磁化</option>
      <option v-if="frames.length>1&&media.length>1" value="regions">相・層別の平均磁化</option>
      <option v-if="frames.length>1" value="energy">エネルギー密度</option>
      <option v-if="current?.mechanical" value="strain">磁歪と弾性応答</option>
      <optgroup v-if="canSweep" label="磁場依存性">
       <option value="loop">動的ヒステリシス</option>
       <option value="field">エネルギー密度と磁場</option>
       <option value="slope">磁場微分</option>
      </optgroup>
     </select>
    </label>
    <label v-if="!fieldViews.includes(view)">横軸
     <select v-model="axis"><option value="time">時間 (ps)</option><option value="step">ステップ</option></select>
    </label>
   </div>
   <p v-if="current&&!busy&&!fieldViews.includes(view)" class="hint">グラフをクリックすると、その時点の磁化分布を表示します。</p>
   <div data-playback>
    <div v-show="view==='magnetization'">
     <MagnetTimeline ref="timePlot" :p="p" :grid="grid" :frames="frames" :index="idx" :component="component" :names="names" :colors="colors" :axis="axis" @seek="seek"/>
    <MagnetSave v-if="current" plot="magnetization-time" label="平均磁化の時間変化" :png="!!timePlot?.svg" :disabled="!!saving" @save="save"/>
    </div>
    <div v-if="media.length>1&&frames.length>1" v-show="view==='regions'">
     <MagnetSweep ref="regionPlot" :rows="regionRows" :series="regionSeries" :index="idx" kind="group" :title="'相・層別の平均 '+names[component]" :axis="axis" :duration="grid.steps*grid.dt" :steps="grid.steps" @seek="seek"/>
     <MagnetSave plot="regions" label="相・層別の平均磁化" :png="!!regionPlot?.svg" :disabled="!!saving" @save="save"/>
    </div>
    <div v-if="frames.length>1" v-show="view==='energy'">
    <MagnetSweep ref="energyPlot" :rows="sweep" :series="series" :index="idx" kind="energy"
     :duration="grid.steps*grid.dt" :steps="grid.steps" :axis="axis" @seek="seek" :flip-time="flip===null?null:flip*grid.dt" title="エネルギー密度の時間変化" unit="J/m³"/>
    <MagnetSave plot="energy-time" label="エネルギー密度の時間変化" :png="!!energyPlot?.svg" :disabled="!!saving" @save="save"/>
    </div>
    <template v-if="canSweep">
     <p v-if="fieldViews.includes(view)" class="hint">実線は増磁、破線は減磁、● は表示中の時刻です。 <span v-if="complete">{{drive==='sinc'?'単発パルスへの応答です。':'初期状態からの第 1 周期を示します。'}}</span></p>
     <div v-show="view==='loop'">
     <MagnetSweep ref="mxPlot" :rows="sweep" :series="series" :amplitude="p.hx" :index="idx" kind="mx" title="平均 mₓ の動的ヒステリシス"/>
     <MagnetSave plot="mx-field" label="動的ヒステリシス" :png="!!mxPlot?.svg" :disabled="!!saving" @save="save"/>
     </div>
     <div v-show="view==='field'">
     <MagnetSweep ref="fieldPlot" :rows="sweep" :series="series" :amplitude="p.hx" :index="idx" kind="energy" title="エネルギー密度の磁場依存性" unit="J/m³"/>
     <MagnetSave plot="energy-field" label="エネルギー密度の磁場依存性" :png="!!fieldPlot?.svg" :disabled="!!saving" @save="save"/>
     </div>
     <div v-show="view==='slope'">
     <MagnetSweep ref="slopePlot" :rows="sweep" :series="series" :amplitude="p.hx" :index="idx" kind="slope" title="磁場微分 df/d(μ₀Hₓ)" unit="A/m"/>
     <MagnetSave plot="energy-derivative" label="磁場微分" :png="!!slopePlot?.svg" :disabled="!!saving" @save="save"/>
     <p class="hint">掃引経路に沿った数値微分です。両端と折り返し点は除きます。有効磁場は磁化に関する変分から求めます。</p>
     </div>
    </template>
    <div v-if="current?.mechanical" v-show="view==='strain'">
    <section class="mechanics">
     <h3>磁歪と弾性応答</h3>
     <p class="hint">自由磁歪は拘束がない場合の平均値です。基板拘束では面内の実ひずみが固定され、応力が変化します。</p>
     <table><thead><tr><th>成分</th><th>自由磁歪<br>ppm</th><th>実ひずみ<br>ppm</th><th>平均応力<br>MPa</th></tr></thead>
     <tbody><tr v-for="([key],i) in strains" :key="key"><td>{{key.slice(1)}}</td>
     <td>{{+(current.mechanical.spontaneous[i]*1e6).toFixed(3)}}</td>
     <td>{{+(current.mechanical.strain[i]*1e6).toFixed(3)}}</td>
     <td>{{+(current.mechanical.stress[i]/1e6).toFixed(4)}}</td></tr></tbody></table>
     <p>実ひずみ {{strains[component][1]}} の時間変化（ppm）</p>
     <svg ref="strainPlot" viewBox="0 0 420 132" aria-label="実ひずみの時間変化" @click="seek(frameIndex($event,frames,grid.steps,52,356))">
      <path d="M52 12V116H408 M52 64H408" stroke="currentColor" opacity=".35" fill="none"/>
      <text x="0" y="16">{{fmt(range)}}</text><text x="0" y="117">{{-fmt(range)}}</text>
      <polyline :stroke="colors[component]" stroke-width="2.4" fill="none" :points="frames.map(r=>(52+356*r.step/grid.steps)+','+(64-52*r.mechanical.strain[component]*1e6/range)).join(' ')"/>
      <path :d="'M'+(52+356*current.step/grid.steps)+' 12v104'" stroke="currentColor" stroke-dasharray="3 2"/>
      <text x="52" y="130">0</text><text x="408" y="130" text-anchor="end">{{axis==='step'?grid.steps+' ステップ':fmt(grid.steps*grid.dt)+' ps'}}</text>
     </svg>
    </section>
    <MagnetSave plot="mechanics" label="磁歪と弾性応答" :png="!!strainPlot" :disabled="!!saving" @save="save"/>
    </div>
   </div>
   <details class="fold" v-if="current">
    <summary>磁化分布・時系列・一括保存</summary>
    <div class="run exports">
     <button data-bs-export :disabled="!!saving" @click="save('magnetization','csv')">磁化分布CSV</button>
     <button data-bs-export :disabled="!!saving" @click="save('magnetization','png')">{{map==='m'?'磁化分布PNG':'組織図PNG'}}</button>
     <button data-bs-export v-if="mode!=='single'" :disabled="!!saving" @click="save('structure','csv')">構造CSV</button>
     <button data-bs-export :disabled="!!saving" @click="save('trajectory','csv')">時系列CSV</button>
     <button data-bs-export :disabled="!!saving" @click="save('all','zip')">一括ダウンロード（ZIP）</button>
    </div>
    <p v-if="!complete" class="warn">{{busy?'計算中':'計算未完了'}}　{{fmt(frames.at(-1).time)}} ps までのデータを保存します。</p>
    <p class="hint">CSV は計算した全項、PNG は表示中の曲線を保存します。ZIP には計算条件と全保存時刻の磁化分布も含まれます。</p>
   </details>
    <p v-if="saving" role="status">保存中　{{saving}} <button class="sample" @click="cancelExport">中止</button></p>
    <p v-if="saveError" role="alert">{{saveError}}</p>
  </template>
  <template #notes>
   <details class="fold notes" ref="notes"><summary>LLG方程式・計算例と適用範囲</summary>
    <div class="vp-doc"><slot/></div>
    <div ref="accuracy" class="demag-notes">
     <MagnetAccuracy v-if="report?.samples" :frames="frames" :report="report"/>
    </div>
   </details>
  </template>
 </LabPanel>
 <Teleport v-if="chatEnabled&&mode==='single'" to="body">
  <button v-show="!chatOpen" ref="chatButton" type="button" class="magnet-chat-launch"
    aria-label="Bussei.jpに質問する / Ask Bussei.jp" aria-haspopup="dialog" @click="chatOpen=true">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="21" height="21" aria-hidden="true">
    <path d="M7 18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-6l-6 4zM7 9h10M7 13h6"/>
   </svg>質問する
  </button>
  <MagnetChat v-if="chatOpen" :params="parameters()" :busy="busy" :revision="revision" :has-results="!!frames.length"
    :can-undo="!!previousRun" :commit="commitChat" @close="closeChat"/>
 </Teleport>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./simulation-ui.css"></style>
<style scoped>
.surrogate-note{display:block;margin-top:10px;font-size:14px;color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.mesh{margin:0}
.grid-sizes{flex-wrap:wrap}
.demag-mode{margin:0 0 16px}
.demag-mode select{margin:5px 0 9px;width:100%}
.demag-notes{scroll-margin-top:calc(var(--tool-sticky-top,100px) + 32px)}
.intro,.structure-info{background:var(--vp-c-bg-soft);border-radius:10px;padding:12px 14px;font-size:14px;margin:10px 0 15px}
.sheet{border-top:1px solid var(--line);padding-top:10px;margin-top:10px}
.swatch:before{content:'';display:inline-block;width:13px;height:13px;border-radius:3px;margin-right:5px}
.matrix:before{background:#adcce3}.particle:before{background:#dd8134}
.legend .switch{flex-wrap:wrap}
.map-key{display:grid}
.map-key>.legend{grid-area:1/1}
.map-key>.concealed{visibility:hidden}
@media(max-width:700px){.mode-row{grid-template-columns:1fr 1fr}}

.reading{text-align:center;font-size:14px;font-variant-numeric:tabular-nums}
.chart-tools{display:flex;align-items:end;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:14px;margin-top:12px}
.chart-tools label{flex:2 1 190px;min-width:0}
.chart-tools label+label{flex:1 1 130px}
.chart-tools select{margin-top:4px}
.fields label{align-self:end}
.mechanics svg{cursor:crosshair}

.magnet-chat-launch{position:fixed;z-index:12;right:calc(12px + env(safe-area-inset-right));bottom:calc(128px + env(safe-area-inset-bottom));display:flex;gap:6px;align-items:center;justify-content:center;border:1px solid #ffffff55;border-radius:24px;padding:11px 15px;font-size:14px;font-weight:650;background:#6441bf;color:#fff;box-shadow:0 3px 14px #2d14532b}
.magnet-chat-launch svg{width:21px;height:21px;fill:none;color:inherit}
.magnet-chat-launch:hover{background:#5232ab}
:global(body:has(.VPNavScreen,.VPLocalSearchBox,dialog[open]) .magnet-chat-launch){display:none}
@media print{.magnet-chat-launch{display:none}}
.examples{margin-bottom:12px}.examples summary{color:var(--accent);cursor:pointer;font-weight:600}.samples{margin-top:10px}
.seed,.samples,.terms,.legend,.run,.arrow{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.seed{align-items:end}.seed label{flex:1 1 160px}.seed button{min-height:42px;margin:0}
.fields label{min-width:0}.fields input,.fields select{width:100%}
fieldset{border:1px solid var(--line);padding:12px;border-radius:12px;margin:14px 0;min-width:0}
legend{font-weight:650;padding:0 6px}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.optional{border-top:1px solid var(--line);padding-top:11px;margin-top:11px}
.terms label,.arrow{display:flex;align-items:center;gap:7px;cursor:pointer;margin:0;font-size:14px}
input[type=checkbox]{accent-color:var(--accent);width:17px;height:17px;min-height:0;flex:none;appearance:auto;cursor:pointer}
canvas{display:block;width:100%;max-height:300px;object-fit:contain;margin:20px auto 10px}
.legend,.run{justify-content:center;font-size:14px;gap:10px}
.legend i{width:110px;height:10px;background:linear-gradient(90deg,hsl(215 80% 40%),hsl(0 80% 95%),hsl(12 80% 40%))}
.switch{margin:10px 0}.legend .switch{margin:0;min-width:158px;background:var(--vp-c-bg)}
div.run{margin:16px 0}.run button{background:var(--accent);color:var(--vp-c-bg);padding:8px 12px;font-weight:650;border-radius:8px}
.exports{gap:6px}.exports button{font-size:13px}.exports button:not(:last-child){background:var(--vp-c-bg);color:var(--accent);border:1px solid var(--line)}
.sample,.warn{color:var(--accent);margin-top:12px;font-size:14px}
svg{width:100%;fill:currentColor;font-size:13px}input[type=range]{flex:1;min-width:90px;accent-color:var(--accent)}
@media(max-width:420px){.terms{grid-template-columns:1fr}}
</style>
