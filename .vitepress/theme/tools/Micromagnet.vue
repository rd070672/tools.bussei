<script setup>
import {ref,computed,shallowRef,watch,onBeforeUnmount,onMounted,defineAsyncComponent,nextTick} from 'vue'
import {frameIndex} from './plot-position.mjs'
import LabPanel from './LabPanel.vue'
import MagnetTimeline from './MagnetTimeline.vue'
import MagnetSweep from './MagnetSweep.vue'
import {standard,disk,cycle,materials,mesh,flipStep,timing,isCycle,waveform,frequencies} from './magnetics.mjs'
import {seriesFor,sweepRows} from './magnet-sweep.mjs'
import {evaluate} from './analysis.mjs'
import MagnetSave from './MagnetSave.vue'
import {exportData,download,csvBlob,canvasPng,chartPng,archive} from './magnet-export.mjs'
const defaults={...cycle,steps:disk.steps}
const MagnetChat=defineAsyncComponent(()=>import('./ask/MagnetChat.vue'))
const chatEnabled=ref(false),chatOpen=ref(false),chatButton=ref()
const previousRun=shallowRef(null),revision=ref(0)
onMounted(()=>{chatEnabled.value=!document.documentElement.lang.startsWith('en')})
function closeChat(){
 chatOpen.value=false
 nextTick(()=>chatButton.value?.focus())
}
const p=ref({...defaults}),frames=shallowRef([]),idx=ref(0),busy=ref(false),error=ref(''),canvas=ref()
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
const mode=ref('single')
const view=ref('magnetization'),axis=ref('time')
const fieldViews=['loop','field','slope']
const waveNames={sine:'正弦波',triangle:'三角波',sinc:'Sinc 波',constant:'一定磁場',reverse:'磁場反転'}
const canSweep=computed(()=>swept.value&&!busy.value&&frames.value.length>1)
function seek(i){
 if(busy.value||!current.value)return
 pause()
 idx.value=i
}
function selectMode(key){
 pause()
 mode.value=key
}
const drive=computed({
 get:()=>waveform(p.value),
 set:value=>{p.value={...p.value,waveform:value,sine:value==='sine',reverse:value==='reverse'}}
})
const swept=computed(()=>isCycle(p.value))
const selectedMaterial=computed({get:()=>p.value.material,set:material})
const series=computed(()=>seriesFor(p.value))
const sweep=computed(()=>sweepRows(frames.value,series.value))
const grid=computed(()=>evaluate(()=>{
 const g=mesh(p.value)
 const rows=[['計算セル',g.nx+' × '+g.ny+' × 1',''],['セル寸法',fmt(g.dx)+' × '+fmt(g.dy)+' × '+p.value.t,'nm']]
 if(g.ell)rows.push(['交換長',g.ell,'nm'])
 return {...g,...timing(p.value),rows}
}))
const wall=computed(()=>{
 const j=idx.value,rows=frames.value
 if(!rows[j]||grid.value.error)return null
 const pos=i=>wallCenter(grid.value,rows[i].m,component.value)
 const x=pos(j),old=j?pos(j-1):null
 return x==null?null:{x,v:old==null?null:(x-old)*1000/(rows[j].time-rows[j-1].time)}
})
const current=computed(()=>frames.value[idx.value])
const complete=computed(()=>frames.value.at(-1)?.step===grid.value.steps)
const range=computed(()=>Math.max(1,...frames.value.map(r=>Math.abs(r.mechanical?.strain[component.value]||0)*1e6)))
const flip=computed(()=>flipStep(p.value))
const fitDt=()=>{if(!grid.value.error&&p.value.dt>grid.value.limit)p.value.dt=Math.floor(grid.value.limit*1e5)/1e5}
function material(key){
 p.value={...p.value,material:key,...materials[key]}
 fitDt()
}
function example(preset){
 mode.value='single'
 p.value={...preset}
 component.value=0;arrows.value=true
}
let worker,timer
function pause(){clearInterval(timer);playing.value=false}
function play(){
 if(playing.value){pause();return}
 if(idx.value>=frames.value.length-1)idx.value=0
 playing.value=true
 timer=setInterval(()=>{
  if(idx.value<frames.value.length-1)idx.value++
  if(idx.value===frames.value.length-1)pause()
 },75)
}
function stop(){worker?.terminate();worker=null;busy.value=false}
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
 const saved={params:{...p.value},frames:frames.value,idx:idx.value,component:component.value,arrows:arrows.value}
 example({...next})
 previousRun.value=saved
 return true
}
onBeforeUnmount(()=>{clear();exportController?.abort()})
function run(){
 clear()
 if(mode.value!=='single'||grid.value.error||grid.value.dt>grid.value.limit)return
 const w=new Worker(new URL('./magnet.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){error.value=data.error;stop();return}
  frames.value=[...frames.value,data];idx.value=frames.value.length-1
  if(data.step===grid.value.steps)stop()
 }
 w.onerror=()=>{if(worker===w){error.value='計算を開始できません。再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
}
function draw(){
 const c=canvas.value,g=grid.value
 if(!c||g.error)return
 const m=current.value?.m||g.initial,ctx=c.getContext('2d')
 const k=960/Math.max(p.value.lx,p.value.ly),len=.38*k*Math.min(g.dx,g.dy)
 c.width=Math.round(k*p.value.lx);c.height=Math.round(k*p.value.ly)
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,w=m[3*a+component.value]
  ctx.fillStyle='hsl('+(w>0?12:215)+' 80% '+(95-55*Math.abs(w))+'%)'
  ctx.fillRect(u-k*g.dx/2,v-k*g.dy/2,k*g.dx+.3,k*g.dy+.3)
 })
 if(!arrows.value)return
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,dx=m[3*a]*len,dy=-m[3*a+1]*len
  ctx.strokeStyle=Math.abs(m[3*a+component.value])>.65?'white':'#132740';ctx.lineWidth=Math.max(1.8,.13*len)
  ctx.beginPath();ctx.moveTo(u-dx,v-dy);ctx.lineTo(u+dx,v+dy)
  for(const s of [-1,1]){ctx.moveTo(u+dx,v+dy);ctx.lineTo(u+.35*dx+s*.47*dy,v+.35*dy-s*.47*dx)}
  ctx.stroke()
 })
}
watch([grid,current,canvas,component,arrows],draw,{flush:'post'})
onMounted(draw)
const timePlot=ref(),energyPlot=ref(),mxPlot=ref(),fieldPlot=ref(),slopePlot=ref(),strainPlot=ref()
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
  'magnetization-time':timePlot.value,'energy-time':energyPlot.value,
  'mx-field':mxPlot.value,'energy-field':fieldPlot.value,'energy-derivative':slopePlot.value,
  mechanics:{svg:strainPlot.value,title:'実ひずみの時間変化 (ppm)',legend:[{label:strains[component.value][1],color:colors[component.value]}]}
 }
 const filename=id==='magnetization'&&format==='png'?id+'-m'+axes[component.value]+'-'+current.value.step:id
 try{
  const data=exportData({...p.value},frames.value,idx.value,grid.value.cells)
  data.settings.display_component=axes[component.value]
  data.settings.in_plane_arrows=arrows.value
  if(format==='csv')download(filename+'.csv',csvBlob(data.table(id)))
  else if(format==='png'){
   const image=id==='magnetization'?canvasPng(canvas.value):chartPng(plots[id],data.stamp)
   download(filename+'.png',await image)
  }else{
   // Capture all graphs before awaiting ZIP compression or another worker update.
   const entries=[['magnetization',canvasPng(canvas.value)]]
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
 <LabPanel label="薄膜の計算条件" :result="mode==='single'?grid:{rows:[]}" @reset="example(defaults)">
  <template #modes>
   <section class="modes">
    <h2>構造モード</h2>
    <select v-model="mode" hidden aria-hidden="true" tabindex="-1" aria-label="構造モード" @change="pause">
      <option v-for="([label],key) in structures" :key="key" :value="key">{{label}}{{key==='single'?'':'（準備中）'}}</option>
     </select>
    <div class="mode-row" role="group" aria-label="構造モード">
     <button v-for="([label],key) in structures" :key="key" :aria-pressed="mode===key" :disabled="busy" @click="selectMode(key)">
      {{label}}<small v-if="key!=='single'">準備中</small>
     </button>
    </div>
    <p class="hint">計算条件を変更すると前の結果が消えます。必要な結果は先に保存してください。</p>
   </section>
  </template>
  <template #input>
   <template v-if="mode==='single'">
   <details class="fold examples"><summary>計算例を選ぶ（磁化反転・磁歪・渦）</summary>
   <div class="samples">
    <button class="action" @click="example(defaults)">Fe 自由膜・x 方向正弦波（1 GHz）</button>
    <button class="action" @click="example({...standard,...materials.Fe,material:'Fe',elastic:true,boundary:'free',start:'uniform',hy:800,dt:.02,steps:2000,n:24})">Fe 自由膜の磁化回転と磁歪</button>
    <button class="action" @click="example({...disk,boundary:'free'})">円盤の磁化反転（x 方向）</button>
    <button class="action" @click="example(standard)">楕円のランダム磁化と y 方向 2 T</button>
    <button class="action" @click="example({...standard,start:'vortex'})">楕円の渦と y 方向 2 T</button>
    <button class="action" @click="example({...standard,ly:96,start:'vortex',hy:0,hx:25})">円盤の渦と横磁場の例を使う</button>
   </div>
   </details>
   <div class="fields">
    <label>平面形状<select v-model="p.shape"><option value="box">長方形</option><option value="ellipse">楕円・円</option><option value="ring">リング</option></select></label>
    <label>初期磁化<select v-model="p.start"><option value="random">ランダム</option><option value="uniform">一様（+x）</option><option value="vortex">渦</option><option value="wall">180° 磁壁</option></select></label>
    <label>幅 x (nm)<input type="number" v-model.number="p.lx" step="any"></label>
    <label>高さ y (nm)<input type="number" v-model.number="p.ly" step="any"></label>
    <label>膜厚 (nm)<input type="number" v-model.number="p.t" step="any"></label>
   </div>
   <details class="fold"><summary>格子と初期配置<small>長辺 {{p.n}} 分割</small></summary>
   <div class="fields">
    <label>長辺分割数（8～64）<input type="number" v-model.number="p.n" min="8" max="64" @change="fitDt"></label>
    <div v-if="p.start==='random'" class="wide seed">
     <label>シード値（3次元のランダム配向）<input type="number" min="0" max="4294967295" v-model.number="p.seed"></label>
     <button class="sample" @click="p.seed=(p.seed+1)>>>0">別の初期配置</button>
    </div>
   </div>
   <p class="hint">円は幅と高さを同じにします。リングの内径は外径の半分です。</p>
   <div class="switch">
    <button v-for="n in [24,32,64]" :key="n" :aria-pressed="p.n===n" @click="p.n=n;fitDt()">{{n}} × {{n}}</button>
   </div>
   <p class="hint">縦横比に応じて短辺を分割します。材料・分割数の選択時に必要なら時間刻みを短くします。</p>
   </details>
   <div class="fields">
    <label class="wide">材料
     <select v-model="selectedMaterial">
      <option value="Py">パーマロイ（Ni–Fe）</option><option value="Fe">Fe（bcc）</option><option value="Ni">Ni（fcc）</option>
     </select>
    </label>
   </div>
   <details class="fold"><summary>材料定数<small>{{p.material}} · Mₛ {{p.ms}} kA/m · α {{p.alpha}}</small></summary>
   <div class="fields">
    <label>飽和磁化 Mₛ (kA/m)<input type="number" v-model.number="p.ms" step="any"></label>
    <label>減衰定数 α<input type="number" v-model.number="p.alpha" step="any"></label>
    <label>交換定数 A (pJ/m)<input type="number" v-model.number="p.A" step="any"></label>
    <label>{{p.anisotropy==='cubic'?'K₁':'Kᵤ'}} (kJ/m³)<input v-model.number="p.K" type="number" step="any"></label>
    <div v-show="p.elastic" class="wide fields">
    <label>B₁ (MJ/m³)<input type="number" v-model.number="p.B1" step="any"></label>
    <label>B₂ (MJ/m³)<input type="number" v-model.number="p.B2" step="any"></label>
    <label v-for="k in ['C11','C12','C44']" :key="k">{{k}} (GPa)<input type="number" v-model.number="p[k]" step="any"></label>
    <p class="wide hint" v-if="p.material==='Py'">パーマロイの弾性定数は Ni の仮値です。試料の値を指定してください。</p>
    </div>
   </div>
   <p class="hint">材料を選ぶと Mₛ・A・異方性・磁気弾性係数・弾性定数が変わります。α は緩和を観察するための設定値です。</p>
   <button class="sample" @click="material(p.material)">材料定数を戻す</button>
   </details>
   <details class="fold"><summary>相互作用と境界条件
    <small>{{[...baseTerms,...options].filter(([k])=>p[k]).map(([,name])=>name.split('（')[0]).join('・')||'選択なし'}}</small>
   </summary>
   <fieldset>
    <legend>自由エネルギーの選択</legend>
    <div class="terms">
     <label v-for="[key,label] in baseTerms" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
    </div>
    <div class="terms optional">
     <label v-for="[key,label] in options" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
     <label v-if="p.elastic"><input type="checkbox" :checked="p.boundary!=='fixed'||p.includeElastic" :disabled="p.boundary!=='fixed'" @change="p.includeElastic=$event.target.checked">弾性エネルギー</label>
    </div>
   </fieldset>
   <div class="fields">
    <template v-if="p.crystal">
     <label>磁気異方性<select v-model="p.anisotropy"><option value="uniaxial">一軸</option><option value="cubic">立方晶</option></select></label>
     <label v-if="p.anisotropy==='uniaxial'">異方性軸<select v-model="p.axis"><option v-for="a in axes" :key="a">{{a}}</option></select></label>
    </template>
    <label v-if="p.dmi">界面DMI D (mJ/m²)<input type="number" v-model.number="p.D" step="any"></label>
    <label v-if="p.surface">界面異方性 Kₛ (mJ/m²)<input type="number" v-model.number="p.Ks" step="any"></label>
    <p class="wide hint" v-if="p.dmi||p.surface">D と Kₛ は界面に依存します。初期値は比較用の例です。</p>
    <p class="wide hint" v-if="p.surface">Kₛ は両界面の合計です。正なら膜法線（±z）、負なら膜面内を好み、膜が薄いほど寄与が大きくなります。</p>
    <template v-if="p.elastic">
     <label class="wide">力学的境界条件<select v-model="p.boundary" @change="fitDt">
      <option value="free">自由膜（平均応力ゼロ）</option>
      <option value="film">基板拘束（面内ひずみ固定）</option>
      <option value="fixed">全ひずみ固定（片方向）</option>
     </select></label>
     <p class="wide hint" v-if="p.boundary!=='fixed'">弾性エネルギーを含めて一様ひずみを求めます。有効磁場には磁気弾性項を通じて反映します。弾性波は扱いません。</p>
     <p class="wide hint" v-else>全ひずみ固定では弾性エネルギーは一定です。加算しても磁化の運動は変わりません。</p>
     <p class="wide hint" v-if="!p.B1&&!p.B2">磁気弾性係数がともにゼロです。Fe・Ni を選ぶか係数を入力してください。</p>
     <template v-if="p.boundary!=='free'">
     <p class="wide hint">拘束ひずみ（%）。せん断成分は工学せん断ひずみの半分です。</p>
     <label v-for="[key,label] in strains.filter(([k])=>p.boundary==='fixed'||['exx','eyy','exy'].includes(k))" :key="key">{{label}} (%)<input type="number" v-model.number="p[key]" step="any"></label>
     </template>
    </template>
   </div>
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
    <p class="hint" v-if="flip!==null">μ₀Hₓ = {{-p.hx}} → {{p.hx}} mT　 ({{fmt(flip*p.dt)}} ps)</p>
    <p class="hint" v-if="drive==='sinc'">中心 {{fmt(1000/p.frequencyGHz)}} ps で最大となる単発パルスです。周波数は理想波形の帯域上限です。y、z 方向は一定です。</p>
    <p class="hint" v-else-if="swept">0 → +{{p.hx}} → 0 → −{{p.hx}} → 0 mT（各 {{fmt(250/p.frequencyGHz)}} ps）。y、z 方向は一定です。</p>
   </details>
   <details class="fold"><summary>時間積分<small v-if="!grid.error">{{fmt(grid.dt)}} ps × {{grid.steps}} ステップ</small></summary>
   <div class="fields">
    <label>{{swept?'時間刻みの上限':'時間刻み'}} (ps)<input type="number" v-model.number="p.dt" step="any"></label>
    <label v-if="!swept">ステップ数 (最大20000)<input type="number" v-model.number="p.steps" min="1" max="20000"></label>
    <p v-else-if="!grid.error" class="wide hint">{{drive==='sinc'?'単発パルス':'1 周期'}}　{{fmt(grid.dt)}} ps × {{grid.steps}} = {{fmt(grid.dt*grid.steps)}} ps</p>
   </div>
   </details>
   </template>
   <p v-else class="hint">このモードは準備中です。現在は均質な単層膜を計算できます。</p>
  </template>
  <template #actions>
   <template v-if="mode==='single'">
    <button class="action run" v-if="busy" @click="stop">停止</button>
    <button class="action run" v-else @click="run" :disabled="grid.dt>grid.limit">計算開始</button>
   </template>
  </template>
  <template #summary>
   <details v-if="mode==='single'" class="fold mesh">
    <summary>計算格子と交換長　{{grid.nx}} × {{grid.ny}} × 1</summary>
    <dl><div v-for="[name,value,unit] in grid.rows" :key="name"><dt>{{name}}</dt><dd>{{typeof value==='number'?fmt(value):value}} {{unit}}</dd></div></dl>
   </details>
  </template>
  <template #output>
   <div v-if="mode!=='single'">
    <h3>{{structures[mode][0]}}</h3>
    <p>{{structures[mode][1]}}</p>
    <button class="sample" @click="mode='single'">単層膜の設定に戻る</button>
   </div>
   <template v-else>
   <p v-if="grid.ell&&Math.max(grid.dx,grid.dy,p.t)>grid.ell" class="warn">セル寸法が交換長を超えています。分割数を増やすか、寸法を見直してください。</p>
   <p class="reading" v-if="busy">計算中　{{current?fmt(current.time):0}} / {{fmt(grid.steps*grid.dt)}} ps</p>
   <button v-if="grid.dt>grid.limit" class="sample" @click="fitDt"><span>時間刻みを調整</span> → {{Math.floor(grid.limit*1e5)/1e5}} ps</button>
   <p v-if="grid.steps>1000000" class="warn">100 万ステップを超えるため、計算に時間がかかります。途中で停止して保存できます。</p>
   <p v-if="error" role="alert">{{error}}</p>
   <div class="legend">
    <b>色で示す成分</b>
    <div class="switch"><button v-for="(name,i) in names" :key="i" :aria-pressed="component===i" @click="component=i">{{name}}</button></div>
    <label class="arrow"><input type="checkbox" v-model="arrows">面内の矢印</label>
   </div>
   <canvas ref="canvas" aria-label="磁化分布" :aria-description="names[component]"/>
   <div class="legend"><span>−1</span><i/><span>+1</span><b>{{names[component]}}</b>　右 +x ／ 上 +y</div>
   <template v-if="current">
    <div class="run" data-playback>
     <button :disabled="busy||frames.length<2" @click="play">{{playing?'一時停止':'再生'}}</button>
     <input v-model.number="idx" type="range" min="0" :max="frames.length-1" aria-label="表示時刻" :disabled="busy" @input="pause">
    </div>
    <p class="reading">{{current.step}} / {{grid.steps}} ステップ　{{fmt(current.time)}} ps</p>
    <p><span>平均磁化 / Mₛ</span>　{{current.avg.map(fmt).join(' , ')}}</p>
    <p><span>エネルギー密度</span>　{{fmt(current.E/1000)}} kJ/m³</p>
    <details class="fold"><summary>磁場・トルクと磁壁の運動</summary>
    <p v-if="p.zeeman">μ₀Hₓ = {{fmt(current.hx)}} mT<span v-if="p.hy">　μ₀Hᵧ = {{p.hy}} mT</span><span v-if="p.hz">　μ₀H𝓏 = {{p.hz}} mT</span></p>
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
    <div v-if="frames.length>1" v-show="view==='energy'">
    <MagnetSweep ref="energyPlot" :rows="sweep" :series="series" :index="idx" kind="energy"
     :duration="grid.steps*grid.dt" :steps="grid.steps" :axis="axis" @seek="seek" :flip-time="flip===null?null:flip*grid.dt" title="エネルギー密度の時間変化" unit="J/m³"/>
    <MagnetSave plot="energy-time" label="エネルギー密度の時間変化" :png="!!energyPlot?.svg" :disabled="!!saving" @save="save"/>
    </div>
    <template v-if="canSweep">
     <p v-if="fieldViews.includes(view)" class="hint">実線は増磁、破線は減磁、● は表示中の時刻です。<span v-if="complete">{{drive==='sinc'?'単発パルスへの応答です。':'初期状態からの第 1 周期を示します。'}}</span></p>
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
     <button :disabled="!!saving" @click="save('magnetization','csv')">磁化分布CSV</button>
     <button :disabled="!!saving" @click="save('magnetization','png')">磁化分布PNG</button>
     <button :disabled="!!saving" @click="save('trajectory','csv')">時系列CSV</button>
     <button :disabled="!!saving" @click="save('all','zip')">一括ダウンロード（ZIP）</button>
    </div>
    <p v-if="!complete" class="warn">{{busy?'計算中':'計算未完了'}}　{{fmt(frames.at(-1).time)}} ps までのデータを保存します。</p>
    <p class="hint">CSV は計算した全項、PNG は表示中の曲線を保存します。ZIP には計算条件と全保存時刻の磁化分布も含まれます。</p>
   </details>
    <p v-if="saving" role="status">保存中　{{saving}} <button class="sample" @click="cancelExport">中止</button></p>
    <p v-if="saveError" role="alert">{{saveError}}</p>
   </template>
  </template>
  <template #notes>
   <details class="fold notes"><summary>LLG方程式・計算例と適用範囲</summary><div class="vp-doc"><slot/></div></details>
  </template>
 </LabPanel>
 <Teleport v-if="chatEnabled&&mode==='single'" to="body">
  <button v-show="!chatOpen" ref="chatButton" type="button" class="magnet-chat-launch"
    aria-label="Bussei.jpに質問する / Ask Bussei.jp" aria-haspopup="dialog" @click="chatOpen=true">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="21" height="21" aria-hidden="true">
    <path d="M7 18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-6l-6 4zM7 9h10M7 13h6"/>
   </svg>質問する
  </button>
  <MagnetChat v-if="chatOpen" :params="p" :busy="busy" :revision="revision" :has-results="!!frames.length"
    :can-undo="!!previousRun" :commit="commitChat" @close="closeChat"/>
 </Teleport>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./simulation-ui.css"></style>
<style scoped>
.mesh{margin:0}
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
