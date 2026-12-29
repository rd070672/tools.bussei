<script setup>
import ResultViews from '../ResultViews.vue'
import {computed,ref,markRaw,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import {viewerSources} from '../structure-transfer.mjs'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import {openTrajectory} from '../trajectory-transfer.mjs'
import XYZCell from '../XYZCell.vue'
import Atoms from './Atoms.vue'
import FilmRelax from './FilmRelax.vue'
import Plot from './Plot.vue'
import {beadDefaults,architectures,beadFields,beadLimits,beadNames,lengths,chainCounts,kg} from './coarse.mjs'
import {modes as atomicModes,materials,potentials,defaults,collisionExample,choices,ensembles,limits,options,controls,cycle,isBulk,layerSpacing,contactGap,minimumGap,snapshotStride,adjustable,ionic,validate,ratio} from './presets.mjs'
import {minimumCount} from './structure.mjs'
import {loadEam,needsEam,tables,eamTable} from './eam.mjs'
import Compare from './Compare.vue'
import {model as dpaModel} from './dpa.mjs'
import {simulation} from './engine.mjs'
import {name as atomicName,potentialCurve,radial,speedDistribution,extendedRdf} from './observables.mjs'
import {beadDump,inspection,xyz,dump,canExportInput,lammps,eamFile,download} from './outputs.mjs'
import {decks,deck} from './decks.mjs'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from '../simulation-files.mjs'

const modes={...atomicModes,cg:['粗視化MD']}
const modeDefaults=key=>key==='cg'?beadDefaults():defaults(key)
const draft=ref(defaults()),p=shallowRef({...draft.value}),keys=Object.keys(modes),active=ref('motion')
const cg=computed(()=>p.value.mode==='cg')
const bulk=computed(()=>cg.value||isBulk(p.value.mode))
const name=(key,dim)=>cg.value?beadNames[key]:atomicName(key,dim)
const timeUnit=computed(()=>cg.value?'τ':'ps')
const lengthUnit=computed(()=>cg.value?'σ':'Å')
const exercise=ref('graphene'),selected=computed(()=>decks[exercise.value])
const incoming=ref('')
const pendingXYZ=shallowRef(null),readError=ref(''),loading=ref(false)
function cancelFile(){pendingXYZ.value=null;readError.value=''}
const fields=computed(()=>controls(draft.value).filter(k=>!['offsetY','velocityY'].includes(k)&&(!draft.value.viewerCell||!['dim','structure','count','spacing'].includes(k)))),mat=computed(()=>materials[p.value.material])
const interfaceGap=computed({
 get:()=>draft.value.gap??Number(layerSpacing(draft.value.dim).toFixed(8)),
 set:value=>{draft.value.gap=value}
})
const countMin=computed(()=>minimumCount(draft.value))
const ml=computed(()=>draft.value.potential==='dpa')
const hasCurve=computed(()=>adjustable(p.value.potential)||ionic(p.value.potential))
const pairNames=computed(()=>{
 const [a,b]=mat.value.species
 if(ionic(p.value.potential))return [a+'–'+a,a+'–'+b,b+'–'+b]
 return mat.value.frac?['AA','AB','BB']:[]
})
function setPotential(key){
 const a=draft.value
 a.potential=key
 if(!a.viewerCell&&a.count<minimumCount(a))a.count=Math.max(minimumCount(a),defaults(a.mode,a.material).count)
}
const fetching=ref(false),tableError=ref('')
async function importEam(e){
 const file=e.target.files[0],a=draft.value
 e.target.value=''
 if(!file)return
 tableError.value=''
 try{
  if(file.size>12*1024*1024)throw Error('EAM ファイルは 12 MB 以下にしてください。')
  const eamInput=markRaw({name:file.name,text:await file.text()})
  if(a!==draft.value)return
  eamTable({...a,potential:'customEam',eamInput},materials[a.material].species)
  a.eamInput=eamInput
  setPotential('customEam')
 }catch(err){tableError.value=err.message}
}
const examples=[
 {ids:['Si','C','Ge'],model:'tersoff',task:'同じ結合モデルで、動径分布の第1ピークの位置を比較してください。'},
 {ids:['SiC','SiGe'],task:'初期構造を元素別に表示し、規則配置とランダム配置の違いを確認してください。'},
 {ids:['Cu','Fe'],task:'初期構造を軌跡解析に渡し、第1近接の配位数を比較してください。'},
 {ids:['NaCl','KCl'],task:'異種イオン対を選び、ポテンシャルが最小になる距離と結晶中の最近接距離を比べてください。'},
 {ids:['MgO'],task:'形式電荷と部分電荷の設定で、初期圧力と500ステップ後の圧力を比較してください。'},
 {ids:['Al','Ag','Au'],task:'EAM で格子定数と体積弾性率を求め、格子定数が近い金属の圧縮しやすさを比較してください。'},
 {ids:['NiAl','CuZr'],task:'B2 構造で異種原子の第1近接距離を比較してください。'},
 {ids:['SiO2'],task:'軌跡解析で Si の周囲 2.0 Å 以内にある O の数を調べてください。'}
]
const processes=[
 ['Al','Al の加熱・冷却',{schedule:'ramp',spacing:1.05,hot:2000},'高温保持の前後で動径分布の長距離秩序を比較してください。'],
 ['CuNi','Cu/Ni 拡散対',{arrangement:'layers',spacing:1.06,initial:2800,target:2800},'同種近接対の割合を、同じ温度のランダム固溶体と比較してください。'],
 ['CuZr','CuZr の急冷',{schedule:'ramp',spacing:1.07,initial:3500,hot:3500,hold:50,cooling:50},'急冷前後の動径分布と平均二乗変位から、結晶秩序と原子の移動を調べてください。'],
 ['Al','Al の単空孔',{count:255},'255 原子で空孔数を確認し、256 原子に戻して物性比較から空孔形成エネルギーを求めてください。']
]
function processExample([id,,conditions]){
 stop();cancelFile();incoming.value=''
 draft.value={...defaults('motion',id),...conditions}
}
function example(id,model){
 stop();cancelFile();incoming.value=''
 const next=defaults('motion',id)
 draft.value={...next,potential:model??next.potential,steps:500,dt:.5,tau:20}
}
function shortRun(){
 const a=draft.value
 if(!a.viewerCell){
  a.structure=materials[a.material].structure??'close'
  a.count=minimumCount(a)
 }
 a.steps=5
 a.dt=1
}
const targetNames={NVE:'NVE',NVT:'NVT · Langevin',NPT:'NPT · Langevin + MC'}
const hints={
 motion:'温度履歴と材料系を選び、融解・凝固、拡散や急冷後の構造を調べます。',
 crack:'左端に切欠きを設け、下端を固定して上端を引き上げます。き裂の開口と反力の変化を比べます。',
 strain:'左端を固定し、右端に変位を与えます。ひずみと端部の反力から公称応力を調べます。',
 boundary:'二つの結晶を逆方向に回転させて接合します。方位差による粒界構造の変化を観察します。',
 nano:'自由表面を持つ粒子を加熱します。2粒子の接触部がどのようにつながるか観察します。',
 film:'基板に向けて原子を一度に入射させ、付着と跳ね返りを比較します。',
 friction:'下側の支持層を固定し、上側の支持層を横に動かします。界面付近の原子は自由に変形します。'
}
const frames=shallowRef([]),meta=shallowRef(null),pos=ref(0),busy=ref(false),playing=ref(false),error=ref('')
const metric=ref('temperature'),which=ref(0),scene=ref(),reference=shallowRef()
const frame=computed(()=>frames.value[pos.value])
const metrics=computed(()=>Object.keys(frame.value?.stats||{}))
const main=computed(()=>cg.value?['temperature','rg','end',p.value.architecture==='homo'?'bond':'unlike']:['temperature',...(p.value.mode==='film'?['substrate']:[]),bulk.value?'pressure':'potential','msd',metric.value].filter((s,i,a)=>a.indexOf(s)===i))
const byStep=ref(false),showOverlay=ref(true)
const abscissa=row=>byStep.value?row.step:row.time
function seek(i){
 if(busy.value)return
 clearInterval(timer);playing.value=false;pos.value=i
}
const data=computed(()=>frames.value.map(row=>[abscissa(row),row.stats[metric.value]]))
const compare=computed(()=>reference.value?.mode===p.value.mode&&reference.value.dim===p.value.dim&&reference.value.rows[0].stats[metric.value]!=null?reference.value.rows.map(row=>[abscissa(row),row.stats[metric.value]]):null)
const overlay=computed(()=>showOverlay.value?available.value:null)
const available=computed(()=>compare.value||(metric.value===(p.value.mode==='film'?'substrate':'temperature')&&frame.value.stats.target!=null?frames.value.map(row=>[abscissa(row),row.stats.target]):null))
const rdf=computed(()=>radial(frame.value,meta.value,p.value))
const speeds=computed(()=>speedDistribution(frame.value,p.value,meta.value))
const curve=computed(()=>potentialCurve(p.value,which.value))
const fmt=v=>Number(v.toPrecision(5))
const pressureLabel=computed(()=>draft.value.dim===2?'目標圧力 (N/m)':limits.pressure[0])
const dynamic=computed(()=>cycle(draft.value))
const averages=computed(()=>{
 const last=frames.value.slice(Math.ceil(frames.value.length/2))
 const mean=k=>fmt(last.reduce((sum,f)=>sum+f.stats[k],0)/last.length)
 return last.length?{T:mean('temperature'),P:bulk.value?mean('pressure'):null}:null
})
function lattice(){
 const a=draft.value
 if(a.dim===2&&a.structure==='bcc')a.structure='close'
}
const urlMode=()=>new URL(location.href).searchParams.get('mode')
let worker,timer
function stop(){
 clearInterval(timer);playing.value=false
 worker?.terminate();worker=null;busy.value=false
}
const dirty=computed(()=>Object.keys({...draft.value,...p.value}).some(k=>draft.value[k]!==p.value[k]))
const state=computed(()=>{
 if(busy.value)return '計算中'
 if(!frame.value)return '計算待ち'
 if(frames.value.length<2)return '初期構造'
 return frames.value.at(-1).step===p.value.steps?'計算完了':'途中結果'
})
const saved=ref(),saveOpen=ref(false),progress=ref(0)
const stride=computed(()=>meta.value?snapshotStride(meta.value.types.length,p.value.steps):1)
const verticalRange=shallowRef(null)
function preview(commit=false){
 stop();error.value='';verticalRange.value=null
 try{
  const next={...draft.value}
  if(ml.value){
   validate(next)
   if(!next.viewerCell&&next.count<countMin.value)throw Error('周期境界に必要な最小原子数'+': '+countMin.value)
   if(commit||frames.value.length<2){
    p.value=next;frames.value=[];meta.value=null;pos.value=0;which.value=0;metric.value='temperature'
   }
   return true
  }
  const model=simulation({...next})
  if(next.mode==='friction')verticalRange.value={min:Math.ceil(model.meta.minOffsetY*100)/100,compressed:model.meta.compressed}
  if(!commit&&frames.value.length>1)return
  const first=model.frame()
  p.value=next
  pos.value=0;which.value=0
  meta.value=model.meta
  frames.value=[first]
  metric.value=({cg:'rg',strain:'stress',crack:'advance',boundary:'potential',nano:'potential',film:'substrate',friction:next.velocityY||next.offsetY?'normalForce':'force'})[next.mode]||'temperature'
 }catch(e){
  if(frames.value.length<2){frames.value=[];meta.value=null}
  error.value=e.message
  return false
 }
 return true
}
watch(draft,async (a,prev,onCleanup)=>{
 let stale=false
 onCleanup(()=>{stale=true})
 fetching.value=needsEam(a)
 if(a!==prev)tableError.value=''
 if(fetching.value){
  stop()
  try{await loadEam(a)}
  catch(e){if(!stale)error.value=e.message;return}
  finally{if(!stale)fetching.value=false}
 }
 if(!stale)preview()
},{deep:true,immediate:true})
function change(key){
 if(key===active.value)return
 stop();cancelFile();incoming.value='';active.value=key
 if(draft.value.mode==='cg'||key==='cg'){
  frames.value=[];meta.value=null;pos.value=0
 }
 if(draft.value.mode!==key)draft.value=modeDefaults(key)
 if(typeof window!=='undefined'&&urlMode()!==key){
  const url=new URL(location.href)
  url.searchParams.set('mode',key)
  url.hash=''
  window.history.replaceState(window.history.state,'',url)
 }
}
async function importCell(text,parameters,name){
 const {viewerInput}=await import('./viewer.mjs')
 const data=viewerInput(text,parameters)
 cancelFile()
 if(data.motion){
  markRaw(data.motion.viewerCell)
  incoming.value=''
  draft.value=data.motion
 }else{
  if(name)data.source=name+' · '+data.source
  await openTrajectory(data)
 }
}
async function readStructure(file,parameters){
 if(!file||loading.value)return
 loading.value=true
 if(parameters===undefined)cancelFile()
 try{
  if(file.size>5*1024*1024)throw Error('ファイルサイズは 5 MB 以下にしてください。')
  await importCell(await file.text(),parameters,file.name)
 }catch(e){
  if(e.code==='xyz-cell')pendingXYZ.value=file
  readError.value=e.message==='structure'?'全占有の構造を10,000原子以内で指定してください。':e.message
 }finally{loading.value=false}
}
function chooseFile(e){
 const file=e.target.files[0]
 e.target.value=''
 readStructure(file)
}
onMounted(async()=>{
 if(viewerSources.includes(new URL(location.href).searchParams.get('from'))){
  incoming.value='loading'
  try{
   const text=sessionStorage.getItem('bussei:md:input')
   sessionStorage.removeItem('bussei:md:input')
   if(!text)throw Error()
   await importCell(text)
  }catch{incoming.value='error'}
  return
 }
 const key=urlMode()
 if(key==='analysis')return location.replace(location.pathname.replace(/md\/?$/, 'trajectory'))
 if(Object.hasOwn(modes,key))change(key)
 else if(key==='melt'||key==='glass'){
  draft.value=defaults('motion',key==='glass'?'KA':'Ar')
  draft.value.schedule='ramp'
  if(key==='glass')draft.value.initial=draft.value.hot
 }else if(key==='diffusion')draft.value.initial=draft.value.target=Math.round(draft.value.hot*.84)
})
onBeforeUnmount(stop)
function loadCollision(){
 stop()
 draft.value=collisionExample(draft.value.surface)
}
function reset(){
 stop();frames.value=[];cancelFile()
 incoming.value=''
 draft.value=modeDefaults(active.value);reference.value=null
}
function run(){
 if(incoming.value||readError.value||loading.value||!preview(true))return
 const w=new Worker(new URL('./md.worker.mjs',import.meta.url),{type:'module'})
 worker=w;progress.value=0;busy.value=true
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.error){error.value=data.error;stop();return}
  if(data.meta){meta.value=data.meta;delete data.meta}
  progress.value=data.progress??data.step
  if(data.progress!=null)return
  frames.value=[...frames.value,data];pos.value=frames.value.length-1
  if(data.step===p.value.steps)stop()
 }
 w.onerror=()=>{if(worker===w){error.value='計算できません。ページを再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
}
function replay(){
 if(playing.value)return stop()
 if(pos.value===frames.value.length-1)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value>=frames.value.length-1)stop()},90)
}
function retain(){
 showOverlay.value=true
 reference.value={mode:p.value.mode,dim:p.value.dim,label:cg.value?[architectures[p.value.architecture],p.value.chains+' × '+p.value.length,'κ='+p.value.bend,'ρ*='+p.value.density,'AB='+p.value.ab,'T*='+(p.value.ensemble==='NVE'?p.value.initial:p.value.target)].join(' · '):p.value.material+' / '+p.value.potential+' / '+p.value.ensemble+' / '+(p.value.ensemble==='NVE'?p.value.initial:p.value.target)+' K',
  rows:frames.value.map(({time,step,stats})=>({time,step,stats}))}
}
async function inspect(extract=false){
 const content=inspection(p.value,meta.value,frames.value,pos.value)
 content.extract=extract
 try{await openTrajectory(content)}catch{error.value='軌跡を渡せませんでした。XYZを保存し、原子構造・軌跡データ解析で開いてください。'}
}
const timePlot=ref(null),pairPlot=ref(null),speedPlot=ref(null),potentialPlot=ref(null),relaxation=ref(null)
const files=computed(()=>{
 const par=p.value,m=meta.value,rows=frames.value,now=frame.value,keys=metrics.value
 const graph=(id,label,plot,title,referenceLabel)=>plotFile(id+'.png',label+' PNG',()=>plot.value.svg,title,
  referenceLabel?[{label:'計算値',color:'#2978ac'},{label:referenceLabel,color:'#e98c36',dash:[6,3]}]:[])
 if(par.mode==='cg')return [
  file('cg.png','ビーズ配置 PNG',()=>canvasPng(scene.value.canvas)),
  file('cg.csv','時系列 CSV',()=>[['step','time_tau',...keys],...rows.map(f=>[f.step,f.time,...keys.map(k=>f.stats[k])])]),
  graph('time','時間変化',timePlot,name(metric.value,3),compare.value&&overlay.value?reference.value.label:overlay.value?'目標温度':''),
  file('cg-rdf.csv','距離分布 CSV',()=>[['r_sigma','g_r'],...rdf.value]),
  file('cg.dump','LAMMPS dump',()=>beadDump(par,m,rows)),
  file('in.chains','in.chains',()=>deck('chains',{p:par,types:m.types,first:rows[0]})),
  jsonFile('cg.json','条件 JSON',()=>({...par,...kg,units:'lj',lastStep:rows.at(-1).step}))
 ]
 const result=[
  file('md-'+par.mode+'-'+now.step+'.png','原子配置 PNG',()=>canvasPng(scene.value.canvas)),
  file('md-'+par.mode+'.csv','時系列 CSV',()=>[['step','time_ps',...keys],...rows.map(f=>[f.step,f.time,...keys.map(k=>f.stats[k])])]),
  graph('time','時間変化',timePlot,name(metric.value,par.dim),compare.value&&overlay.value?reference.value.label:overlay.value?'目標温度':''),
  file('atoms.csv','表示時点の原子 CSV',()=>[['step','id','element','x_A','y_A','z_A','vx_A_fs','vy_A_fs','vz_A_fs','speed_m_s','displacement_A','potential_eV'],
   ...Array.from(m.types,(t,i)=>[now.step,i+1,mat.value.species[t],...now.r.slice(i*3,i*3+3),...now.velocities.slice(i*3,i*3+3),now.speed[i],now.disp[i],now.atomEnergy[i]])]),
  file('trajectory.xyz','軌跡 XYZ',()=>xyz(par,m,rows)),
  jsonFile('settings.json','条件 JSON',()=>par.mode==='friction'?{...par,gap:contactGap(par),leftShift:m.leftShift}:par.potential==='dpa'?{...par,model:dpaModel}:par),
  jsonFile('view.json','表示条件 JSON',()=>({step:now.step,lastStep:rows.at(-1).step,metric:metric.value,pair:which.value,reference:reference.value?.label}))
 ]
 if(overlay.value)result.push(file('reference.csv','比較曲線 CSV',()=>[[byStep.value?'step':'time_ps',metric.value],...overlay.value]))
 if(['strain','crack'].includes(par.mode)){
  result.push(file('stress-strain.csv','応力–ひずみ CSV',()=>[[name('strain',par.dim),name('stress',par.dim)],...rows.map(f=>[f.stats.strain,f.stats.stress])]),
   graph('stress-strain','応力–ひずみ',pairPlot,name('stress',par.dim)))
 }else{
  result.push(file('md-radial.csv','距離分布 CSV',()=>[['r_A',bulk.value?'g_r':'pairs'],...rdf.value]),
   graph('md-radial','距離分布',pairPlot,bulk.value?'動径分布関数 g(r)':'距離別の原子対数'))
 }
 if(bulk.value)result.push(file('speed.csv','速さの分布 CSV',()=>[['speed_m_s','observed_pct','maxwell_boltzmann_pct'],...speeds.value.rows.map((v,i)=>[...v,speeds.value.theory[i][1]])]),
  graph('speed','速さの分布',speedPlot,'速さの分布 (%)','Maxwell–Boltzmann 分布'))
 if(hasCurve.value)result.push(file('potential.csv','ポテンシャル CSV',()=>[['r_A','potential_eV'],...curve.value]),
  graph('potential','ポテンシャル',potentialPlot,'原子対ポテンシャル (eV)'))
 if(par.dim===3&&bulk.value)result.push(file('trajectory.dump','LAMMPS dump',()=>dump(m,rows)))
 if(canExportInput(par,m))for(const key of ['input','data']){
  const filename=key==='data'?'structure.data':'in.lammps'
  result.push(file(filename,filename,()=>lammps(par,m,rows[0])[key]))
 }
 if(canExportInput(par,m)&&eamFile(par)){
  const filename=eamFile(par)
  result.push(file(filename,filename,async()=>{
   if(par.potential==='customEam')return par.eamInput.text
   const response=await fetch('/tools/eam/'+filename)
   if(!response.ok)throw Error('EAM の係数を取得できません。')
   return response.text()
  }))
 }
 const relaxed=relaxation.value?.result
 if(relaxed)result.push(file('relaxed.xyz','',()=>xyz(par,m,[relaxed.after])),
  file('relaxation.csv','',()=>[['iteration','potential_eV','max_force_eV_per_A'],...relaxed.trace]))
 return result
})
</script>
<template>
 <div class="physics-tool md">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>分子動力学（MD）シミュレーション</h1>
   <p class="tool-desc">原子や高分子鎖の運動を計算し、構造・温度・圧力の変化を追います。古典ポテンシャルはブラウザ内で、汎用MLの推論は同じPCのPythonで実行します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset" hide-sources/>
   <p class="transfer">記録済みの XYZ・LAMMPS dump は <a href="/tools/trajectory">原子構造・軌跡データ解析 →</a> で開けます。</p>
   <p v-if="incoming==='error'" role="alert">構造を読み込めませんでした。送信元からもう一度送るか、ファイルを選択してください。<button class="link" @click="reset">初期材料に戻す</button></p>
   <div data-conditions data-settings-version="2" :data-private-input="draft.viewerCell||draft.eamInput||incoming||readError?'true':null">
    <select class="hidden" tabindex="-1" aria-hidden="true" aria-label="モデル" :value="active" @change="change($event.target.value)">
     <option v-for="(item,k) in modes" :value="k" :key="k">{{item[0]}}</option>
    </select>
    <h2 class="tool-heading">モデルを選択</h2>
     <div class="modes">
      <button v-for="k in keys" :key="k" :aria-pressed="active===k" :disabled="loading||incoming==='loading'" @click="change(k)">{{modes[k][0]}}</button>
     </div>
     <div class="run-panel" data-playback>
      <strong>{{incoming==='loading'?'構造を読込中':incoming||readError?'構造を確認':draft.material+' · '+(dirty?'条件変更済み・再計算待ち':state)}}<span v-if="busy">　{{progress}} / {{p.steps}}</span></strong>
      <button class="action" v-if="busy" @click="stop">停止</button>
      <button data-bs-run class="action run" v-else :disabled="(!frame&&!ml)||fetching||loading||!!readError||!!incoming" @click="run">{{fetching?'係数を読込中':'計算開始'}}</button>
      <button class="action" v-if="saved&&!incoming" @click="saved.open=true;saved.scrollIntoView({block:'start'})">保存へ</button>
     </div>
     <div class="workbench">
      <fieldset v-if="active==='cg'" class="editor">
       <div class="bar"><h2>粗視化MD</h2><button class="link" @click="reset">初期値に戻す</button></div>
       <p class="intro">複数の原子を代表するビーズをつなぎ、高分子鎖の広がりと混合を調べます。</p>
       <p class="hint">Kremer–Grest · FENE + WCA · 3D · LJ 換算単位</p>
       <div class="fields">
        <label class="wide">鎖の構成<select v-model="draft.architecture" name="architecture">
         <option v-for="(s,k) in architectures" :key="k" :value="k">{{s}}</option>
        </select></label>
        <label>鎖あたりのビーズ数<select v-model="draft.length" name="length"><option v-for="n in lengths" :key="n" :value="n">{{n}}</option></select></label>
        <label>鎖の本数<select v-model="draft.chains" name="chains"><option v-for="n in chainCounts" :key="n" :value="n">{{n}}</option></select></label>
        <label class="wide">アンサンブル・熱浴<select name="ensemble" v-model="draft.ensemble"><option v-for="k in ['NVT','NVE']" :key="k" :value="k">{{targetNames[k]}}</option></select></label>
        <label v-for="k in beadFields(draft)" :key="k">{{beadLimits[k][0]}}
         <input type="number" :name="k" v-model.number="draft[k]" :min="beadLimits[k][1]" :max="beadLimits[k][2]" :step="beadLimits[k][3]">
        </label>
       </div>
       <p class="hint">{{draft.length*draft.chains}} beads · K* = 30 · R₀ = 1.5 σ · Δt ≤ 0.005 τ</p>
       <p class="hint" v-if="draft.architecture==='blend'">A 鎖と B 鎖を同数配置します。</p>
       <p class="hint" v-if="draft.architecture==='block'">各鎖の前半が A、後半が B です。</p>
       <p class="hint">初期配置は規則的です。鎖の緩和を確認してから統計量を比較してください。</p>
       <details class="examples">
        <summary>高分子の例題</summary>
        <div><button @click="draft=beadDefaults()">柔軟鎖</button><button @click="draft={...beadDefaults(),bend:5}">半剛直鎖</button>
         <p class="hint">曲げ剛性を変え、慣性半径と末端間距離の時系列を重ねてください。</p></div>
        <div><button v-for="key in ['blend','block']" :key="key" @click="draft={...beadDefaults(),architecture:key}">{{architectures[key]}}</button>
         <p class="hint">A/B 比を同じにして、別の鎖に属する異種ビーズの接触数を比べてください。</p></div>
       </details>
      </fieldset>
      <fieldset v-else class="editor" :disabled="incoming==='loading'">
       <div class="bar"><h2>{{modes[draft.mode][0]}}</h2><button class="link" @click="reset">初期値に戻す</button></div>
       <p class="intro">{{hints[draft.mode]}}</p>
       <details v-if="active==='motion'" class="examples">
        <summary>材料を比較する例題</summary>
        <p class="hint">材料を選ぶと 300 K、NVT、0.5 fs、500 ステップの条件を設定します。</p>
        <div v-for="item in examples" :key="item.ids[0]">
         <button v-for="id in item.ids" :key="id" :disabled="loading||busy" @click="example(id,item.model)">{{id}}</button>
         <p class="hint">{{item.task}}</p>
        </div>
       </details>
       <details v-if="active==='motion'" class="examples">
        <summary>熱処理・拡散・欠陥の例題</summary>
        <div v-for="item in processes" :key="item[1]">
         <button :disabled="loading||busy" @click="processExample(item)">{{item[1]}}</button>
         <p class="hint">{{item[3]}}</p>
        </div>
       </details>
       <details v-if="active==='motion'" class="structure-reader" :open="!!readError">
        <summary id="structure-file-label">入力ファイルを選ぶ<span class="file-formats">（CIF / POSCAR / CONTCAR / XYZ など）</span></summary>
        <p class="hint">材料欄の実元素系は直交セルで計算できます。二元素系は原子数比 1 対 1、SiO₂ は 1 対 2 に対応します。その他の結晶は座標を解析します。</p>
        <input type="file" aria-labelledby="structure-file-label" :disabled="busy||loading" @change="chooseFile">
        <XYZCell v-if="pendingXYZ" :file="pendingXYZ" @apply="readStructure"/>
        <p v-if="readError" class="problem" role="alert">{{readError}} <button class="link" @click="cancelFile">前の構造に戻す</button></p>
       </details>
       <p v-if="draft.viewerCell" class="intro">入力構造を周期複製しました。材料系の変更や初期化で通常の格子に戻ります。<br>{{draft.viewerCell.repeats.join(' × ')}} · {{draft.count}} atoms</p>
       <div class="fields">
        <label class="wide">材料系
         <select name="material" :value="draft.material" @change="cancelFile();draft=defaults(draft.mode,$event.target.value)">
          <option v-for="id in modes[draft.mode][1]" :key="id" :value="id">{{materials[id].name}}</option>
         </select>
        </label>
        <label class="wide">原子間ポテンシャル<select name="potential" :value="draft.potential" @change="setPotential($event.target.value)"><option v-for="k in choices(draft.material,draft.mode,draft.dim,draft.eamInput)" :value="k" :key="k">{{potentials[k]}}</option></select></label>
        <label class="wide">アンサンブル・熱浴<select name="ensemble" v-model="draft.ensemble"><option v-for="k in ensembles(draft.mode)" :key="k" :value="k">{{!isBulk(draft.mode)&&k==='NVE'?'熱浴なし':!isBulk(draft.mode)&&k==='NVT'?'Langevin 熱浴':targetNames[k]}}</option></select></label>
       </div>
       <details v-if="active==='motion'&&draft.dim===3&&tables[draft.material]" class="structure-reader">
        <summary>EAM 係数の確認・変更</summary>
        <p class="hint"><a :href="'/tools/eam/'+tables[draft.material][0]" download>{{tables[draft.material][0]}}</a> · <a href="/tools/eam/README.txt">出典</a></p>
        <p class="hint">metal 単位の .eam / .eam.alloy / .eam.fs に対応します。原子質量と初期格子は材料欄の値を使います。読み込んだ表は条件 JSON に含まれます。</p>
        <input type="file" aria-label="EAM" :disabled="busy||loading" @change="importEam">
        <p v-if="draft.eamInput">{{draft.eamInput.name}}</p>
        <p v-if="tableError" class="problem" role="alert">{{tableError}}</p>
       </details>
       <p v-if="draft.potential==='gupta'" class="hint">周囲の金属原子の数と距離によって凝集エネルギーが変わります。</p>
       <p v-if="draft.potential==='sw'" class="hint">Si の四面体配位を安定化する三体項を含みます。結合角の基準は約 109.47° です。</p>
       <p v-if="draft.potential==='fs'" class="hint">体心立方の鉄を想定した多体モデルです。スピンや磁気転移は扱いません。</p>
       <p v-if="draft.potential==='tersoff'" class="hint">周囲の原子数と結合角に応じて結合の強さが変わります。</p>
       <p v-if="draft.material==='SiGe'&&!draft.viewerCell" class="hint">ダイヤモンド格子の半数を Ge に置換します。乱数シードで配置を変えられます。</p>
       <p v-if="draft.potential==='bks'" class="hint">Si (+2.4e) と O (−1.2e) を 1 対 2 で配置します。</p>
       <p v-if="ionic(draft.potential)" class="hint">静電相互作用は減衰シフト力法（DSF）で近似します。</p>
       <div v-if="ml" class="ml hint">
        <b>DPA-4.1-Max-OAM-PFT · 3D</b>
        <p><a href="/tools/md_dpa.py" download>md_dpa.py を保存</a>し、保存先で <code>uv run md_dpa.py</code> を実行します。初回は環境と重み（約396 MB）を取得します。</p>
        <p>ready 表示後に計算を開始し、ローカル接続を許可してください。各ステップで元素・座標・セルを同じPCの 127.0.0.1 に渡します。GPUを推奨します。</p>
        <button class="link" @click="shortRun">動作確認用の短い計算に設定（5ステップ）</button>
       </div>
       <p v-else-if="draft.mode==='motion'&&!materials[draft.material].frac" class="hint">3D の実元素系では汎用MLも選べます。</p>
       <div v-if="draft.mode==='friction'" class="contact">
        <b>接触面の形状</b>
        <div data-share-switch role="group" aria-label="接触面の形状">
         <button :aria-pressed="draft.surface==='flat'" @click="draft.surface='flat'">平坦面</button>
         <button :aria-pressed="draft.surface==='rough'" @click="draft.surface='rough'">両面に凹凸</button>
        </div>
       </div>
       <template v-for="(group,i) in [fields.slice(0,fields.indexOf('seed')),fields.slice(fields.indexOf('seed'))]" :key="i">
        <component :is="i?'details':'div'">
         <summary v-if="i">原子配置・ポテンシャルの詳細</summary>
         <div class="fields">
          <label v-for="k in group" :key="k"><span><span>{{k==='pressure'?pressureLabel:k==='count'&&draft.mode==='film'?'基板原子数':k==='gap'&&draft.mode==='friction'?'基準の層間隔 / 最近接距離':limits[k][0]}}</span>
           <small v-if="k==='count'||k==='incident'||k==='steps'">{{k==='count'?countMin:limits[k][1]}} – {{limits[k][2]}}</small></span>
           <select v-if="options[k]" :name="k" v-model="draft[k]" @change="lattice">
            <option v-for="(s,v) in options[k]" :key="v" :value="k==='dim'?Number(v):v" :disabled="v==='bcc'&&draft.dim===2">{{s}}</option>
           </select>
           <input v-else-if="k==='gap'&&draft.mode==='friction'" name="gap" type="number" v-model.number="interfaceGap" :min="minimumGap(draft.dim)" :max="limits.gap[2]" step="any">
           <input v-else :name="k" type="number" :min="k==='count'?countMin:limits[k][1]" :max="limits[k][2]" :step="k==='count'?ratio(materials[draft.material]):limits[k][3]" v-model.number="draft[k]">
          </label>
         </div>
        </component>
       </template>
       <section v-if="draft.mode==='friction'" class="vertical">
        <div class="bar"><b>上側試料の上下移動</b><button class="link" @click="draft.offsetY=0;draft.velocityY=0;draft.gap=null">上下の設定を戻す</button></div>
        <div class="fields">
         <label v-for="k in ['offsetY','velocityY']" :key="k"><span>{{limits[k][0]}}</span>
          <input type="number" :name="k" v-model.number="draft[k]" :min="limits[k][1]" :max="limits[k][2]" :step="limits[k][3]">
         </label>
        </div>
        <p v-if="verticalRange" class="hint"><span>初期の y ずれの範囲</span>　{{verticalRange.min}} ～ +{{limits.offsetY[2]}} Å</p>
        <p v-if="verticalRange?.compressed" class="hint" role="status">初期の原子間距離が最近接距離の 90% 未満です。強い反発による発熱に注意してください。</p>
        <p class="hint">＋y は上向き、−y は下向きです。初期のずれを基準の層間隔に加えます。速度を負にすると上側が下がり続けます。</p>
        <p v-if="draft.surface==='rough'" class="hint">基準は上下の山頂の層間隔です。自動では原子が重ならないように左右の位置も調整します。</p>
        <button class="link" @click="loadCollision">{{draft.surface==='rough'?'凹凸を横からぶつける例（Cu・192原子）':'上からぶつける例（Cu・192原子）'}}</button>
       </section>
       <p v-if="!dirty&&meta&&stride>Math.ceil(p.steps/100)" class="hint">
        <span>保存間隔（ステップ）</span> {{stride}}　<span>初期状態と最終状態も保存します。</span>
       </p>
       <p class="hint" v-if="!dirty&&meta?.flightSteps>draft.steps"><span>最後の原子が等速で基板に届くまでの目安（ステップ）</span>　{{meta.flightSteps}}</p>
       <p class="hint" v-if="!dirty&&meta?.vacancies"><span>周期セルの空孔数</span>　{{meta.vacancies}} / {{meta.types.length+meta.vacancies}} <span>格子点</span></p>
       <template v-if="draft.mode==='crack'">
        <p class="hint" v-if="adjustable(draft.potential)">中央面は 1 未満で弱くなります。つかみ部は上下両端と自由原子の間だけを強くします（標準 1 倍）。</p>
        <p class="hint" v-if="!dirty&&meta"><span>上端の速度</span> {{fmt(meta.gripSpeed)}} m/s　<span>同じひずみでも試料が長いほど高速になります。ステップ数を増やすと低速になります。</span></p>
       </template>
       <p class="hint" v-if="draft.ensemble==='NVE'">{{isBulk(draft.mode)?'熱浴を使わず、初期速度を初期温度から設定します。':'熱浴なし。外部から仕事が加わる場合はエネルギーが変化します。'}}</p>
       <p class="hint" v-else-if="draft.ensemble==='NPT'">10ステップごとにセルの等方的な伸縮を試みます。瞬間圧力は変動するため、平衡化後の時間平均で比較してください。</p>
       <p class="hint" v-if="dynamic">加熱・保持・冷却の順に温度を制御します。加熱には残りの時間を使います。</p>
       <p class="hint" v-if="draft.potential==='morse'">結合距離と井戸の深さを調整した比較用モデルです。材料ごとの実測値へのフィットは行っていません。</p>
       <p class="hint" v-if="draft.potential==='sc'">Cu・Ni 用の古典MDポテンシャルです。原子対の反発と、周囲の配位に依存する金属の凝集を表します。<br>a = {{materials[draft.material].a}} Å · ε = {{materials[draft.material].e}} eV · n = 9 · m = 6</p>
       <p class="hint" v-if="!dirty&&meta">m<sub>A</sub> = {{mat.mass}} u <span v-if="mat.massB">· m<sub>B</sub> = {{mat.massB}} u</span> · r<sub>cut,max</sub> = {{fmt(meta.cutoff)}} Å</p>
       <p class="hint">材料系を変えると推奨条件に戻ります。再計算すると前の結果が置き換わります。</p>
      </fieldset>
      <section class="answers" id="md-structure" data-playback>
       <div class="bar">
        <h2>{{cg?'ビーズの配置':'原子配置'}}</h2>

       </div>
       <p v-if="error" role="alert" class="problem">{{error}} <button v-if="needsEam(draft)&&!fetching" class="link" @click="draft={...draft}">再試行</button></p>
       <p v-else-if="ml&&!frame" role="status">{{busy?'DPA で初期構造を計算しています。':'計算開始後に初期構造とエネルギーを表示します。'}}</p>
       <p v-if="dirty&&frame" class="problem" role="status">条件を変更しました。再計算まで、図と保存データは前回の条件（{{p.material}} · {{p.steps}} ステップ）です。</p>
       <template v-if="frame&&!incoming">
        <div class="bar meta"><span>{{meta.types.length}} <span>{{cg?'ビーズ':'原子'}}</span> · <span>{{bulk?'周期境界':'自由表面'}}</span></span><span>{{frame.L.slice(0,p.dim).map(x=>x.toFixed(2)).join(' × ')}} {{lengthUnit}}</span></div>
        <div v-if="p.mode==='friction'" class="hint">
         <span>初期のずれ</span>　x = {{fmt(-meta.leftShift*meta.spacing)}} Å　y = {{p.offsetY}} Å
         <br><span>駆動速度</span>　x = {{p.slide}} m/s　y = {{p.velocityY}} m/s
         <span v-if="p.dim===2">　+x →　+y ↑</span>
        </div>
        <Atoms ref="scene" :meta="meta" :p="p" :frame="frame" :history="frames"/>
        <div class="timing">
         <button :disabled="busy||frames.length<2" @click="replay">{{playing?'一時停止':'再生'}}</button>
         <input type="range" min="0" :max="frames.length-1" :disabled="busy||playing" aria-label="表示ステップ" v-model.number="pos">
         <span>{{frame.step}} / {{p.steps}} · {{fmt(frame.time)}} {{timeUnit}}</span>
        </div>
        <div class="metrics">
         <div v-for="k in main" :key="k"><span>{{name(k,p.dim)}}</span><strong>{{fmt(frame.stats[k])}}</strong></div>
        </div>
        <template v-if="p.mode==='crack'">
         <div class="metrics">
          <div v-for="k in ['advance','gripTop','gripBottom']" :key="k"><span>{{name(k,p.dim)}}</span><strong>{{fmt(frame.stats[k])}}</strong></div>
         </div>
         <p class="hint">残存率は、つかみ部と試料をつなぐ初期最近接対のうち、距離が初期間隔の 1.5 倍以内にある割合です。</p>
         <p class="problem" role="status" v-if="Math.min(frame.stats.gripTop,frame.stats.gripBottom)<50">つかみ部で大きなすべりや剥離が生じた可能性があります。原子配置を確認し、負荷速度を下げて比較してください。</p>
        </template>
        <template v-if="p.mode==='friction'">
         <div class="metrics">
          <div v-for="k in ['travel','travelY','upper','lower','slip','normalForce']" :key="k"><span>{{name(k,p.dim)}}</span><strong>{{fmt(frame.stats[k])}}</strong></div>
         </div>
         <p class="hint">表面の平均変位と相対変位は x 方向です。垂直力は上向きが正です。</p>
        </template>
        <p class="hint" v-if="averages&&bulk&&!cg"><span>保存フレーム後半の平均</span>　{{averages.T}} K · {{averages.P}} {{p.dim===2?'N/m':'GPa'}}</p>
        <p v-if="cg" class="hint">ビーズを選ぶと、その鎖の結合を黄色で示します。</p>
        <p v-else class="hint">原子をタップして選択します。3D ではドラッグで回転できます。</p>
       </template>
      </section>
     </div>
   </div>
   <Compare v-if="active==='motion'&&draft.dim===3&&!incoming&&!materials[draft.material].frac" :p="draft" :disabled="busy||loading||fetching"/>
   <details v-if="active==='motion'" class="tool-fold" data-playback>
    <summary>LAMMPS で実行する発展例題</summary>
    <p>初期構造と計算条件を含む独立した入力を保存します。各例題は専用のフォルダで実行してください。</p>
    <div class="deck">
     <select aria-label="LAMMPS" v-model="exercise">
      <option v-for="(item,key) in decks" :key="key" :value="key">{{item[0]}}</option>
     </select>
     <button class="inspect" @click="download('in.'+exercise,deck(exercise))">in.{{exercise}} ↓</button>
    </div>
    <p>LAMMPS · {{selected[1]}}</p>
    <p v-if="selected[2].length">以下の係数ファイルを入力と同じフォルダに置きます。
     <a v-for="f in selected[2]" :key="f" :href="['CuNi.eam.alloy','Fe_mm.eam.fs'].includes(f)?'/tools/eam/'+f:'https://raw.githubusercontent.com/lammps/lammps/stable_22Jul2025_update4/potentials/'+f" target="_blank" rel="noopener">{{f}} ↗　</a>
    </p>
    <p><code>lmp -in in.{{exercise}}</code> · 500 steps → {{exercise}}.dump <span v-if="selected[4]">· {{selected[4]}}</span></p>
    <p v-if="exercise==='chains'">16 ビーズの鎖を25本配置します。長さ・時間・温度は LJ 換算単位です。各鎖の回転半径を比較してください。</p>
    <p v-else-if="exercise==='spin'">Fe の格子とスピンを同時に積分します。交換相互作用と格子の係数を組み合わせた例で、磁気転移温度は評価できません。</p>
    <p v-else-if="exercise==='heat'">速度交換で生じる温度分布を確認します。熱伝導率の評価には定常化と長時間平均が必要です。</p>
    <p v-else-if="exercise==='methane'">反応性モデルで電荷と結合次数を記録します。短時間で反応が起こるとは限りません。</p>
    <p v-else-if="exercise==='indent'">圧子に働く z 方向の力と、表面近傍の原子配置の変化を比較してください。</p>
    <p v-else>初期と最終ステップで近接原子の距離分布を比較してください。</p>
    <a href="/tools/trajectory">原子構造・軌跡データ解析 →</a>
   </details>
   <template v-if="frame&&!incoming">
   <ResultViews :key="p.mode+p.potential" v-slot="{view}" :options="[
    ['time','時間・ステップ変化'],['pair',['strain','crack'].includes(p.mode)?'応力とひずみ':bulk?'動径分布':'原子対数'],
    bulk&&!cg&&['speed','速さの分布'],hasCurve&&['potential','原子対ポテンシャル']]">
    <div class="graphs single-plot">
    <section v-show="view==='time'"><div class="plot-controls">
      <label>評価量<select v-model="metric" name="metric"><option v-for="k in metrics" :value="k" :key="k">{{name(k,p.dim)}}</option></select></label>
     <label>横軸<select v-model="byStep"><option :value="false">{{cg?'時間 (τ)':'時間 (ps)'}}</option><option :value="true">ステップ</option></select></label></div>
     <label v-if="available" class="plot-check"><input type="checkbox" v-model="showOverlay">{{compare?'保持した条件':'目標温度'}}を重ねる</label>
      <Plot ref="timePlot" :points="data" :reference="overlay" :index="pos" :read-only="busy" :axis="byStep?'Step':'t ('+timeUnit+')'" @pick="seek" />
     <p class="hint">ステップ {{frame.step}} · {{fmt(frame.time)}} {{timeUnit}}　{{name(metric,p.dim)}}　{{fmt(frame.stats[metric])}}<span v-if="!busy">　グラフで時刻を選択し、<a href="#md-structure">{{cg?'ビーズの配置':'原子配置を確認'}}</a>できます。</span></p>
      <div class="bar">
       <button :disabled="busy||frames.length<2" @click="retain">比較用に時系列を保持</button>
       <button v-if="reference" @click="reference=null">比較を解除</button>
      </div>
      <small v-if="compare&&overlay">破線は保存した条件 · {{reference.label}}</small>
      <small v-else-if="overlay">破線は目標温度です。</small>
     </section>
     <section v-show="view==='pair'" v-if="p.mode==='strain'||p.mode==='crack'">
      <h3>{{name('stress',p.dim)}}</h3>
      <Plot @pick="seek" ref="pairPlot" :points="frames.map(f=>[f.stats.strain,f.stats.stress])" :index="pos" :read-only="busy" :axis="name('strain',p.dim)"/>
     </section>
    <section v-else v-show="view==='pair'">
      <h3>{{bulk?'動径分布関数 g(r)':'距離別の原子対数'}}</h3>
      <Plot v-if="meta.types.length<=2000||view==='pair'||saveOpen" ref="pairPlot" :points="rdf" :axis="cg?'r (σ)':'r (Å)'"/>
      <small v-if="extendedRdf(frame,meta,p)">小さい周期セルのため、周期像を含めて初期の基準距離の 1.5 倍まで集計します。</small>
     </section>
     <section v-show="view==='speed'" v-if="bulk&&!cg">
      <h3>速さの分布 (%)</h3>
      <Plot ref="speedPlot" :points="speeds.rows" :reference="speeds.theory" axis="v (m/s)"/>
      <small>破線は同じ温度の Maxwell–Boltzmann 分布です。</small>
     </section>
     <section v-show="view==='potential'" v-if="hasCurve">
      <div class="bar"><h3>原子対ポテンシャル (eV)</h3>
       <select aria-label="原子対" v-if="pairNames.length" v-model="which"><option v-for="(ab,i) in pairNames" :key="ab" :value="i">{{ab}}</option></select>
      </div>
      <Plot ref="potentialPlot" :points="curve" axis="r (Å)"/>
     </section>
    </div>
   </ResultViews>
    <FilmRelax ref="relaxation" v-if="p.mode==='film'&&frame&&!busy&&!playing" :p="p" :meta="meta" :frame="frame"/>
   <section v-if="!cg" class="save"><div class="handoff"><h2>表示中の構造を解析</h2>

     <button class="inspect" :disabled="busy" @click="inspect()">計算結果を軌跡解析へ →</button>
     <button v-if="p.dim===3" class="inspect" :disabled="busy" @click="inspect(true)">局所構造を切り出す · DFT / NEB →</button>
   </div></section>
   <details class="tool-fold" ref="saved" @toggle="saveOpen=$event.target.open">
    <summary>結果を保存<small>{{state}} · {{p.material}} · {{frames.at(-1).step}} ステップまで</small></summary>
     <p v-if="dirty" class="problem">変更前の条件とその結果を保存します。</p>
     <p v-if="cg">dump は鎖番号・ビーズ種と連続座標を含みます。in.chains は初期配置と力場を再現します。初速度と熱浴の実装は異なります。<span v-if="p.bend&&Math.min(...frame.L)<6">曲げ項を使う小さなセルでは、LAMMPS 実行前に鎖の本数を増やし、各辺を 6 σ 以上にしてください。</span></p>
     <p v-else>PNG は表示中の配置、CSV は熱力学量と変位、XYZ は全保存時刻の連続座標、JSON は入力条件です。</p>
     <SimulationFiles :name="'md-'+p.mode+'-'+frame.step" :items="files"/>
     <p v-if="canExportInput(p,meta)&&eamFile(p)" class="hint">LAMMPS の MANYBODY を有効にし、in.lammps・structure.data・係数表を同じフォルダに保存してください。</p>
     <p v-else-if="canExportInput(p,meta)" class="hint">LAMMPS では入力と初期構造の両方を保存し、EXTRA-PAIR を有効にしてください。熱浴の実装や乱数列は異なります。</p>
   </details>
   </template>
