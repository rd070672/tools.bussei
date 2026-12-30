<script setup>
import {downloadResult} from '../../measure.mjs'
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {reactive,shallowReactive,defineAsyncComponent, ref, computed, shallowRef, onBeforeUnmount, onMounted} from 'vue'
import {openStructure,viewerSources} from '../structure-transfer.mjs'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Results from './Results.vue'
import {relaxationPlan,relaxationCSV} from './relaxation.mjs'
import {dftXYZ} from './xafs.mjs'
import {lattice} from './crystal.mjs'
import Archive from './Archive.vue'
import {projectionRows} from './projection.mjs'
import Mesh from './Mesh.vue'
import {spectrum,settings,viewDefaults,deviceHints,loadEstimate} from './session.mjs'
import Plot from './Plot.vue'
import ScfHistory from './ScfHistory.vue'
import BandPath from './BandPath.vue'
import AlloyGraph from './AlloyGraph.vue'
import {alloys,increments,compositionLabel,fraction} from './composition.mjs'
import {summaries,widths} from './alloy.mjs'
import {energyLimits,pdos,spinDOS} from './spectra.mjs'
import Density from './Density.vue'
import Structure from './Structure.vue'
import InputStructure from './InputStructure.vue'
import Fermi from './Fermi.vue'
import Orbitals from './Orbitals.vue'
const Phonons=defineAsyncComponent(()=>import('./Phonons.vue'))
import Surface from './Surface.vue'
import Response from './Response.vue'
import Differences from './Differences.vue'
import XYZCell from '../XYZCell.vue'
import {dimensions,elements,cell} from './crystal.mjs'
import {defaults,plan,equilibrium,spinSeedSteps,referenceEV,maxCutoffEV,initialize,taskMesh} from './scf.mjs'
import {cutoffEV,cutoffRy,edges,csv,densityLines,densityText,problem} from './analysis.mjs'

const Hall=defineAsyncComponent(()=>import('./Hall.vue'))
const tasks={volume:'構造緩和',scf:'電子状態',phonon:'フォノン分散',alloy:'組成走査（VCA）',hall:'異常ホール効果'}
const labels={relax:'緩和履歴',alloy:'組成依存性',structure:'原子構造',fermi:'フェルミ面（2D）',surface:'フェルミ面（3D）',transport:'電子輸送',total:'全エネルギー',residual:'密度残差',energy:'自由エネルギー',band:'バンド構造',fat:'軌道別バンド',dos:'状態密度',pdos:'部分状態密度（PDOS）',density:'電子密度',volume:'体積と自由エネルギー'}
const taskHints={
 volume:'格子や原子位置を変えて、自由エネルギーが低い構造を探します。',
 scf:'入力した構造で電子密度を求め、状態密度やバンド構造を調べます。',
 alloy:'置換する元素の割合を変えて、磁気モーメントや電子状態を比較します。',
 phonon:'収録済みの力定数から、格子振動と温度による物性の変化を調べます。',
 hall:'模型・収録データ・手元のファイルから、異常ホール伝導率を調べます。'
}
const scfKinds=['total','energy','residual']
const categories=[
 ['構造・組成',['relax','volume','alloy','structure']],
 ['電子状態',['dos','pdos','band','fat','density']],
 ['フェルミ面・輸送',['fermi','surface','transport']],
 ['SCF 収束',scfKinds]
]
const groups=computed(()=>categories.map(([name,ids])=>({name,ids:ids.filter(id=>tabs.value.includes(id))})).filter(group=>group.ids.length))
const group=computed(()=>groups.value.find(g=>g.ids.includes(kind.value)))
const names={Si:'Si · diamond',C:'C · graphene',Ge:'Ge · diamond',PdCoO2:'PdCoO₂ · R-3m',FeCo:'Fe₁₋ₓCoₓ · bcc (VCA)',Co2MnGeGa:'Co₂MnGe₁₋ₓGaₓ · L2₁ (VCA)',Cu:'Cu · fcc',Na:'Na · bcc',MgO:'MgO · rock salt',Fe:'Fe · bcc',Ni:'Ni · fcc',Co:'Co · fcc',Fe4N:'Fe₄N · cubic',Fe3GeTe2:'Fe₃GeTe₂ · P6₃/mmc',Co2MnGa:'Co₂MnGa · L2₁',Co2MnSi:'Co₂MnSi · L2₁'}
const en=ref(false)
const notes=ref(),sections=ref([])
function jumpToSection(event){
  const heading=document.getElementById(event.target.value)
  if(!heading)return
  heading.focus({preventScroll:true})
  heading.scrollIntoView({block:'start'})
  event.target.value=''
}
const reading=ref(false),fileError=ref(''),reduce=ref(true),filename=ref('')
const pendingXYZ=shallowRef(null),source=shallowRef(null),rejected=shallowRef(null)
const mobileAnchor=ref(),mobile=ref(false),output=ref()
let screenQuery,priorInput
function updateLayout(){mobile.value=screenQuery.matches}
const input=computed(()=>fileError.value?rejected.value?.p:p.value)
const inputName=computed(()=>fileError.value?rejected.value?.name:
  p.value.material==='Custom'?filename.value:names[p.value.material])
const importErrors={
  size:'1 MB 以下、展開後256原子以内、計算セル24原子以内の構造を選択してください。',
  format:'構造を読み込めません。ファイル形式と原子座標を確認してください。',
  element:'擬ポテンシャル未対応の元素',
  species:'POSCAR の原子数の直前に、原子数と同じ順で元素記号の行を追加してください。',
  occupancy:'部分占有には対応していません。全占有の規則構造を用意してください。',
  shape:'格子の長さ・傾き、近接しすぎた原子を確認してください。'
}
async function readFile(event){
  const input=event.target,file=input.files[0]
  input.value=''
  if(file)await importStructure(file)
}
function configure(next){
  const {task,relaxMode}=p.value
  const params={...next,task,relaxMode,mesh:taskMesh(next.mesh,task)}
  // Reserve room for the expanded cell even when switching from positions only.
  if(task==='volume')return {...initialize({...params,relaxMode:'full'},cutoffEV(params.cut)),relaxMode}
  return params
}
async function importStructure(file,parameters){
  if(parameters===undefined)pendingXYZ.value=null
  reading.value=true;fileError.value='';rejected.value=null
  try{
    if(file.size>1e6)throw Error('size')
    const {readStructure,prepareStructure,sourceCell}=await import('./import.mjs')
    const raw=readStructure(await file.text(),parameters)
    const original=sourceCell(raw)
    rejected.value={p:original,name:file.name}
    p.value=configure(prepareStructure(raw,reduce.value))
    source.value=original;rejected.value=null
    pendingXYZ.value=null
    filename.value=file.name
    clear()
  }catch(e){
    const [key,symbols]=e.message.split(':')
    if(e.cause?.code==='xyz-cell')pendingXYZ.value=file
    fileError.value=e.cause?.message||((importErrors[key]||importErrors.format)+(key==='element'?' · '+symbols:''))
  }finally{reading.value=false}
}
const plotTitles={relax:'Relaxation',alloy:'Composition dependence',total:'Total energy',residual:'Density residual',energy:'Free energy',band:'Band structure',dos:'Density of states',density:'Electron density',volume:'Volume and free energy'}
const plotTitle=computed(()=>titleFor(kind.value))
function titleFor(k){
  const title=k==='density'&&raw.value.analysis.view.density.magnetic?(en.value?'Spin density':'スピン密度'):(en.value?plotTitles:labels)[k]
  return title+' · '+p.value.material+' · '+result.value.p.xc
}
const errors={
 noPositions:'対称性を保つと独立に動かせる原子位置がありません。全体緩和または体積のみを選択してください。',
 shape:'セルの変形が大きすぎるか、原子が接近しすぎています。探索幅を狭めてください。',
 a:'格子定数は初期値の 75〜125% で指定してください。',
 input:'設定範囲を確認してください。回数とバンド数は整数で入力します。',
 moment:'初期磁気モーメントの絶対値を価電子数より小さくしてください。',
 iterations:'初期の8回に磁気モーメントを保つ場合は、SCF 最大反復数を10以上にしてください。',
 range:'探索幅は 1〜12% で指定してください。',
 memory:'計算に必要なメモリが大きすぎます。k点分割またはカットオフを下げてください。',
 basis:'平面波が不足しています。カットオフを上げるか空バンドを減らしてください。',
 numeric:'数値計算が不安定です。密度混合率を下げて再実行してください。',
 wasm:'計算モジュールを読み込めません。ページを再読み込みしてください。'
}
const phonon=ref(),differences=ref()
const initial=()=>({...defaults(),task:'volume'})
const relaxed=shallowRef(null),report=shallowRef(null),scanIndex=ref(0)
const methods={full:'全体緩和',ions:'原子位置のみ',volume:'体積のみ'}
const search=computed(()=>p.value.task==='volume'?relaxationPlan(p.value):null)
const axialC=computed(()=>{
  const {material,structure,a}=p.value
  return lattice(material,structure).A[2][2]*a*(material==='PdCoO2'?3:1)
})
const scans=computed(()=>report.value?.scans.filter(s=>s.points.filter(x=>x.converged).length>=2)??[])
function scanGraph(scan){
  const points=scan.points.filter(t=>t.converged).sort((a,b)=>a.x-b.x)
  const min=Math.min(...points.map(t=>t.free))
  return {tracks:[{s:0,points:points.map(t=>[t.x,t.free-min])}],xlabel:scan.key+(scan.unit?' ('+scan.unit+')':''),ylabel:'ΔF (eV)',reference:scan.end,vertical:true}
}
const currentScan=computed(()=>scans.value[scanIndex.value]&&scanGraph(scans.value[scanIndex.value]))
const p=ref(initial()),rawRows=shallowRef([]),selected=ref(0),status=ref(''),error=ref('')
const rows=computed(()=>rawRows.value.map(spectrum))
const raw=computed(()=>rawRows.value[selected.value])
const meshWidget=ref(),device=ref(deviceHints())
const estimate=computed(()=>preview.value?loadEstimate(p.value,device.value):null)
const meshKinds=['surface','transport','fermi','dos','pdos','band','fat']
const live=ref([]),active=ref(null),progress=ref(null),running=ref(false)
const sigma=ref(.2),kind=ref('dos'),plot=ref()
const cutoff=computed({get:()=>cutoffEV(p.value.cut),set:ev=>{p.value.cut=cutoffRy(ev)}})
const referenceCut=computed(()=>referenceEV(p.value))
const bandView=computed(()=>kind.value==='band'||kind.value==='fat')
const waitingPath=computed(()=>bandView.value&&!result.value?.dispersion.length)
function cacheBand(r){
  rawRows.value=rawRows.value.map((x,i)=>i===selected.value?r:x)
}
const invalid=computed(()=>problem(p.value))
const isResponse=computed(()=>kind.value==='transport')
const preview=computed(()=>invalid.value?null:plan(p.value))
const result=computed(()=>rows.value[selected.value])
const energyRange=ref([-8,8])
const spec=computed(()=>alloys[p.value.material])
const scanning=computed(()=>p.value.task==='alloy')
const choices=computed(()=>scanning.value?Object.fromEntries(Object.keys(alloys).map(k=>[k,names[k]])):names)
const metric=ref('moment'),channel=ref('both')
const overlay=computed(()=>kind.value==='alloy'&&metric.value==='overlay')
const limits=computed(()=>{
  if(!overlay.value)return energyLimits(result.value,sigma.value)
  const all=rows.value.filter(r=>r.converged).map(r=>energyLimits(r,sigma.value))
  return [Math.min(...all.map(a=>a[0])),Math.max(...all.map(a=>a[1]))]
})
const sliderLimits=computed(()=>[Math.min(-10,limits.value[0],energyRange.value[0]),Math.max(10,limits.value[1],energyRange.value[1])])
function adjustRange(i,input){
  const value=input.valueAsNumber
  const [lo,hi]=energyRange.value
  const clamp=x=>Math.round(x*10)/10
  energyRange.value=i?[lo,clamp(Math.max(lo+.1,value))]:[clamp(Math.min(hi-.1,value)),hi]
  input.value=energyRange.value[i]
}
const polarization=computed(()=>spinDOS(result.value,sigma.value))
const totalDos=computed(()=>pdos(result.value,[],'total',sigma.value,energyRange.value,-1,true))
const bandDos=computed(()=>pdos(result.value,result.value.sites[0].ids,'split',sigma.value,energyRange.value,-1,true))
const bandLegend=computed(()=>bandDos.value.tracks.filter(t=>!t.s).map(t=>({...t,name:t.name.replace(' ↑','')})))
const edge=computed(()=>result.value&&edges(result.value))
const sweep=computed(()=>scanning.value?summaries(rows.value,sigma.value):[])
const fit=computed(()=>p.value.task==='volume'&&rows.value.length===p.value.points?equilibrium(rows.value):null)
const tabs=computed(()=>Object.keys(labels).filter(k=>
  k==='relax'?scans.value.length>0:k==='alloy'?scanning.value&&rows.value.length>1&&rows.value.some(x=>x.converged):['fermi','surface','transport','pdos'].includes(k)?result.value?.converged:k==='volume'?p.value.task==='volume'&&rows.value.length>1:!['band','fat'].includes(k)||result.value?.converged))