<details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
   <div class="vp-doc"><slot :mode="active" :p="draft"/></div>
</details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.contact,.vertical{margin:14px 0;font-size:14px}
.contact>div[data-share-switch]{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}
.contact [data-share-switch] button{padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--vp-c-bg-soft)}
.contact button[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
.transfer{font-size:14px;margin-bottom:16px}.transfer a{color:var(--accent);font-weight:600}
.structure-reader{margin:12px 0;overflow-wrap:anywhere}
.structure-reader summary{color:var(--accent);cursor:pointer;font-weight:600}
.structure-reader input[type=file]{max-width:100%;padding:6px}
.hidden{display:none}
fieldset.editor{margin:0;border:0;min-width:0}
.examples{margin:10px 0}.examples>div{padding:8px 0;border-top:1px solid var(--vp-c-divider)}
.examples button{padding:4px 12px;margin-right:6px;color:var(--vp-c-brand-1);border:1px solid var(--vp-c-divider);border-radius:6px}
.examples .hint{margin:6px 0}
.deck{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.deck select{max-width:100%;border:1px solid var(--vp-c-divider);padding:8px;border-radius:6px}
.ml{border-left:3px solid var(--vp-c-brand-1);padding:4px 12px;margin:12px 0;overflow-wrap:anywhere}
.ml p{margin:6px 0}.ml code{user-select:all}.ml a{text-decoration:underline}
.tabs,.modes,.buttons,.timing{display:flex;align-items:stretch;flex-wrap:wrap;gap:7px;margin:10px 0}
.tabs{border-bottom:1px solid var(--line);margin-bottom:16px}
.tabs button{padding:10px 16px;border-bottom:3px solid transparent;font-weight:600;font-size:15px;color:var(--muted)}
.tabs [aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
.modes button,.graphs button,.save button,.timing button{padding:9px 11px;border-radius:8px;font-size:14px;font-weight:600;background:var(--vp-c-brand-soft);color:var(--accent)}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1);flex:1;white-space:normal;line-height:1.45;min-width:104px}
.modes button:hover{color:var(--accent);background:var(--vp-c-brand-soft)}
.modes [aria-pressed=true],.save .inspect{color:white;background:var(--vp-c-brand-3)}
.workbench{margin:20px 0}
.link,summary{color:var(--accent);cursor:pointer;font-size:14px;font-weight:600}
summary{margin:12px 0}.intro,.save p,.meta,.timing{font-size:14px;line-height:1.7}.intro{margin-bottom:16px}
.fields,.graphs,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px}
.fields{margin-bottom:6px}.wide{grid-column:1/-1}
label{display:flex;flex-direction:column;justify-content:flex-end;min-width:0;font-size:14px}
.fields small{display:inline-block;margin-left:5px;font-size:12px;color:var(--muted);line-height:1.3}
label select,label input{margin-top:4px;min-width:0;max-width:100%}.fields label{overflow-wrap:anywhere}.save{scroll-margin-top:76px}.bar{margin-bottom:12px}.timing{align-items:center}
.timing input{min-width:85px;flex:1;padding:0;accent-color:var(--accent)}.metrics>div{padding:8px 0;border-top:1px solid var(--line)}
.metrics span,.graphs small{display:block;font-size:13px;color:var(--muted)}
.metrics strong{font-size:21px;color:var(--accent);font-variant-numeric:tabular-nums}
.graphs{gap:16px;margin:24px 0}
.graphs section,.save{border:1px solid var(--line);border-radius:12px;padding:20px;min-width:0}
.save h2,.graphs h3{font-size:16px;font-weight:650;margin-bottom:8px}
.handoff{display:flex;flex-wrap:wrap;gap:8px}.handoff h2{width:100%;margin:0}.graphs .hint a{color:var(--accent);text-decoration:underline}
.graphs .bar select{width:auto}.notes{width:100%;max-width:none}
.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .tabs button{padding:9px 3px;flex:1;font-size:14px}
 .modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .modes button:last-child:nth-child(odd){grid-column:1/-1}
 .modes button{padding:10px 4px;font-size:13px;overflow-wrap:anywhere}
 .workbench,.graphs{grid-template-columns:1fr}.graphs section,.save,.editor,.answers{padding:15px 12px}
 .fields{gap:6px 8px}.fields label,.meta,.timing{font-size:13px}.fields select{font-size:14px}
 .fields label:has(input:is([name=epsilon],[name=sigma])){grid-column:1/-1}
}
</style>