const fmt=(x,d=4)=>Number.isFinite(x)?x.toFixed(d):'—'
const fmtDOS=x=>x>0&&x<.0001?x.toExponential(2):fmt(x)
const hasElement=list=>p.value.material==='Custom'&&p.value.structure.sites.some(([s])=>list.includes(s))
function potentials(p){
  return [...new Set(cell(p).atoms.map(x=>x.symbol+' '+x.name))].join(' · ')
}
let worker
function stop(){meter.end();
  worker?.terminate()
  worker=null
  if(running.value)status.value='計算を停止しました。'
  running.value=false
}
function clear(){
  report.value=null;scanIndex.value=0
  rawRows.value=[];selected.value=0;live.value=[];status.value='';error.value=''
  metric.value=p.value.spin?'moment':'energy';channel.value=p.value.spin?'both':'sum'
  sigma.value=.2;energyRange.value=[-8,8];progress.value=null
}
function cancelImport(){fileError.value='';pendingXYZ.value=null;rejected.value=null}
function fitMemory(){
  p.value=initialize({...p.value},cutoff.value)
  clear()
}
function reset(){if(reading.value)return;cancelImport();if(phonon.value){phonon.value.reset();return}stop();relaxed.value=null;source.value=null;priorInput=null;p.value=initial();clear()}
function materialChanged(e){cancelImport();source.value=null;p.value=configure(defaults(e.target.value));clear()}
function selectResult(i){
  selected.value=i
  if(!tabs.value.includes(kind.value))kind.value='residual'
}
const usable=computed(()=>{
  const m=relaxed.value?.params.material
  if(!m)return false
  if(p.value.task==='alloy')return !!alloys[m]||m==='Fe'||m==='Co2MnGa'
  return p.value.task==='scf'
})
function applyRelaxed(){
  if(!usable.value||running.value)return
  const {params,name}=relaxed.value,task=p.value.task
  const target=task==='alloy'&&!alloys[params.material]
    ?defaults(params.material==='Fe'?'FeCo':'Co2MnGeGa'):params
  p.value={...target,a:params.a,task,mesh:params.material==='Custom'?target.mesh:taskMesh(defaults(target.material).mesh,task)}
  source.value=null;filename.value=name;cancelImport();clear()
}
function taskChanged(task){
  if(running.value||p.value.task===task)return
  if(task==='alloy'){
    if(p.value.material==='Custom')priorInput={p:p.value,source:source.value,name:filename.value}
    source.value=null
    if(!spec.value)p.value=defaults(p.value.material==='Co2MnGa'?'Co2MnGeGa':'FeCo')
    cancelImport()
  }
  if(priorInput&&(task==='scf'||task==='volume')){
    p.value=priorInput.p;source.value=priorInput.source;filename.value=priorInput.name
    priorInput=null
  }
  // Follow the default of the new task unless the mesh was changed by hand.
  if(p.value.material!=='Custom'){
    const {mesh}=defaults(p.value.material)
    if([mesh,taskMesh(mesh,p.value.task)].includes(p.value.mesh))p.value.mesh=taskMesh(mesh,task)
  }
  p.value.task=task;clear()
}
function start(){
  if(running.value||reading.value||invalid.value||fileError.value)return
  clear();active.value=null
  if(p.value.task==='volume')relaxed.value=null
  status.value='計算を準備中'
  running.value=true
  const fail=code=>{meter.end('error');stop();status.value='';error.value=errors[code]||errors.wasm}
  try{
    const w=new Worker(new URL('./dft.worker.mjs',import.meta.url),{type:'module'})
    worker=w
    w.onerror=()=>{if(w===worker)fail('wasm')}
    w.onmessage=({data:d})=>{
      if(w!==worker)return
      if(d.stage==='error')return fail(d.code)
      if(d.stage==='start'){
        active.value=d;live.value=[];progress.value=null;status.value='自己無撞着計算'
      }
      if(d.stage==='iteration')live.value.push(d.step)
      if(d.stage==='band'||d.stage==='scf'){
        progress.value=d
        status.value=d.stage==='band'?'バンド経路を計算中':'自己無撞着計算'
      }
      if(d.stage==='result'){
        if(d.report){report.value=d.report;scanIndex.value=Math.max(0,scans.value.length-1)}
        d.result.analysis=shallowReactive({mesh:null,active:false,plane:null,view:reactive(viewDefaults())})
        rawRows.value=[...rawRows.value,d.result]
        selected.value=rows.value.length-1
        kind.value=tabs.value.includes('relax')?'relax':tabs.value.includes('alloy')?'alloy':tabs.value.includes('volume')?'volume':d.result.converged?'dos':'total'
      }
      if(d.stage==='end'){
        meter.end(!report.value?.reason&&rows.value.length&&rows.value.every(x=>x.converged)?'complete':'unconverged')
        if(report.value&&!report.value.reason){
          relaxed.value={params:rawRows.value[0].p,name:filename.value}
        }else if(fit.value&&Number.isFinite(fit.value.a)){
          relaxed.value={params:{...rawRows.value[0].p,a:fit.value.a},name:filename.value}
        }
        stop()
        status.value=report.value?.reason?'緩和条件を確認してください。':rows.value.every(x=>x.converged)?'計算完了':'未収束の条件があります。'
      }
    }
    meter.start();w.postMessage(JSON.parse(JSON.stringify(p.value)))
  }catch{fail('wasm')}
}
const feffError=ref('')
function sendFeff(settings,phase){
 feffError.value=''
 try{
  openStructure('feff',dftXYZ(settings),'dft',{caption:phase+' · '+settings.material+' · a = '+Number(settings.a.toPrecision(7))+' Å'})
 }catch(e){feffError.value=e.message}
}
function structureRows(r){
  return [['element','u','v','w'],...cell(r.p).atoms.map(x=>[x.symbol,...x.p])]
}
function contentFor(key){
  if(key==='structure')return structureRows(result.value).map(row=>row.join(',')).join('\n')
  if(key==='scf-levels')return csv('levels',raw.value,rows.value,sigma.value).map(row=>row.join(',')).join('\n')
  const r=result.value
  return key==='json'?JSON.stringify({settings:raw.value.p,equilibrium:fit.value||undefined,relaxation:report.value||undefined,analysis:settings(raw.value),cutoff_eV:cutoffEV(r.p.cut),cutoff_Ry:r.p.cut,atoms:cell(r.p).atoms,summary:r.step,converged:r.converged,
    difference:differences.value?.record,spinDOSatMu:polarization.value,grid:r.n,meshPoints:r.kCount,dosSigma_eV:sigma.value,displayRange_eV:energyRange.value,series:rawRows.value.map((x,i)=>({p:x.p,analysis:settings(x),step:x.step,converged:x.converged,composition:sweep.value[i]}))},null,2)
    :key==='density'?densityText(r):(key==='relax'?relaxationCSV(report.value):csv(key,r,rows.value,sigma.value)).map(row=>row.join(',')).join('\n')
}
async function bundle({add,figure,skipped}){
  // Freeze the choices before yielding to the event loop. Large numerical arrays are immutable.
  const rowsNow=rows.value,index=selected.value,original=raw.value
  const view=reactive(JSON.parse(JSON.stringify(original.analysis.view)))
  const r={...result.value,analysis:{...original.analysis,view}}
  const range=[...energyRange.value],s=sigma.value,enNow=en.value
  const hasPath=!!r.dispersion.length,summary=sweep.value,spin=channel.value
  const jobs=tabs.value.map(kind=>({kind,r,rows:rowsNow,history:r.history,
    title:titleFor(kind),
    graph:kind==='dos'?totalDos.value:null,side:kind==='band'&&hasPath?bandDos.value:null,
    legend:kind==='band'&&hasPath?bandLegend.value:null,range:kind==='band'?range:null}))
  const trace=report.value,paths=scans.value
  await add('conditions.json',contentFor('json'))
  if(trace)await add('relaxation.csv',relaxationCSV(trace))
  await add('structure.csv',structureRows(r))
  for(const key of ['scf','levels','dos'])await add(key+'.csv',csv(key,r,rowsNow,s))
  if(r.scf)await add('scf-levels.csv',csv('levels',original,rowsNow,s))
  if(rowsNow.length>1)await add('series.csv',csv('series',r,rowsNow,s))
  if(r.converged)await add('projections.csv',projectionRows(r,false))
  if(hasPath){
    await add('band.csv',csv('band',r,rowsNow,s))
    await add('fat.csv',projectionRows(r,true))
  }else skipped.push('band','fat')
  for(const job of jobs){
    const k=job.kind
    if(!hasPath&&(k==='band'||k==='fat'))continue
    if(k==='relax'){
      for(const [i,path] of paths.entries())await figure('relaxation-'+(i+1),Plot,{...job,graph:scanGraph(path)})
    }else if(k==='density'){
      for(const mode of ['2D','3D'])await figure('density-'+mode,Density,{r,view:view.density,mode,title:job.title})
    }else if(k==='structure')await figure(k,Structure,{p:r.p,view:view.structure})
    else if(k==='fermi')await figure('fermi-2d',Fermi,{r,en:enNow},true)
    else if(k==='surface')await figure('fermi-3d',Surface,{r},true)
    else if(k==='transport'){
      for(const kg of [false,true]){
        const transport=reactive({...view.transport,kg,column:kg===view.transport.kg?view.transport.column:0})
        const copy={...r,analysis:{...r.analysis,view:{...view,transport}}}
        await figure(kg?'kubo-greenwood':'transport',Response,{r:copy,kind:k},true)
      }
    }else if(k==='pdos'||k==='fat')await figure(k,Orbitals,{r,kind:k,range,sigma:s},k==='pdos')
    else if(k==='alloy'){
      for(const metric of ['energy','delta','mu','overlay',...(r.p.spin?['moment','percent']:[])])
        await figure('alloy-'+metric,AlloyGraph,{rows:rowsNow,selected:index,data:summary,metric,channel:spin,range,sigma:s},metric==='overlay')
    }else await figure(k,Plot,job)
  }
  await add('density.csv',densityLines(original))
}
function save(key){
  const r=result.value,content=contentFor(key)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([content],{type:key==='json'?'application/json':'text/csv;charset=utf-8'}))
  a.download=['DFT',spec.value?r.p.material+'-'+fraction(r.p):r.p.material,r.p.xc,fmt(r.p.a),r.converged?'SCF':'unconverged',key].join('-')+(key==='json'?'.json':'.csv')
  downloadResult(a);setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
onMounted(async()=>{
  screenQuery=window.matchMedia('(max-width:767px)')
  updateLayout();screenQuery.addEventListener('change',updateLayout)
  device.value=deviceHints(navigator)
  en.value=document.documentElement.lang==='en'
  sections.value=Array.from(notes.value.querySelectorAll('h2[id],h3[id]'),h=>({
    id:h.id,label:(h.tagName==='H3'?'　':'')+h.textContent.replace(/\u200b/g,'').trim()
  }))
  window.addEventListener('pagehide',stop)
  const from=new URLSearchParams(location.search).get('from')
  if(new URLSearchParams(location.search).get('mode')==='hall')taskChanged('hall')
  else if(new URLSearchParams(location.search).get('mode')==='gst')taskChanged('phonon')
  else if([...viewerSources,'interface','local-md','neb'].includes(from)){
    try{
      const input=sessionStorage.getItem('bussei:dft:input')
      if(!input)throw Error()
      sessionStorage.removeItem('bussei:dft:input')
      reduce.value=false
      const local=from==='local-md'||from==='neb'
      const name=local?input.split('\n',1)[0]:from==='interface'?'POSCAR · Interface':from==='crystal-ai'?'POSCAR · Chemeleon':'POSCAR · '+({xrd:'XRD',tem:'TEM'}[from]||'Viewer')
      if(local)taskChanged('scf')
      await importStructure(new File([input],name))
      if(from==='neb'&&!fileError.value){
        const s=JSON.parse(sessionStorage.getItem('bussei:dft:settings'))
        sessionStorage.removeItem('bussei:dft:settings')
        for(const key of ['xc','cut','mesh','smear','bands','mix','tolerance','iterations','spin','moment'])
          p.value[key]=s[key]
        p.value.shift=false
      }
      if(from==='local-md'&&!fileError.value){
        p.value.mesh=1
        p.value.cut=Math.min(p.value.cut,cutoffRy(200))
      }
    }catch{fileError.value=importErrors.format}
  }
})
onBeforeUnmount(()=>{stop();screenQuery?.removeEventListener('change',updateLayout);window.removeEventListener('pagehide',stop)})
function openTheory(){
 const node=notes.value?.closest('details')
 if(node){node.open=true;node.scrollIntoView({block:'start'})}
}
</script>
<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <p class="tool-label">Tools</p>
    <h1>第一原理計算（DFT）</h1>
    <p class="tool-desc">結晶の電子状態を平面波基底で計算し、バンド構造、状態密度、電子密度と磁性を調べます。</p>
  </div></header>
  <main class="tool-wrap tool-body">
    <ToolGuide @reset="reset"/>
    <section class="modes task-list">
     <div class="bar"><h2>計算の目的</h2>
      <a class="action" href="/tools/mae">結晶磁気異方性の計算 →</a>
     </div>
     <div class="mode-row" role="group" aria-label="計算の目的">
      <button v-for="(title,id) in tasks" :key="id" :aria-pressed="p.task===id" :disabled="running||reading" @click="taskChanged(id)">{{title}}</button>
     </div>
     <p class="hint">{{taskHints[p.task]}}</p>
    </section>
    <Hall v-if="p.task==='hall'"/>
    <Phonons v-else-if="p.task==='phonon'" ref="phonon" :en="en" :initial="p.material" :relaxed="relaxed?.params"/>
    <div v-else>
    <div class="run-panel">
          <strong>{{fileError?'構造を確認':reading?'読込中':p.material+' · '+p.xc}} {{running?'· 計算中':''}}</strong>
          <button data-bs-run v-if="!running" class="action run" @click="start" :disabled="running||reading||!!invalid||!!fileError">計算開始</button>
          <button v-else class="action run" @click="stop">停止</button>
          <button v-if="result&&!running" class="action" @click="output?.scrollIntoView({block:'start'})">計算結果へ</button>
        </div>
    <div class="dft-jump" role="navigation" aria-label="計算画面の移動">
      <a href="#dft-settings">計算条件</a><a v-if="mobile" href="#dft-structure">構造</a><a href="#dft-preview">{{mobile?'進捗':'構造・進捗'}}</a>
      <button @click="openTheory">計算原理</button>
    </div>
    <div class="workbench">
      <fieldset id="dft-settings" class="editor" :disabled="running||reading" @input="clear" @change="clear">
        <div class="bar"><h2>結晶と計算条件</h2></div>
        <div v-if="usable" class="reuse">
          <button class="action" @click="applyRelaxed">緩和構造を使う</button>
          <span>{{relaxed.params.material==='Custom'?relaxed.name:relaxed.params.material}} · a₀ = {{fmt(relaxed.params.a,6)}} Å</span>
          <small v-if="scanning">全組成でこの格子定数を使います。</small>
        </div>
        <p v-else-if="scanning&&relaxed" class="hint">緩和構造と置換系の結晶構造が対応していません。</p>
        <div class="fields">
          <label>材料・結晶構造<select :value="p.material" @change="materialChanged"><option v-if="p.material==='Custom'" value="Custom">{{filename}}</option><option v-for="(name,id) in choices" :key="id" :value="id">{{name}}</option></select></label>
          <label v-if="spec">{{spec.label}}<input type="number" v-model.number="p[spec.key]" min="0" max="100"></label>
          <template v-if="p.task==='alloy'">
            <label>{{p.material==='FeCo'?'終了組成 (at%)':'終了置換率 (%)'}}<input type="number" v-model.number="p[spec.end]" :min="p[spec.key]" max="100"></label>
            <label>{{p.material==='FeCo'?'組成刻み (at%)':'置換率の刻み (%)'}}<select v-model="p[spec.step]"><option v-for="i in increments" :key="i" :value="i">{{i}}</option></select></label>
          </template>
          <label>格子定数 a (Å)<input type="number" v-model.number="p.a" step="any"></label>
        </div>
        <details v-if="p.task!=='alloy'" class="reader fold" :open="!!fileError">
          <summary id="structure-file-label">入力ファイルを選ぶ<span class="file-formats">（CIF / POSCAR / CONTCAR / XYZ など）</span></summary>
          <label><input type="checkbox" v-model="reduce" @change.stop @input.stop> 読込時に原始胞へ変換</label>
          <input type="file" aria-labelledby="structure-file-label" @input.stop @change.stop="readFile">
          <XYZCell v-if="pendingXYZ" :file="pendingXYZ" @apply="importStructure"/>
          <p class="hint">全占有の結晶を24原子まで計算できます。ファイルは端末内で処理します。</p>
          <p class="hint">{{elements.join(' · ')}}</p>
          <p v-if="fileError" class="problem" role="alert">{{fileError}} <button class="action" @click="cancelImport">前の構造に戻す</button></p>
        </details>
        <div id="dft-structure" ref="mobileAnchor" class="mobile-preview"></div>
        <p v-if="p.material==='PdCoO2'" class="hint">デラフォサイト型の原始胞です。層間方向は z 軸です。伝導率の異方性は、電子輸送でk点を増やして確認してください。<br>c = {{fmt(axialC)}} Å · z(O) = {{fmt(lattice(p.material,p.structure).sites[2][1][2],6)}}</p>
        <p v-if="p.material==='C'" class="hint">グラフェン単層の周期モデルです。全体緩和では真空層の周期を固定します。K 点を含む 3 の倍数の分割を推奨します。<br>c = {{fmt(axialC)}} Å</p>
        <p v-if="p.material==='Co2MnGeGa'&&p.spin" class="hint">スピン分極を選んでも、磁気モーメントがゼロに近い解に収束することがあります。初期の8回だけ保持すると、9回目から拘束を外して収束を判定します。</p>
        <p v-if="p.material==='Co2MnGeGa'" class="hint">L2₁ 構造の Ge サイトを Ga で置換します。100% は Co₂MnGa に対応し、全原子に占める Ga は 25 at% です。Ge と Ga の 3d 電子を内殻として扱い、格子定数は走査中に固定します。</p>
        <p v-if="p.material==='FeCo'" class="hint">bcc を固定し、仮想結晶近似で局所・非局所ポテンシャルと価電子数を組成平均します。合金散乱や局所緩和を含みません。</p>
        <p v-if="p.material==='Custom'" class="hint">{{filename}} · {{p.structure.original}} → {{p.structure.sites.length}} <br>格子定数 a を変えると全軸が同じ比率で伸縮します。バンド経路の 1・2・3 は各逆格子ベクトルの中点です。</p>
        <p v-if="p.material==='Fe3GeTe2'" class="hint">Fe サイトを全占有とした理想組成です。スピン軌道相互作用は含みません。<br>c = {{fmt(axialC)}} Å</p>
        <p v-if="hasElement(['Nd','Sm','Gd'])" class="hint">Nd・Sm・Gd は 4f 電子を価電子に含めます。DFT+U とスピン軌道相互作用は含みません。軌道別表示は s・p・d のみです。</p>
        <p v-else-if="hasElement(['Sb','Bi','Pb','Hf','Ta','Ir','Rh'])" class="hint">この電子状態計算はスピン軌道相互作用を含みません。重元素のバンド分裂を評価する際はご注意ください。</p>
        <details v-if="search" class="fold" :open="['shape','range','noPositions'].includes(invalid)">
          <summary>構造緩和の方法と探索範囲<small>{{methods[p.relaxMode]}} · 各 {{p.points}} 点</small></summary>
          <div class="relax-methods">
            <button type="button" v-for="(title,id) in methods" :key="id" :aria-pressed="p.relaxMode===id" @click="p.relaxMode=id;clear()">{{title}}</button>
          </div>
          <p class="hint" v-if="search.mode==='full'">格子の長さ・形状と、独立に動かせる原子位置を順に最適化します。</p>
          <p class="hint" v-else-if="search.mode==='ions'">格子を固定し、原子の内部座標を最適化します。</p>
          <p class="hint" v-else>軸比・角度・分率座標を固定し、格子全体を等方的に伸縮します。</p>
          <div class="fields">
            <label v-if="search.mode!=='ions'">長さの探索幅 ± (%)<input type="number" v-model.number="p.range" min="1" max="12" step=".5"></label>
            <label v-if="search.mode==='full'&&p.material==='Custom'">角度の探索幅 ± (°)<input type="number" v-model.number="p.angleRange" min=".1" max="5" step=".1"></label>
            <label v-if="search.mode!=='volume'&&p.material==='Custom'&&p.structure.sites.length>1">移動する原子<select v-model="p.mobile">
              <option :value="0">全原子（先頭を固定）</option>
              <option v-for="([s],i) in p.structure.sites" :key="i" :value="i+1">{{s}} {{i+1}}</option>
            </select></label>
            <label v-if="search.variables.some(v=>!v.unit)">分率座標の探索幅 ±<input type="number" v-model.number="p.positionRange" min=".001" max=".05" step=".001"><span>0.001 – 0.05</span></label>
            <label v-if="search.variables.length>1">探索の巡回数<select v-model="p.cycles"><option v-for="n in 3" :value="n" :key="n">{{n}}</option></select></label>
            <label>変数ごとの点数<select v-model="p.points"><option v-for="x in [5,7,9]" :key="x" :value="x">{{x}}</option></select></label>
          </div>
        </details>
        <details class="fold" :open="invalid==='moment'">
          <summary>交換相関・スピン<small>{{p.xc}} · {{p.spin?'スピン分極 · '+p.moment+' μB':'非分極'}}</small></summary>
        <div class="fields">
          <label>交換相関汎関数<select v-model="p.xc"><option>PBE</option><option>LDA</option></select></label>
          <label>スピン<select v-model="p.spin"><option :value="false">非分極</option><option :value="true">スピン分極</option></select></label>
          <label v-if="p.spin">初期磁気モーメント (μB)<input type="number" v-model.number="p.moment" step=".1"></label>
          <label class="spin-init" v-if="p.spin&&p.material==='Co2MnGeGa'">スピンの初期化
            <select v-model="p.seedMoment">
              <option :value="false">初期密度のみ</option>
              <option :value="true">最初の8回は磁気モーメントを保持</option>
            </select>
          </label>
        </div>
        <p class="pseudo"><b>擬ポテンシャル</b>（CP2K 配布データ）<br>
          {{potentials(p)}}<br>
          q の後の数字は原子当たりの価電子数です。
        </p>
        </details>
        <details class="fold" :open="['basis','memory'].includes(invalid)">
          <summary>平面波と k 点<small>{{cutoff}} eV · {{p.mesh}} × {{p.mesh}} × {{p.mesh}}</small></summary>
        <div class="fields">
          <label>カットオフ (eV) <span v-if="Number.isFinite(p.cut)">· {{Number(p.cut.toFixed(2))}} Ry</span>
            <input type="number" v-model.number="cutoff" :min="cutoffEV(8)" :max="maxCutoffEV" step="any"><span>{{cutoffEV(8)}} – {{maxCutoffEV}} eV</span>
          </label>
          <label>k点分割<select v-model="p.mesh"><option v-for="x in 8" :key="x" :value="x">{{x}} × {{x}} × {{x}}</option></select><span>{{p.shift&&p.mesh%2===0?'Monkhorst–Pack':'Γ-centered'}}</span></label>
          <label v-if="p.material==='Fe4N'&&p.mesh%2===0">k点の配置<select v-model="p.shift"><option :value="true">Monkhorst–Pack</option><option :value="false">Γ-centered</option></select></label>
        </div>
        </details>
        <details class="reader fold" :open="invalid==='iterations'">
          <summary>SCF 収束条件・占有幅・空バンド<small>最大 {{p.iterations}} 回 · しきい値 {{p.tolerance}} · 混合率 {{p.mix}}</small></summary>
        <div class="fields">
          <label>占有幅 kBT (eV)<input type="number" v-model.number="p.smear" min=".005" max="1" step=".005"><span>0.005 – 1 eV · フェルミ準位付近の占有を滑らかにします。</span></label>
          <label>追加の空バンド数<input type="number" v-model.number="p.bands" min="2" max="12"><span>2 – 12 · 非占有側に追加する準位の数です。</span></label>
          <label>密度混合率<input type="number" v-model.number="p.mix" min=".05" max=".9" step=".01"><span>0.05 – 0.9</span></label>
          <label>収束しきい値<select v-model="p.tolerance"><option v-for="i in [3,4,5,6]" :key="i" :value="Number('1e-'+i)">1e−{{i}}</option></select></label>
          <label>SCF 最大反復数<input type="number" v-model.number="p.iterations" min="2" max="120"><span>2 – 120</span></label>
        </div></details>
          <p class="hint">端末のブラウザで計算します。初期条件は試算用です。カットオフとk点分割を増やし、結果の変化を確認してください。</p>
          <p class="warning" v-if="preview&&cutoff<referenceCut">元素別の試算値（{{referenceCut}} eV）を下回っています。大きいセルではメモリ制限に合わせて初期値を下げます。定量比較には収束試験が必要です。</p>
          <p v-if="estimate?.highMemory" class="warning">メモリ負荷が高い条件です。</p>
          <p v-if="estimate?.highWork" class="warning">この端末では時間がかかる可能性があります。試算ではk点を減らせます。</p>
          <p v-if="p.mesh===1" class="warning">Γ 点のみの試算です。金属の磁性や状態密度を評価するにはk点を増やしてください。</p>
          <p v-if="p.spin" class="hint">スピン分極の初期値を変更すると別の解に収束する場合があります。</p>
          <div v-if="search" class="relax-info">
            <p><span>SCF 計算回数の上限</span>　{{search.limit}}</p>
            <p v-if="p.material==='Custom'&&search.mode!=='volume'" class="hint">読込構造は空間群を仮定せず、指定した原子を独立に動かします。</p>
            <p v-else-if="search.isotropic&&search.mode==='full'" class="hint">この結晶では対称性を保つと格子定数だけが変化します。</p>
            <p v-else-if="!search.isotropic&&search.limit" class="hint">各変数を順に探索し、補間した候補も SCF で確認します。力・応力の収束判定は行いません。</p>
          </div>
        <p class="hint">計算条件を変更すると、表示中の結果は消えます。比較に使うデータは先に保存してください。</p>
      </fieldset>
      <section class="answers" id="dft-preview">
        <div id="dft-progress">
        <p v-if="invalid||error" role="alert" class="problem">{{errors[invalid]||error}}</p>
        <button v-if="invalid==='memory'" class="action" :disabled="running||reading" @click="fitMemory">メモリに合わせてk点、次にカットオフを下げる</button>
        <p role="status" class="state">{{status}}</p>
        <p v-if="p.task==='alloy'&&preview" class="hint">{{spec.element}} {{p[spec.key]}} → {{p[spec.end]}} % · {{Math.ceil((p[spec.end]-p[spec.key])/p[spec.step])+1}} SCF</p>
        <template v-if="running&&active">
          <p><span v-if="active.round">{{active.round}} · {{active.axis||'SCF'}}　</span>{{active.i+1}} / {{active.count}} <b v-if="spec"> · {{compositionLabel(active.p)}}</b> · {{active.p.xc}} · {{fmt(active.p.a)}} Å</p>
          <p v-if="progress">{{progress.stage==='scf'?'SCF '+progress.it+' / '+p.iterations+' · ':''}}{{progress.stage==='scf'&&p.spin?'k × spin':'k'}} {{progress.index}} / {{progress.count}}</p>
          <ScfHistory v-if="live.length" :history="live"/>
          <p v-if="live.length" class="energy-readout">
            <span>SCF {{live.at(-1).it}}</span>
            <span v-if="p.spin">M = {{fmt(live.at(-1).moment)}} μB</span>
            <span v-if="live.at(-1).muUp!=null">初期磁気モーメントを保持中</span>
            <span>E = {{fmt(live.at(-1).energy,6)}} eV</span>
            <span v-if="live.length>1">|ΔE| = {{Math.abs(live.at(-1).energy-live.at(-2).energy).toExponential(3)}} eV</span>
          </p>
        </template>
        </div>
        <Teleport :to="mobileAnchor||'body'" :disabled="!mobile||!mobileAnchor">
          <p v-if="reading" role="status">構造を読み込んでいます。</p>
          <InputStructure v-else-if="input" :key="input.material+'-'+inputName" :p="input" :name="inputName"
            :source="fileError?null:source" :only="!!fileError"/>
        </Teleport>
        <div v-if="!reading&&!fileError" class="reuse">
          <button class="action" @click="sendFeff(input,'入力')">入力構造を XAFS へ ↗</button>
          <button v-if="relaxed" class="action" @click="sendFeff(relaxed.params,'緩和')">緩和構造を XAFS へ ↗</button>
          <button v-if="result?.p" class="action" @click="sendFeff(result.p,'表示結果')">表示結果を XAFS へ ↗</button>
        </div>
        <p v-if="feffError" role="alert">{{feffError}}</p>
        <p v-if="fileError" class="problem">構造ファイルの入力を確認してください。</p>
        <template v-else-if="!reading">
        <details v-if="preview" class="fold">
          <summary>計算規模と端末の情報<small>既約 k 点 {{preview.points.length}} · バンド {{preview.nb}} · 約 {{estimate.mb}} MB</small></summary>
          <dl>
            <div><dt>原子数 / 価電子数</dt><dd>{{preview.c.atoms.length}} / {{preview.c.ne}}</dd></div>
            <div><dt>既約k点数 / バンド数</dt><dd>{{preview.points.length}} / {{preview.nb}}</dd></div>
            <div><dt>平面波数の目安 / FFT</dt><dd>≈ {{preview.pw}} / {{dimensions(preview.n).join(' × ')}}</dd></div>
            <div><dt>計算用メモリの目安</dt><dd>≈ {{estimate.mb}} MB</dd></div>
          </dl>
          <p class="hint">端末の目安 · RAM {{device.ram?device.ram+' GB':'—'}} · CPU {{device.threads||'—'}} <span>論理コア</span></p>
          <p v-if="search">最適化変数 {{search.variables.length}} · {{search.variables.map(v=>v.key).join('、')}}</p>
        </details>
        </template>
      </section>
    </div>
    <section v-if="result&&!running&&!reading&&!fileError" ref="output" id="dft-result" class="results">
      <div class="bar"><h2>計算結果</h2><strong>{{result.p.material==='Custom'?filename:spec?names[result.p.material].split(' · ')[0]:result.p.material}} <span v-if="spec"> · {{compositionLabel(result.p)}} · </span>{{result.p.xc}} · {{fmt(result.p.a)}} Å · {{report?'SCF ':''}}{{result.converged?'収束':'未収束'}}</strong></div>
      <template v-if="report">
        <p v-if="report.reason&&report.scans.length" class="hint">{{report.scans.at(-1).key}} · SCF {{report.calls}}</p>
        <p v-if="report.reason==='scf'" class="warning">探索中に SCF が収束しませんでした。緩和構造は引き継げません。</p>
        <p v-else-if="report.reason==='edge'" class="warning">探索範囲の端で最小になりました。初期構造または探索幅を見直してください。</p>
        <p v-else-if="report.reason" class="warning">極小を特定できません。探索幅や計算精度を見直してください。</p>
        <p v-else class="fit">探索終了 · SCF {{report.calls}}　<span>電子状態で「緩和構造を使う」を選べます。</span></p>
        <div class="relax-info">
          <span v-for="(v,i) in report.variables" :key="v.key">{{v.key}}　{{fmt(v.value,6)}} → {{fmt(report.final[i],6)}} {{v.unit}}　 </span>
        </div>
      </template>
      <details class="fold"><summary>エネルギー・物性値・収束の詳細
        <small>F = {{fmt(result.step.free,6)}} eV · SCF {{result.step.it}} 回 · R = {{result.step.residual.toExponential(2)}}</small>
      </summary>
        <dl>
          <div class="primary"><dt>自由エネルギー F (eV)</dt><dd>{{fmt(result.step.free,6)}}</dd></div>
          <div><dt>全エネルギー E (eV)</dt><dd>{{fmt(result.step.energy,6)}}</dd></div>
          <div><dt>化学ポテンシャル μ (eV)</dt><dd>{{fmt(result.step.mu)}}</dd></div>
          <div v-if="result.p.spin"><dt>磁気モーメント (μB)</dt><dd>{{fmt(result.step.moment)}}</dd></div>
          <div v-if="edge"><dt>標本k点でのギャップ (eV)</dt><dd>{{fmt(edge.gap)}}</dd></div>
          <div v-if="edge"><dt>min ΔE(k) (eV)</dt><dd>{{fmt(edge.direct)}}</dd></div>
          <div><dt>SCF / R</dt><dd>{{result.step.it}} / {{result.step.residual.toExponential(2)}}</dd></div>
          <div><dt>|ΔF| (eV)</dt><dd>{{result.step.delta?.toExponential(2)}}</dd></div>
          <div><dt>max ‖Hψ − εψ‖ (eV)</dt><dd>{{result.step.err.toExponential(2)}}</dd></div>
        </dl>
      </details>
      <template v-if="rows.length>1">
        <details class="fold"><summary>計算条件ごとの比較表（{{rows.length}} 件）</summary>
        <div class="tablewrap" :class="{sweep:scanning}"><table>
          <caption v-if="scanning&&p.spin">D↑(μ), D↓(μ) [eV⁻¹/cell] · DOS σ = {{sigma}} eV</caption>
          <thead><tr><th>選択</th><th>a (Å)</th><th>V (Å³)</th><th v-if="scanning">E (eV)</th><th>F (eV)</th><th>{{p.spin?'M (μB)':'μ (eV)'}}</th><template v-if="scanning&&p.spin"><th>D↑(μ)</th><th>D↓(μ)</th><th>P (%)</th></template><th v-if="edge">ギャップ (eV)</th><th>SCF</th></tr></thead>
          <tbody><tr v-for="(x,i) in rows" :key="i"><td><button class="action" :aria-pressed="selected===i" @click="selectResult(i)">{{scanning?compositionLabel(x.p):(i+1)+' · '+x.p.xc}}</button></td><td>{{fmt(x.p.a)}}</td><td>{{fmt(x.volume,2)}}</td><td v-if="scanning">{{fmt(x.step.energy,6)}}</td><td>{{fmt(x.step.free,6)}}</td><td>{{fmt(p.spin?x.step.moment:x.step.mu)}}</td><template v-if="scanning&&p.spin"><td>{{fmtDOS(sweep[i].up)}}</td><td>{{fmtDOS(sweep[i].down)}}</td><td>{{fmt(sweep[i].percent,2)}}</td></template><td v-if="edge">{{fmt(edges(x).gap)}}</td><td>{{x.converged?x.step.it:'未収束'}}</td></tr></tbody>
        </table></div>
        </details>
        <p v-if="fit" class="fit">a₀ ≈ {{fmt(fit.a)}} Å　 B ≈ {{fmt(fit.bulk,1)}} GPa</p>
        <p v-else-if="p.task==='volume'" class="warning">全点が収束し、範囲の内側に極小がある場合に平衡格子定数を推定します。</p>
      </template>
      <p v-if="p.material==='Fe4N'" class="warning">Fe₄N の磁気モーメントは、粗いk点分割では配置によって大きく変わります。収束表示は電子密度の反復に対する判定です。</p>
      <p v-if="scanning&&p.spin&&p.mesh<=3" class="warning">粗い k 点分割では磁気モーメントや偏極率が大きく変わります。SCF の収束だけでは磁気基底状態を確認できません。</p>
      <p v-if="!result.converged" class="warning">未収束です。表示値は最終反復の参考値です。反復数を増やすか混合率を下げてください。</p>
      <p v-if="result.step.tail>=1e-4" class="warning">最高バンドに占有があります。空バンドを増やしてください。 <b>f = {{result.step.tail.toExponential(2)}}</b></p>
      <p v-if="result.pathError>.001" class="warning">経路上の一部の固有値に大きな残差があります。</p>
      <Results>
      <template #views>
       <div class="categories" role="group" aria-label="結果の分類">
        <button v-for="g in groups" :key="g.name" class="action" :aria-pressed="group===g"
         @click="kind=g.ids.includes(kind)?kind:g.ids[0]">{{g.name}}</button>
       </div>
       <label v-if="group" class="view-choice">表示する図
        <select v-model="kind"><option v-for="id in group.ids" :key="id" :value="id">{{labels[id]}}</option></select>
       </label>
      </template>
      <Mesh v-if="result.converged" v-show="meshKinds.includes(kind)" ref="meshWidget" :key="'mesh'+selected" :r="raw" :device="device"/>
      <label v-if="kind==='relax'">探索履歴<select v-model="scanIndex">
        <option v-for="(s,i) in scans" :key="i" :value="i">{{s.round}} · {{s.key}}</option>
      </select></label>
      <BandPath v-if="bandView" :key="selected" :r="raw" @ready="cacheBand"/>
      <template v-if="!waitingPath">
      <div v-if="kind==='alloy'" class="metrics inline">
        <label>解析項目<select v-model="metric">
          <option value="moment" v-if="p.spin">磁気モーメント</option>
          <option value="energy">全エネルギー E</option>
          <option value="delta">開始組成からの変化 ΔE</option>
          <option value="overlay">全組成の DOS 重ね描き</option>
          <option value="percent" v-if="p.spin">スピン偏極率 P(μ)</option>
          <option value="mu">化学ポテンシャル μ</option>
        </select></label>
        <label v-if="overlay&&p.spin">スピン<select v-model="channel">
          <option value="both">↑ 正側 / ↓ 負側</option><option value="sum">↑ + ↓</option>
          <option value="up">↑</option><option value="down">↓</option>
        </select></label>
      </div>
      <details v-if="['band','dos','fat','pdos'].includes(kind)||overlay||kind==='alloy'&&metric==='percent'" class="spectrum fold">
         <summary>表示範囲と DOS の幅<small>{{kind==='alloy'&&!overlay?'':energyRange.join(' ～ ')+' eV · '}}σ = {{sigma}} eV</small></summary>
        <template v-if="kind!=='alloy'||overlay">
        <div class="bounds">
          <label v-for="i in [0,1]" :key="i">
            <span>{{i?'上限':'下限'}} <output>{{energyRange[i].toFixed(1)}} eV</output></span>
            <input type="range" :min="sliderLimits[0]" :max="sliderLimits[1]" step="0.1" :value="energyRange[i]"
              @input="adjustRange(i,$event.target)">
          </label>
        </div>
        </template>
        <div class="inline">
          <template v-if="kind!=='alloy'||overlay">
          <button class="action" @click="energyRange=[-8,8]">−8 ～ +8 eV</button>
          <button class="action" @click="energyRange=[...limits]">全範囲</button>
          </template>
          <label>DOS σ (eV)<select v-model="sigma"><option v-for="s in widths" :key="s" :value="s">{{s}}</option></select></label>
          <span v-if="p.spin&&(kind==='dos'||kind==='band')">↑ 正側 / ↓ 負側</span>
          <template v-if="kind==='band'">
            <span v-for="t in bandLegend" :key="t.name"><i :style="{borderColor:t.color,borderStyle:t.dashed?'dashed':'solid'}"/>{{t.name}}</span>
          </template>
        </div>
        <p class="hint">σ は DOS を広げるガウス関数の標準偏差です。変更すると DOS とスピン偏極率が更新されます。SCF の占有幅や全エネルギーは変わりません。</p>
      </details>
      <div v-if="(kind==='dos'||kind==='band'||overlay)&&polarization" class="spin-summary">
        <strong v-if="overlay">{{compositionLabel(result.p)}}</strong>
        <span>M = {{fmt(result.p.moment,2)}} → {{fmt(result.step.moment)}} μB</span>
        <span v-if="spinSeedSteps(result.p)">9回目から拘束なし</span>
        <strong>スピン偏極率</strong>
        <b>P(μ) = {{polarization.percent===null?'—':polarization.percent.toFixed(2)+' %'}}</b>
        <span>D↑ = {{Number(polarization.up.toPrecision(4))}} eV⁻¹</span>
        <span>D↓ = {{Number(polarization.down.toPrecision(4))}} eV⁻¹</span>
        <small v-if="Math.abs(result.step.moment)<.01&&Math.abs(result.p.moment)>=.01" class="weak-moment">最終的な正味の磁気モーメントはほぼゼロです。初期化の方法やカットオフ、k点分割を変えて比較してください。</small>
        <small>全DOSから計算します。ギャップ内ではガウス幅に敏感で、全DOSがほぼゼロのときは表示しません。</small>
      </div>
      <AlloyGraph v-if="kind==='alloy'" ref="plot" :rows="rows" :selected="selected" :data="sweep" :metric="metric" :channel="channel" :range="energyRange" :sigma="sigma" @select="selectResult"/>
      <Structure v-else-if="kind==='structure'" ref="plot" :key="selected" :p="result.p" :view="raw.analysis.view.structure"/>
      <Fermi :key="'Fermi'+selected" v-else-if="kind==='fermi'" ref="plot" :r="result" :en="en"/>
      <Surface :key="'Surface'+selected" v-else-if="kind==='surface'" ref="plot" :r="result"/>
      <Response :key="'Response'+selected" v-else-if="isResponse" ref="plot" :r="result" :kind="kind"/>
      <Orbitals :key="'Orbitals'+selected" v-else-if="kind==='pdos'||kind==='fat'" ref="plot" :kind="kind" :r="result" :range="energyRange" :sigma="sigma"/>
      <Density v-else-if="kind==='density'" :key="'density'+selected" ref="plot" :r="raw" :view="raw.analysis.view.density" :title="plotTitle"/>
      <ScfHistory v-else-if="scfKinds.includes(kind)" ref="plot" :kind="kind" :r="result" :history="result.history" :title="plotTitle"/>
      <Plot v-else ref="plot" :kind="kind" :r="result" :rows="rows" :history="result.history" :graph="kind==='relax'?currentScan:kind==='dos'?totalDos:null"
        :side="kind==='band'?bandDos:null" :legend="kind==='band'?bandLegend:null" :range="kind==='band'?energyRange:null"
        :title="plotTitle"/>
      <p class="hint" v-if="kind==='dos'||kind==='band'">選択中のk点の固有値をガウス関数で広げています。粗い分割ではピークやギャップが大きく変わります。</p>
      <p class="hint" v-if="kind==='band'||kind==='fat'">max ‖Hψ − εψ‖ = {{result.pathError.toExponential(2)}} eV</p>
      </template>
      <Differences v-if="result.converged" ref="differences" :r="raw"/>
      <template #save>
      <div class="actions">
        <Archive :key="selected" :name="'DFT-'+result.p.material+'-'+result.p.xc" :collect="bundle" :disabled="meshWidget?.busy||plot?.busy||waitingPath"/>
        <template v-if="!waitingPath">
        <button v-if="kind==='fermi'?plot?.hasGrid:kind==='surface'?plot?.hasSurface:isResponse||kind==='alloy'||kind==='density'?plot?.ready:true" class="action" @click="plot.save()">表示図 PNG</button>
        <button v-if="overlay&&plot?.ready" class="action" @click="plot.download()">全組成 DOS CSV</button>
        <button v-if="kind==='surface'&&plot?.hasSurface" class="action" @click="plot.save(true)">3D 等値面 CSV</button>
        <button v-if="isResponse&&plot?.ready" class="action" @click="plot.download()">{{labels[kind]}} CSV</button>
        <button v-if="kind==='fermi'&&plot?.hasGrid" class="action" @click="plot.download()">断面 CSV</button>
        <template v-if="kind==='pdos'||kind==='fat'">
          <button class="action" @click="plot.download(false)">PDOS CSV</button>
          <button class="action" @click="plot.download(true)">全サイトの軌道重み CSV</button>
        </template>
        </template>
        <button data-bs-export v-if="report" class="action" @click="save('relax')">緩和履歴 CSV</button>
        <button data-bs-export class="action" @click="save('structure')">結晶構造 CSV</button>
        <button data-bs-export v-if="result.scf" class="action" @click="save('scf-levels')">SCF 固有値 CSV</button>
        <button data-bs-export class="action" @click="save('scf')">SCF CSV</button>
        <button data-bs-export class="action" @click="save('levels')">固有値 CSV</button>
        <button data-bs-export class="action" @click="save('dos')">DOS CSV</button>
        <button data-bs-export v-if="result.dispersion.length" class="action" @click="save('band')">バンド CSV</button>
        <button data-bs-export class="action" @click="save('density')">密度 CSV</button>
        <button data-bs-export v-if="rows.length>1" class="action" @click="save('series')">比較表 CSV</button>
        <button data-bs-export class="action" @click="save('json')">条件 JSON</button>
      </div></template>
      </Results>
    </section>
    </div>
    <details class="dft-theory" :open="false"><summary>計算原理・参考文献を開く</summary>
    <label v-if="sections.length" class="theory-index"><span>{{en?'Theory and settings':'計算原理と設定'}}</span>
      <select @change="jumpToSection">
        <option value="">解説の目次</option>
        <option v-for="s in sections" :key="s.id" :value="s.id">{{s.label}}</option>
      </select>
    </label>
    <div ref="notes" class="vp-doc notes"><slot/></div>
    </details>
    <ToolFooter/>
  </main>
</div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../simulation-ui.css"></style>
<style scoped>
.task-list .bar{margin-bottom:10px}
.task-list .mode-row{grid-template-columns:repeat(5,minmax(0,1fr))}
.task-list .hint{margin-top:10px;font-size:14px}
.view-choice{margin-top:14px}
.view-choice select{width:100%}
#dft-progress:empty{display:none}
.results .fold dl>div{padding:6px 0}
.results .fold dd{font-size:16px}
.fields label{align-self:end}
@media(max-width:740px){
 .task-list .mode-row{grid-template-columns:repeat(2,minmax(0,1fr))}
 .task-list .mode-row button:last-child{grid-column:1/-1}
}
</style>
<style scoped>
@media(min-width:768px){
 .relax-methods button{padding-inline:10px}
}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
label{margin:0}
label input,label select{margin:5px 0 1px}
.theory-index{display:flex;align-items:center;flex-wrap:wrap;gap:8px 18px;font-size:17px;margin:32px 0 0}
.theory-index select{width:min(100%,430px);margin:0}
.notes :deep(mjx-container[display="true"] svg){max-width:100%;height:auto}
.notes :deep(h2),.notes :deep(h3){scroll-margin-top:130px}
.spin-init{grid-column:1/-1;min-width:0}
.editor{border:0;margin:0}
.relax-methods,.actions,.inline{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin:18px 0}
.relax-methods button,.run{padding:10px 17px;border-radius:10px;font-weight:600;font-size:15px;color:var(--accent);background:var(--vp-c-brand-soft)}
.relax-methods button:hover,.physics-tool button[aria-pressed=true],.run{background:var(--accent);color:var(--vp-c-bg)}
.run-panel .run{flex:none}
.pseudo{font-size:14px;color:var(--muted);background:var(--vp-c-bg-soft);padding:12px 16px;border-radius:9px;margin:16px 0}
.state,.fit{color:var(--accent);font-weight:600}
.relax-info{font-size:14px;padding:12px 15px;margin:12px 0;line-height:1.8;background:var(--vp-c-bg-soft);border-radius:9px;overflow-wrap:anywhere}
.relax-info>span{display:inline-block}
.relax-methods button{flex:1 1 auto}
@media(max-width:800px){.relax-methods{display:flex}}
.relax-methods{margin:16px 0 8px}
.reuse{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px;margin:12px 0;overflow-wrap:anywhere}
.warning{font-size:14px;line-height:1.8;border-left:3px solid var(--vp-c-warning-1);background:var(--vp-c-warning-soft);padding:9px 12px;margin:15px 0}
.spin-summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 15px;font-size:14px;background:var(--vp-c-bg-soft);border-radius:10px;padding:10px 14px}
.spin-summary b{color:var(--accent);font-size:17px}
.spin-summary .weak-moment{font-weight:600}
.spin-summary small{flex-basis:100%;line-height:1.65}
.energy-readout{display:flex;gap:5px 16px;flex-wrap:wrap;font-variant-numeric:tabular-nums;font-size:14px}
.energy-readout span{white-space:nowrap}
.answers dl{margin:12px 0}
.answers dd{font-size:17px}
.mobile-preview:empty{display:none}
.mobile-preview:not(:empty){margin-top:16px}
.results{overflow-wrap:anywhere;scroll-margin-top:128px;padding:24px;border:1px solid var(--line);border-radius:15px;margin-top:22px;min-width:0}
.inline label{min-width:110px}
.reader{margin:12px 0;min-width:0;overflow-wrap:anywhere}
.reader summary{cursor:pointer;color:var(--accent);font-weight:600}
.reader>label{display:flex;align-items:center;gap:6px;margin:8px 0}
.reader .fields{margin-top:12px}
.fields label{min-width:0}
.reader input[type=checkbox]{width:auto}
.reader input[type=file]{max-width:100%;padding:6px}
.bounds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5%;font-variant-numeric:tabular-nums}
.bounds label span{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap}
.bounds output{color:var(--accent);font-weight:600}
.bounds input{display:block;accent-color:var(--accent);padding:0;width:100%;min-width:0;cursor:pointer}
.spectrum .inline{margin:8px 0 16px;font-size:14px}
.spectrum .inline label{display:flex;align-items:center;gap:6px;white-space:nowrap}
.spectrum select{width:auto}
.spectrum i{display:inline-block;width:16px;border-width:3px 0 0;vertical-align:middle;margin:0 4px}
.metrics.inline{margin-top:0;align-items:end}
.metrics label{max-width:100%}
.tablewrap caption{text-align:left;font-size:13px;color:var(--muted);padding-bottom:6px}
.sweep tr>:first-child{position:sticky;left:0;background:var(--vp-c-bg);z-index:1}
.sweep thead tr>:first-child{z-index:2}
.tablewrap thead th{position:sticky;top:0;background:var(--vp-c-bg);z-index:1}
.tablewrap{max-height:260px;overflow:auto;margin:15px 0}
table{width:100%;text-align:right;font-size:14px;white-space:nowrap;font-variant-numeric:tabular-nums}
th,td{padding:6px 9px;border-bottom:1px solid var(--line)}
th{color:var(--muted)}
h3{font-weight:600;margin-top:18px}
@media(max-width:650px){
 .editor,.answers{padding:16px}
 .results{padding:14px 9px}
 .relax-methods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .relax-methods button{font-size:14px;padding:10px 5px;height:100%}
 .fields{align-items:end}
 label{font-size:13px}
}
</style>

<style scoped>
.dft-jump{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin:8px 0 16px;color:var(--vp-c-brand-1)}
.dft-theory{padding:16px 0}.dft-theory summary{cursor:pointer;font-weight:650}
#dft-settings,#dft-structure,#dft-preview,#dft-result,.dft-theory{scroll-margin-top:145px}
</style>
