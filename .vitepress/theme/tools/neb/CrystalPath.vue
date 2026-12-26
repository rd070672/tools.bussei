<script setup>
import {computed,ref,reactive,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile,canvasPng} from '../simulation-files.mjs'
import {examples} from './examples.mjs'
import {connect,endpoint,poscar,matchAtoms,distances,nearest} from './images.mjs'
import KineticResults from './KineticResults.vue'
import {isKinetic} from './kinetics.mjs'
import {mobileMask,restorePath} from './checkpoint.mjs'
import {openStructure} from '../structure-transfer.mjs'
import {defaults,setup,validateMask} from './band.mjs'
import {sourceCell} from '../dft/import.mjs'
import {referenceEV} from '../dft/scf.mjs'
import {cart,norm,sub} from '../../../../src/public/tools/crystal/cell.mjs'
import Structure from '../dft/Structure.vue'
import ScfHistory from '../dft/ScfHistory.vue'
import PathPlot from '../PathPlot.vue'
import {download} from '../path-export.mjs'

const emit=defineEmits(['busy'])
const sample=ref(0),texts=ref([...examples[0].texts]),count=ref(8),mode=ref('linear')
const options=reactive({...defaults}),index=ref(0),metric=ref('energy')
const running=ref(false),reason=ref(''),error=ref(''),active=ref(0),progress=ref(null)
const current=shallowRef(null),rows=ref([]),histories=ref([]),round=ref(0),curve=ref([])
const format=x=>Number.isFinite(x)?x.toFixed(6):'—'
const comparing=ref(false),electronic=shallowRef([]),site=ref(0),spectrum=ref('total'),live=ref([])
const compareColors=['#12858e','#cc7e25','#9273cf','#b43d68']
const tracks=key=>electronic.value.map((r,i)=>({color:compareColors[i],data:r[key],selected:r.i===index.value}))
const metadata=shallowRef(null),measures=ref([]),cache=new Map(),saved=ref(0),reused=ref(0),seconds=ref(0),completed=ref(0)
let started,planned
function clearSaved(){cache.clear();saved.value=0;seconds.value=0;reused.value=0}
const messages={
  scf:'電子状態の比較で SCF が収束しませんでした。',grid:'電子密度の格子が異なります。',mask:'固定する原子の ID・元素順と座標を確認してください。追加状態を含め全構造で固定原子の位置をそろえてください。',
  empty:'構造を貼り付けるか、ファイルを選んでください。',kinetics:'温度、試行周波数、乱数シードと探索条件の範囲を確認してください。',
  format:'CIF または元素名付き POSCAR の形式を確認してください。',
  species:'POSCAR に元素名の行を追加してください。',occupancy:'部分占有は扱えません。規則配置を入力してください。',
  size:'1 ファイル 1 MB、対称操作で展開後 24 原子までです。',
  cellStep:'相隣る点で格子が大きく変わります。点数を増やしてください。',
  shape:'格子形状・体積または原子間距離を確認してください。0.65 Å 未満の原子対は扱えません。',
  pair:'両端の元素と元素ごとの原子数をそろえてください。',identical:'両端が周期境界を考慮すると同一です。',
  hand:'両端の軸の対応と右手系・左手系をそろえてください。',count:'点数は 3 ～ 31 の整数です。',
  variable:'経路緩和・KMC では格子を初状態または終状態に固定してください。',
  settings:'DFT または経路緩和の条件が範囲外です。',moment:'初期磁気モーメントの絶対値は価電子数未満にしてください。',
  memory:'推定メモリが 300 MB を超えるか FFT 格子が上限を超えます。カットオフや k 点分割を下げてください。',
  basis:'平面波が不足しています。カットオフを上げてください。',numeric:'SCF が不安定です。混合率などを調整してください。',
  unstable:'経路の接線または力を計算できません。原子の対応を確認してください。',
  wasm:'DFT の計算エンジンを読み込めませんでした。',file:'ファイルを読み込めませんでした。'
}
const message=code=>code.startsWith('element:')?'擬ポテンシャルがない元素　'+code.slice(8):messages[code]||code
const statuses={relax:'端点の力が未収束です。経路緩和を開始せず停止しました。',merged:'緩和後の両端が同一状態の許容差内です。経路計算を停止しました。',relaxed:'両端の緩和が完了しました。',kinetic:'KMC 完了',noevent:'採用可能な遷移がありません。探索・収束条件を確認してください。',clock:'待ち時間を数値で表せません。温度と障壁を確認してください。',start:'初状態を緩和できませんでした。',scan:'全点で SCF 収束',converged:'経路収束',limit:'経路未収束 · 反復上限',scf:'SCF 未収束 · 条件を見直してください。',stop:'計算を中止しました。'}
const methods=[
 ['scan','DFT 経路走査','補間した各点で電子状態を求め、格子変形を含む経路の E と F を比較します。'],
 ['neb','NEB','両端を固定し、中間構造を緩和します。直線補間から原子の軌跡と障壁がどう変わるかを調べます。'],
 ['ci','CI-NEB','NEB の予備緩和後、最高エネルギーの内部点を鞍点に近づけます。両方向の障壁と最大力を確認します。'],
 ['otf','オンザフライ KMC','入力した構造を状態と仮定し、初めて訪れた状態からの経路を CI-NEB で計算します。逆方向にも同じ鞍点を使います。'],
 ['off','Off-lattice KMC','入力構造を DFT の力で緩和し、初訪問時には原子をランダムに変位させて新しい状態も探索します。候補間の障壁を CI-NEB で求めます。']
]
const kinetic=computed(()=>isKinetic(options.method))
const catalogue=shallowRef(null),kineticView=ref(null),phase=ref(''),edge=ref('')
const names=['初状態 A','終状態 B','追加状態 C','追加状態 D']
const sources=ref([]),issues=ref([]),loading=ref([]),requests=[]
const entries=computed(()=>texts.value.slice(0,kinetic.value?4:2).map((text,i)=>{
  if(loading.value[i])return {error:'読み込み中…'}
  if(issues.value[i])return {error:issues.value[i]}
  try{return {image:endpoint(text)}}
  catch(e){return {error:message(e.message)+(e.cause?.message?' '+e.cause.message:'')}}
}))
const suggestion=computed(()=>{
  if(metadata.value||sample.value!==-1||texts.value.length!==2)return null
  try{
    const [a,b]=entries.value.map(e=>e.image)
    const {indices,image}=matchAtoms(a,b)
    const changes=indices.flatMap((j,i)=>j===i?[]:[(i+1)+'→'+(j+1)])
    return changes.length?{changes:changes.join('、'),text:poscar(image,'matched endpoint')}:null
  }catch{return null}
})
const previousEnd=ref('')
function reorder(){
  const next=suggestion.value.text
  edit(1)
  previousEnd.value=texts.value[1]
  texts.value[1]=next
}
const path=computed(()=>{
  const list=entries.value,bad=list.findIndex(x=>x.error)
  if(bad>=0)return {error:names[bad]+'　'+list[bad].error}
  try{
    const result=connect(list[0].image,list[1].image,count.value,mode.value)
    const extra=list.slice(2).map(({image},i)=>{
      const base=result.images[0].base
      if(norm(sub(base.flat(),image.base.flat()))>1e-7)throw Error(names[i+2]+' は共通格子にそろえてください。')
      return connect(result.images[0],image,3).images.at(-1)
    })
    return {...result,extra,mobile:mobileMask(metadata.value,texts.value)}
  }catch(e){return {error:message(e.message)}}
})
const parameters=computed(()=>({...options,mobile:path.value.mobile,additional:path.value.extra?.length||0}))
const budget=computed(()=>{
  if(path.value.error)return {}
  try{
    if(path.value.mobile&&path.value.extra.length)validateMask([path.value.images[0],...path.value.extra],path.value.mobile)
    return setup(path.value.images,parameters.value)
  }
  catch(e){return {error:message(e.message)}}
})
const images=computed(()=>current.value||path.value.images||[])
const image=computed(()=>images.value[index.value])
const preview=computed(()=>image.value&&{...sourceCell(image.value),xc:options.xc})
const displacements=computed(()=>{
  const origin=images.value[0],to=image.value
  return to.atoms.map(({s,p},i)=>{
    const dr=sub(cart(to.base,p),cart(origin.base,origin.atoms[i].p))
    return [s+' #'+(metadata.value?.ids[i]??i+1)+(path.value.mobile?.[i]===false?' 固定':''),...dr,norm(dr)]
  })
})
const plane=ref([0,1]),atomB=ref(1)
watch([site,()=>image.value?.atoms.length],([a,n])=>{
  if(n>1&&(atomB.value>=n||atomB.value===a))atomB.value=a===0?1:0
},{immediate:true})
const planes=[[0,1],[0,2],[1,2]]
const pairDistances=computed(()=>images.value.map(({base,atoms})=>{
 const a=atoms[site.value],b=atoms[atomB.value]
 return a&&b?norm(cart(base,nearest(base,sub(a.p,b.p)))):null
}))
const paths=computed(()=>{
 const [a,b]=plane.value
 return images.value[0]?.atoms.map((atom,j)=>({dots:true,color:j===site.value?'#c16021':'#36879a',data:images.value.map(({base,atoms})=>{
   const v=cart(base,atoms[j].p);return [v[a],v[b]]
 })}))||[]
})
const recommended=computed(()=>preview.value&&referenceEV(preview.value))
const history=computed(()=>comparing.value?live.value:histories.value[running.value?active.value:index.value]||[])
const last=computed(()=>history.value.at(-1))
const complete=computed(()=>rows.value.length>0&&rows.value.every(r=>r?.converged))
const values=computed(()=>rows.value.map(r=>r?.converged?r.step[metric.value]:null))
const initial=shallowRef(null)
const showLive=ref(true),showInitial=ref(true),overlay=ref(false),graphType=ref('path')
const otherMetric=computed(()=>metric.value==='free'?'energy':'free')
const energyLines=computed(()=>[
 {key:metric.value,color:'#12858e',dots:true},
 ...(overlay.value?[{key:otherMetric.value,color:'#9273cf',dash:[6,4],dots:true}]:[])
])
const legend=computed(()=>[
 ...(initial.value&&showInitial.value?[{color:'#cf8835',label:metric.value==='free'?'緩和前の ΔF':'緩和前の ΔE'}]:[]),
 ...energyLines.value.map(line=>({...line,label:line.key==='free'?'ΔF':'ΔE'}))
])
function deltaAt(r,key){
  return r?.converged&&rows.value[0]?.converged?r.step[key]-rows.value[0].step[key]:null
}
const byLength=ref(true)
const initialArc=shallowRef([])
const arc=computed(()=>distances(images.value))
const position=i=>byLength.value?arc.value[i]:i+1
function pickPoint(x){
  index.value=images.value.reduce((best,_,i)=>Math.abs(position(i)-x)<Math.abs(position(best)-x)?i:best,0)
}
const profile=computed(()=>{
  const series=[]
  if(values.value[0]==null)return series
  if(initial.value&&showInitial.value){
    const key=metric.value
    series.push({...legend.value[0],data:initial.value.map((r,i)=>[byLength.value?initialArc.value[i]:i+1,r[key]-values.value[0]])})
  }
  for(const line of energyLines.value){
    // Never connect across an unconverged or missing image.
    rows.value.forEach((r,i)=>{
      if(!r?.converged)return
      if(!i||!rows.value[i-1]?.converged)series.push({...line,data:[]})
      series.at(-1).data.push([position(i),deltaAt(r,line.key)])
    })
  }
  return series
})
// Keep one converged profile per method for the same input pair.
const profiles=shallowRef([]),comparisonPlot=ref()
watch(()=>texts.value.slice(0,2),()=>{profiles.value=[]},{flush:'sync'})
function rememberProfile(){
  const i=methods.findIndex(([id])=>id===options.method)
  const item={method:options.method,label:methods[i][1],color:compareColors[i],dots:true,
    mode:path.value.same?'common':mode.value,settings:budget.value.settings,
    endpoints:[images.value[0],images.value.at(-1)].map(x=>x.atoms.map(a=>a.p)),
    steps:rows.value.map(({step})=>({energy:step.energy,free:step.free}))}
  profiles.value=[...profiles.value.filter(r=>r.method!==item.method),item]
}
const different=computed(()=>new Set(profiles.value.map(r=>JSON.stringify([r.mode,r.settings,r.endpoints]))).size>1)
const hiddenMethods=ref([])
const visibleProfiles=computed(()=>profiles.value.filter(r=>!hiddenMethods.value.includes(r.method)))
watch(profiles,()=>{hiddenMethods.value=[]})
const comparison=computed(()=>visibleProfiles.value.map(r=>({...r,data:r.steps.map((v,i)=>
  [i/(r.steps.length-1),v[metric.value]-r.steps[0][metric.value]])})))
const maximum=computed(()=>Math.max(...values.value))
const peak=computed(()=>values.value.indexOf(maximum.value))
watch(peak,()=>{electronic.value=[]})
const estimate=computed(()=>{
  if(!seconds.value||!running.value||kinetic.value||comparing.value)return ''
  const remaining=Math.max(0,planned-completed.value-reused.value)*seconds.value
  return remaining>=3600?(remaining/3600).toFixed(1)+' 時間':Math.ceil(remaining/60)+' 分'
})
const moving=computed(()=>options.method!=='scan')
const limit=computed(()=>curve.value.at(-1))
let worker,nextEdge
const charts=computed(()=>[
 ...(profile.value.length?[['path','エネルギー経路']]:[]),
 ...(!kinetic.value&&profiles.value.length>1?[['compare','手法別の経路比較']]:[]),
 ...(curve.value.length>1?[['force','最大力の推移']]:[]),
 ...(!running.value&&last.value?[['scf','選択点の SCF 履歴']]:[])
])
const activeChart=computed(()=>charts.value.some(([k])=>k===graphType.value)?graphType.value:charts.value[0]?.[0])
function clear(){
  graphType.value='path'
  electronic.value=[];site.value=Math.max(0,metadata.value?.ids?.indexOf(metadata.value.center)??0)
  measures.value=[];reused.value=0
  catalogue.value=null;phase.value='';edge.value=''
  initial.value=null;current.value=null;reason.value='';error.value='';round.value=0
  progress.value=null;rows.value=[];histories.value=[];curve.value=[]
}
watch([texts,count,mode],()=>{index.value=0;clear()},{deep:true,flush:'sync'})
watch(options,clear,{flush:'sync'})
watch(moving,on=>{metric.value=on?'free':'energy'})
let scanMode='linear',fixedMode='initial'
function selectMethod(key){
  if(key===options.method)return
  if(!moving.value)scanMode=mode.value
  else if(mode.value!=='linear')fixedMode=mode.value
  options.method=key
  mode.value=moving.value?fixedMode:scanMode
}
function share(input){
  if(!input){
    if(sample.value<0||texts.value.length!==2)throw Error('private')
    if(path.value.error||budget.value.error)throw Error()
    return {sample:sample.value,count:count.value,mode:mode.value,options:{...options}}
  }
  const {sample:i,count:n,mode:m,options:o}=input
  if(!Number.isInteger(i)||!examples[i]||!['linear','initial','final'].includes(m)||!methods.some(([k])=>k===o.method)||
     (o.method!=='scan'&&m==='linear')||![1e-3,1e-4,1e-5,1e-6].some(t=>Math.abs(t-o.tolerance)<1e-14))throw Error()
  const next={}
  for(const [key,v] of Object.entries(defaults)){
    if(typeof o[key]!==typeof v||typeof v==='number'&&!Number.isFinite(o[key]))throw Error()
    next[key]=o[key]
  }
  const candidate=connect(...examples[i].texts.map(endpoint),n,m)
  setup(candidate.images,next)
  choose(i)
  Object.assign(options,next)
  mode.value=m;count.value=n
}
defineExpose({share})
function choose(i){
  previousEnd.value=''
  metadata.value=null;clearSaved();options.preRelax=false
  sample.value=i
  for(let j=0;j<4;j++)requests[j]=Symbol()
  sources.value=[];issues.value=[];loading.value=[]
  texts.value=i<0?['','']:[...examples[i].texts]
  scanMode='linear';fixedMode='initial'
  mode.value=moving.value?fixedMode:scanMode
}
onMounted(()=>{
  if(new URLSearchParams(location.search).get('from')!=='local-md')return
  window.history.replaceState(window.history.state,'',location.pathname)
  choose(-1)
  selectMethod('neb')
  try{
    const input=JSON.parse(sessionStorage.getItem('bussei:neb:input'))
    const pair=Array.isArray(input)?input:input?.texts
    sessionStorage.removeItem('bussei:neb:input')
    if(!Array.isArray(pair)||pair.length!==2||pair.some(t=>typeof t!=='string'||t.length>1_000_000))throw Error()
    metadata.value=input.metadata||null
    options.preRelax=!!metadata.value?.fixed?.length
    texts.value=pair
    sources.value=pair.map(t=>t.split('\n',1)[0])
  }catch{error.value='局所構造を取得できません。軌跡から2点をもう一度送ってください。'}
})
function light(){
  choose(3)
  Object.assign(options,{...defaults,method:options.method,steps:60})
  count.value=3
}
function edit(i){
  if(i<2)previousEnd.value=''
  requests[i]=Symbol();sources.value[i]='貼り付け・編集';issues.value[i]='';loading.value[i]=false
  if(i<2){sample.value=-1;metadata.value=null;clearSaved()}
}
function removeLast(){
  const i=texts.value.length-1
  edit(i);sources.value[i]='';texts.value.pop()
}
async function read(e,i){
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  edit(i)
  const id=requests[i]
  clear();index.value=0;loading.value[i]=true;sources.value[i]=file.name
  try{
    if(file.size>1_000_000)throw Error('size')
    const text=await file.text()
    if(requests[i]===id)texts.value[i]=text
  }catch(e){
    if(requests[i]===id){texts.value[i]='';issues.value[i]=message(e.message==='size'?'size':'file')}
  }finally{if(requests[i]===id)loading.value[i]=false}
}
function stop(status='stop'){
  worker?.terminate();worker=null;running.value=false;emit('busy',false);if(!comparing.value)reason.value=status
  comparing.value=false;progress.value=null
}
onBeforeUnmount(()=>worker?.terminate())
function fail(code){stop('');error.value=message(code)}
async function restore(e){
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  try{
    if(file.size>64e6)throw Error('file')
    const state=restorePath(JSON.parse(await file.text()))
    if(running.value)return
    choose(-1);Object.assign(options,state.settings)
    count.value=state.count;mode.value=moving.value&&state.mode==='linear'?'initial':state.mode;metadata.value=state.metadata
    texts.value=state.inputs
    for(const [key,value] of state.cache)cache.set(key,value)
    saved.value=cache.size
    sources.value=state.inputs.map(t=>t.split('\n',1)[0])
  }catch{error.value='経路データを復元できません。保存した経路走査・NEB の path.json を選択してください。'}
}
function sendDFT(){
  const label='経路 '+(index.value+1)+' / '+count.value+(metadata.value?' · '+texts.value[0].split('\n',1)[0]:'')
  try{openStructure('dft',poscar(image.value,label),'neb',budget.value.settings)}
  catch{error.value='新しいタブを開けません。ポップアップを許可してください。'}
}
function preset(key){
  options.preRelax=key!=='scan'
  selectMethod(key)
  count.value=key==='scan'?4:8
}
function start(endsOnly=false,compare=false){
  if(running.value||path.value.error||budget.value.error)return
  const selected=index.value
  comparing.value=compare
  if(compare){electronic.value=[];error.value='';live.value=[]}
  else clear()
  running.value=true;emit('busy',true)
  planned=endsOnly?2*(options.relax+1):budget.value.limit
  active.value=0;if(!compare)index.value=0;started=performance.now();seconds.value=0;completed.value=0
  try{
    const w=new Worker(new URL('./band.worker.mjs',import.meta.url),{type:'module'})
    worker=w
    w.onerror=()=>{if(worker===w)fail('wasm')}
    w.onmessage=({data:d})=>{
      if(worker!==w)return
      if(compare){
        if(d.stage==='point'){active.value=index.value=d.i;live.value=[];progress.value=null}
        if(d.stage==='iteration')live.value.push(d.step)
        if(d.stage==='scf')progress.value=d
        if(d.stage==='error')fail(d.code)
        if(d.stage==='compared'){electronic.value=d.results;index.value=selected;stop()}
        return
      }
      if(d.stage==='save'){
        cache.set(d.key,d.entry);saved.value=cache.size;completed.value++
        seconds.value=(performance.now()-started)/1000;started=performance.now()
      }else if(d.stage==='reuse'){
        reused.value++
      }else if(d.stage==='endpoint'){
        phase.value=(d.i?'終':'初')+'状態の緩和 · 更新 '+d.iteration
        progress.value=null;active.value=index.value=d.i
        current.value=images.value.map((x,i)=>i===d.i?d.image:x)
        histories.value[d.i]=[]
      }else if(d.stage==='measure'){
        measures.value.push(d)
      }else if(d.stage==='relaxed'){
        current.value=d.images
      }else if(d.stage==='quench'){
        phase.value=d.source+' · 構造緩和 '+d.iteration;progress.value=null
      }else if(d.stage==='edge'){
        phase.value='CI-NEB';nextEdge=String.fromCharCode(65+d.a)+' → '+String.fromCharCode(65+d.b)
      }else if(d.stage==='jump'){
        phase.value='遷移 '+String.fromCharCode(65+d.event.from)+' → '+String.fromCharCode(65+d.event.to)
      }else if(d.stage==='catalogue'){
        catalogue.value=d
      }else if(d.stage==='round'){
        if(!kinetic.value)phase.value=''
        if(!d.iter){initial.value=null;curve.value=[];edge.value=kinetic.value?nextEdge:''}
        if(d.iter===1){initialArc.value=arc.value;initial.value=rows.value.map(r=>r.step)}
        current.value=d.images;round.value=d.iter;rows.value=d.rows
        histories.value=d.rows.map((r,j)=>r?histories.value[j]:[])
      }else if(d.stage==='start'){
        active.value=index.value=d.i;progress.value=null
      }else if(d.stage==='scf')progress.value=d
      else if(d.stage==='iteration')histories.value[active.value].push(d.step)
      else if(d.stage==='row')rows.value[d.i]=d.row
      else if(d.stage==='residual')curve.value.push(d)
      else if(d.stage==='error')fail(d.code)
      else if(d.stage==='end'){
        stop(d.reason)
        if(!kinetic.value&&complete.value&&['scan','converged'].includes(d.reason))rememberProfile()
        if(!rows.value.length)return
        if(complete.value)index.value=peak.value
        else index.value=Math.max(0,rows.value.findIndex(r=>!r?.converged))
      }
    }
    if(compare){
      const indices=[...new Set([0,peak.value,images.value.length-1,index.value])].sort((a,b)=>a-b)
      w.postMessage({images:images.value,options:parameters.value,indices,site:site.value})
      return
    }
    w.postMessage({images:path.value.images,options:{...parameters.value,endsOnly},extra:path.value.extra,
      entries:kinetic.value?null:[...cache]})
  }catch{fail('wasm')}
}
const label=i=>'image-'+String(i+1).padStart(2,'0')
function pathTable(){
  return [['image','round','status','E_eV','F_eV','deltaE_eV','deltaF_eV','SCF','residual','linear_E_eV','linear_F_eV'],
    ...rows.value.map((r,i)=>[i+1,round.value,r?(r.converged?'converged':'unconverged'):'pending',
      r?.step.energy,r?.step.free,deltaAt(r,'energy')??'',deltaAt(r,'free')??'',r?.step.it,r?.step.residual,
      initial.value?.[i].energy,initial.value?.[i].free])]
}
const structure=ref(null),pathPlot=ref(null),relaxPlot=ref(null)
const files=computed(()=>{
  const items=images.value.map((x,i)=>file(label(i)+'/POSCAR','',()=>poscar(x,label(i))))
  items.push(jsonFile('path.json','条件・履歴 JSON',()=>({version:1,count:count.value,metadata:metadata.value,measures:measures.value,
    cache:kinetic.value?[]:[...cache],mode:mode.value,options,round:round.value,
    inputs:texts.value.slice(0,entries.value.length),edge:edge.value,status:running.value?'running':reason.value||'input',image:index.value+1,metric:metric.value,
    rows:rows.value,linear:initial.value,scf:histories.value,relaxation:curve.value})),
    file(label(index.value)+'.png','選択構造 PNG',()=>canvasPng(structure.value.$el.querySelector('canvas'))))
  if(electronic.value.length)items.push(jsonFile('electronic.json','DOS・面平均密度 JSON',()=>({
    site:site.value+1,id:metadata.value?.ids[site.value],sigma_eV:.15,results:electronic.value})))
  if(rows.value.length)items.push(file('path.csv','各点のエネルギー CSV',pathTable))
  if(histories.value.some(h=>h?.length))items.push(file('scf.csv','SCF 履歴 CSV',()=>[
    ['image','iteration','E_eV','F_eV','delta_eV','residual'],
    ...histories.value.flatMap((h,i)=>(h||[]).map(s=>[i+1,s.it,s.energy,s.free,s.delta,s.residual]))]))
  if(profile.value.length)items.push(plotFile('path.png','経路 PNG',()=>pathPlot.value.$el,
    overlay.value?'始点からの ΔE と ΔF':metric.value==='energy'?'全エネルギー差':'自由エネルギー差',legend.value))
  if(!kinetic.value&&profiles.value.length>1)items.push(
    plotFile('comparison.png','経路比較 PNG',()=>comparisonPlot.value.$el,'経路比較',comparison.value),
    file('comparison.csv','経路比較 CSV',()=>[['method','cell','fraction','E_eV','F_eV','deltaE_eV','deltaF_eV'],
      ...profiles.value.flatMap(r=>r.steps.map((v,i)=>[r.method,r.mode,i/(r.steps.length-1),v.energy,v.free,v.energy-r.steps[0].energy,v.free-r.steps[0].free]))]),
    jsonFile('comparison.json','',()=>profiles.value))
  if(curve.value.length)items.push(file('relaxation.csv','経路緩和 CSV',()=>[
    ['iteration','max_force_eV_A','climbing'],...curve.value.map(s=>[s.iter,s.residual,s.climb])]))
  if(curve.value.length>1)items.push(plotFile('relaxation.png','経路緩和 PNG',()=>relaxPlot.value.$el,'最大力の推移'))
  if(catalogue.value&&kineticView.value)items.push(...kineticView.value.files)
  return items
})
</script>
<template>
 <div class="lab crystal-path">
  <h2 class="section-title">計算方法</h2>
  <div class="choices method-tabs" aria-label="共通の結晶構造と DFT を使う計算方法">
   <button v-for="[key,title] in methods" :key="key" :data-method="key" :disabled="running" :aria-pressed="options.method===key" @click="selectMethod(key)">{{title}}</button>
  </div>
  <p class="method-desc">{{methods.find(m=>m[0]===options.method)[2]}}</p>
  <p v-if="!running&&rows.length" class="minor">条件を変更すると現在の結果は消えます。必要なデータは先に保存してください。</p>
  <div class="run-panel">
    <strong>{{methods.find(m=>m[0]===options.method)[1]}} · {{count}} 点{{running?' · 計算中':''}}</strong>
    <button v-if="!running" class="action run" :disabled="!!(path.error||budget.error)" @click="start()">計算開始</button>
    <button v-else class="action" @click="stop()">計算中止</button>
  </div>
  <div class="workbench">
   <section class="editor">
    <fieldset :disabled="running">
     <h2>結晶と経路</h2>
     <label>例題・手入力
      <select :value="sample" @change="choose(Number($event.target.value))">
       <option v-for="(ex,i) in examples" :key="i" :value="i">{{ex.name}}</option>
       <option value="-1">手入力 · CIF / POSCAR / CONTCAR</option>
      </select>
     </label>
     <p v-if="sample>=0">{{examples[sample].note}}</p>
     <button class="action" v-if="moving" @click="light">H₂ で試す（3 点・DFT 初期値・最大 60 更新）</button>
     <div class="controls">
      <label>点数（両端含む）<input v-model.number="count" type="number" min="3" max="31"></label>
      <label>格子<select v-model="mode"><option v-if="!moving" value="linear">線形補間</option><option value="initial">初状態に固定</option><option value="final">終状態に固定</option></select></label>
     </div>
     <p v-if="path.images&&!path.same" class="minor">{{path.variable?'格子ベクトルと分率座標を補間します。':'共通の格子に両端の分率座標を移します。入力した一方のセルが変わります。'}}</p>
     <p class="minor" v-if="metadata">MD 局所構造 · 中心 #{{metadata.center}} · 半径 {{metadata.radius}} Å · 固定 {{metadata.fixed.map(id=>'#'+id).join(' ')||'なし'}}。端点のテキストを編集すると ID と拘束の引き継ぎは解除されます。</p>
     <div v-if="metadata" class="row">
      <button class="action" @click="preset('scan')">4点走査</button>
      <button class="action" @click="preset('neb')">端点緩和 → 8点 NEB</button>
      <button class="action" @click="preset('ci')">端点緩和 → 8点 CI-NEB</button>
     </div>
     <details :open="sample===-1||texts.length>2||entries.some(x=>x.error)" class="fold inputs">
      <summary>構造ファイルの読み込み・テキスト入力</summary>
      <p class="minor">CIF・元素名付き POSCAR / CONTCAR を各 1 MB、展開後 24 原子まで。全占有の構造を使い、同元素の原子順と軸をそろえてください。Selective dynamics の拘束は適用しません。</p>
      <div v-for="(entry,i) in entries" :key="i">
       <label>{{names[i]}}<input type="file" :aria-label="names[i]+' ファイル'" @change="read($event,i)"></label>
       <textarea v-model="texts[i]" :aria-label="names[i]+' CIF / POSCAR'" spellcheck="false" rows="5" placeholder="CIF / POSCAR" @input="edit(i)"/>
       <p class="input-state" :class="{problem:entry.error}" aria-live="polite">{{sources[i]||'入力欄'}} · {{entry.error||(entry.image.atoms.length+' 原子 · '+[...new Set(entry.image.atoms.map(a=>a.s))].join(' / '))}}</p>
      </div>
     </details>
     <div v-if="suggestion&&!running" class="minor">
      最短移動の対応候補（初→終、原子番号） {{suggestion.changes}}。原子交換を調べる場合は記載順を維持してください。
      <button class="action" @click="reorder">候補を終状態に適用</button>
     </div>
     <button class="action" v-if="previousEnd&&!running" @click="texts[1]=previousEnd;previousEnd=''">元の終状態に戻す</button>
     <div class="row" v-if="kinetic">
      <button class="action" v-if="texts.length<4" @click="texts.push('')">＋ 遷移先を追加</button>
      <button class="action" v-if="texts.length>2" @click="removeLast">最後の追加状態を削除</button>
     </div>
     <details class="fold"><summary>保存した計算・MD 軌跡から読み込む</summary>
     <p><a href="/tools/gst225?frame=179&atom=167&pair=1#extract">GST225 から2点を切り出す</a> · <a href="/tools/trajectory#extract">MD 軌跡から選ぶ</a></p>
     <label>計算を復元（path.json）<input type="file" accept=".json" @change="restore"></label>
     </details>
     <details class="fold">
      <summary>DFT 条件<small>{{options.xc}} · {{options.ev}} eV · {{options.mesh}}³ k 点 · {{options.spin?'スピン分極':'非分極'}}</small></summary>
     <p class="minor">擬ポテンシャル　{{options.xc==='PBE'?'GTH-PBE':'GTH-PADE'}}（CP2K 配布データ）</p>
     <div class="controls">
      <label>交換相関<select v-model="options.xc"><option>PBE</option><option>LDA</option></select></label>
      <label>k 点分割<select v-model="options.mesh"><option v-for="i in 8" :key="i" :value="i">{{i}} × {{i}} × {{i}}</option></select></label>
      <label>カットオフ (eV)<input type="number" v-model.number="options.ev" min="108.846" max="4000" step="any"></label>

       <label>スピン分極<select v-model="options.spin"><option :value="false">なし</option><option :value="true">あり</option></select></label>
       <label v-if="options.spin">初期値 (μB)<input type="number" v-model.number="options.moment" step=".1"></label>
     </div>

     </details>
     <details class="fold"><summary>SCF 収束条件・占有幅・空バンド<small>最大 {{options.iterations}} 回 · しきい値 {{options.tolerance}}</small></summary>
      <div class="controls">
      <label>SCF 最大反復数<input type="number" v-model.number="options.iterations" min="2" max="120"></label>
       <label>収束しきい値<select v-model="options.tolerance"><option v-for="i in [3,4,5,6]" :key="i" :value="10**(-i)">1e−{{i}}</option></select></label>
       <label>密度混合率<input type="number" v-model.number="options.mix" min=".05" max=".9" step=".01"></label>
       <label>占有幅 (eV)<input type="number" v-model.number="options.smear" min=".005" max="1" step=".005"></label>
       <label>空バンド数<input type="number" v-model.number="options.bands" min="2" max="12"></label>
      </div>
     </details>
     <details v-if="moving" class="fold">
      <summary>経路緩和の条件<small>最大 {{options.steps}} 回 · {{options.tol}} eV/Å{{!kinetic&&options.preRelax?' · 端点緩和あり':''}}</small></summary>
     <template v-if="moving&&!kinetic">
      <label>経路計算の前処理<select v-model="options.preRelax"><option :value="false">入力した両端を使う</option><option :value="true">DFT の力で両端を緩和</option></select></label>
      <div class="controls" v-if="options.preRelax">
       <label>端点ごとの更新上限<input type="number" min="1" max="200" v-model.number="options.relax"></label>
       <label>同一状態の許容差 (Å)<input type="number" min=".001" max="1" step=".01" v-model.number="options.merge"></label>
      </div>
     <p class="minor" v-if="options.preRelax">下の最大力で両端の収束を判定し、緩和後の構造間を再補間します。同一状態と判定した場合は停止します。</p>
     </template>
     <div v-if="moving" class="controls">
      <label>ばね (eV/Å²)<input type="number" v-model.number="options.spring" min=".01" max="20" step=".1"></label>
      <label>最大力 (eV/Å)<input type="number" v-model.number="options.tol" min=".001" max="1" step=".01"></label>
      <label>最大更新回数<input type="number" v-model.number="options.steps" :min="options.method==='neb'?1:2" max="200"></label>
     </div>
     <p v-if="moving" class="minor">経路ごとに両端を固定し、内部点を緩和します。判定には電子の自由エネルギー F を使います。両端の格子が異なる場合は上で指定した格子に固定します。</p>
    <button v-if="moving&&!kinetic&&options.preRelax&&!running" class="action" :disabled="!!(path.error||budget.error)" @click="start(true)">両端だけ緩和</button>
     </details>
     <details v-if="kinetic" class="fold">
      <summary>KMC の条件<small>{{options.temperature}} K · {{options.jumps}} 回 · シード {{options.seed}}</small></summary>
      <div class="controls">
       <label>温度 (K)<input type="number" v-model.number="options.temperature" min="1" max="5000"></label>
       <label>試行周波数 (s⁻¹)<input type="number" v-model.number="options.frequency" min="1" max="1e17"></label>
       <label>遷移回数<input type="number" v-model.number="options.jumps" min="1" max="500"></label>
       <label>乱数シード<input type="number" v-model.number="options.seed" min="0" max="4294967295"></label>
       <template v-if="options.method==='off'">
        <label>探索数 / 状態<input type="number" v-model.number="options.trials" min="1" max="8"></label>
        <label>最大変位 (Å)<input type="number" v-model.number="options.kick" min=".01" max="2" step=".05"></label>
        <label>緩和更新上限<input type="number" v-model.number="options.relax" min="1" max="200"></label>
        <label>同一状態の許容差 (Å)<input type="number" v-model.number="options.merge" min=".001" max="1" step=".01"></label>
       </template>
      </div>
      <p class="minor" v-if="options.method==='otf'">2 状態では往復し、待ち時間が変動します。競合する経路を調べるには、同じ格子の状態 C・D を追加してください。端点の安定性は別途確認してください。</p>
      <p class="minor" v-else>最大 8 状態。構造緩和にも上の最大力を使います。探索数と乱数シードを変え、見落としを調べてください。計算量は状態数とともに増えます。</p>
     </details>
      <p v-if="kinetic" class="minor">採用条件は SCF・CI-NEB の収束、両端より高い内部ピーク、途中に明瞭な極小がないことです。速度は一定の試行周波数を仮定した推定値です。</p>
    </fieldset>
    <p v-if="image&&options.ev<recommended" class="minor">試算用の低いカットオフです。DFT ページの目安は {{recommended}} eV です。k 点と併せて収束性を確認してください。</p>
    <p v-if="budget.limit" class="minor">最大 {{budget.limit}} 回の SCF · 推定 {{budget.memory}} MB / 点</p>
    <p v-if="saved&&!kinetic" class="minor">収束済み {{saved}} 件 · 同じ構造・DFT 条件の結果を再利用します。{{seconds>0?'直近 '+seconds.toFixed(1)+' 秒 / SCF':''}}
     <button v-if="!running" class="action" @click="clearSaved">再利用データを消去</button></p>
    <p v-if="error||path.error||budget.error" class="problem" role="alert">{{error||path.error||budget.error}}</p>
   </section>
   <section class="answers">
    <template v-if="image">
     <div class="bar">
      <h2>{{running?'計算中':catalogue||current?'計算結果':'生成した経路'}}</h2>
     </div>
     <div v-if="running||reason" class="strip" role="status">
      <b>{{comparing?'電子状態の比較中':running?'計算中':statuses[reason]}}</b>
      <div v-if="phase&&running">{{phase}}</div>
      <div v-if="reused">SCF 再利用 {{reused}} 件</div>
      <div v-if="estimate">直近の SCF 時間で残りの全更新を行った場合の目安　約 {{estimate}}</div>
      <span v-if="moving&&rows.length"> · 更新 {{round}} / {{options.steps}}</span>
      <span v-if="running&&rows.length"> · {{active+1}} / {{count}} 点</span>
      <div v-if="running&&progress">SCF {{progress.it}} / {{options.iterations}} · k{{options.spin?' × spin':''}} {{progress.index}} / {{progress.count}}</div>
      <div v-if="limit">{{limit.climb?'CI-NEB':'NEB'}} · {{limit.iter}} · 最大力 {{limit.residual.toExponential(3)}} eV/Å</div>
     </div>
     <details v-if="measures.length" :open="!rows.length">
      <summary>端点緩和 · 最大力 {{measures.at(-1).residual.toExponential(3)}} eV/Å</summary>
      <div class="scroll" style="max-height:180px"><table>
       <thead><tr><th>端点</th><th>更新</th><th>F (eV)</th><th>最大力 (eV/Å)</th></tr></thead>
       <tbody><tr v-for="d in measures" :key="d.i+'-'+d.iteration"><td>{{d.i?'終':'初'}}</td><td>{{d.iteration}}</td><td>{{format(d.energy)}}</td><td>{{d.residual.toExponential(3)}}</td></tr></tbody>
      </table></div>
     </details>
     <KineticResults v-if="catalogue" ref="kineticView" :data="catalogue" :options="options"/>
     <h2 v-if="kinetic&&current">最後に計算した経路　{{edge}}</h2>
     <div class="rail">
      <button v-for="(_,i) in images" :key="i" :aria-pressed="index===i" :class="{ok:rows[i]?.converged,bad:rows[i]&&!rows[i].converged}" @click="index=i">{{i+1}}</button>
     </div>
     <div class="row">
      <b>{{index===0?'初状態':index===count-1?'終状態':'中間構造'}}　{{index+1}} / {{count}}</b>
      <input type="range" v-model.number="index" min="0" :max="count-1" aria-label="構造を選択">
      <button class="action" :disabled="running||!!budget.error" @click="sendDFT">選択した点を DFT へ</button>
      <button class="action" @click="download(label(index)+'.vasp',poscar(image,label(index)))">POSCAR ↓</button>
     </div>
     <div v-if="running&&last&&(!kinetic||phase==='CI-NEB')" class="live">
      <b>点 {{active+1}} · SCF {{last.it}}</b>
      <label v-if="profile.length" class="show-live"><input type="checkbox" v-model="showLive">SCF 反復を表示</label>
      <ScfHistory v-if="showLive||!profile.length" :history="history"/>
      <p>E = {{format(last.energy)}} eV · |ΔF| = {{last.delta?.toExponential(2)??'—'}} eV · R = {{last.residual.toExponential(2)}}</p>
     </div>
      <div v-if="complete&&!kinetic" class="strip">
       {{metric==='free'?'ΔF':'ΔE'}} · 最高点 {{peak+1}} · 始点から {{format(maximum-values[0])}} eV · 終点から {{format(maximum-values.at(-1))}} eV
       <div v-if="!peak||peak===count-1">最高点が端点です。内部の鞍点は確認できません。</div>
       <div v-else-if="reason!=='converged'">経路上の標本点での差です。鞍点は未確認です。</div>
      </div>
     <div v-if="charts.length&&!running" class="chart-picker">
      <label>グラフ<select :value="activeChart" @change="graphType=$event.target.value">
       <option v-for="[key,title] in charts" :key="key" :value="key">{{title}}</option>
      </select></label>
      <label v-if="activeChart==='path'||activeChart==='compare'">エネルギー
       <select v-model="metric"><option value="energy">全エネルギー E</option><option value="free">自由エネルギー F</option></select>
      </label>
     </div>
     <div v-if="profile.length" v-show="running?!showLive||!last:activeChart==='path'">
      <div class="row checks">
       <label><input type="checkbox" v-model="byLength">累積変位を横軸にする</label>
       <label><input type="checkbox" v-model="overlay">{{metric==='free'?'ΔE':'ΔF'}} を重ねる</label>
       <label v-if="initial"><input type="checkbox" v-model="showInitial">緩和前を重ねる</label>
      </div>
      <PathPlot ref="pathPlot" v-if="profile.length" :series="profile" :cursor="position(index)" selectable :xlabel="byLength?'s (Å)':'Image'" :ylabel="overlay?'ΔE, ΔF (eV/cell)':metric==='energy'?'ΔE (eV/cell)':'ΔF (eV/cell)'" continuous @pick="pickPoint"/>
      <div class="row key">
       <b>点 {{index+1}}</b>
       <span v-for="line in legend" :key="line.label">
        <i :class="{dashed:line.dash}" :style="{color:line.color,background:line.dash?'transparent':line.color}"/>{{line.label}}
        <template v-if="line.key"> {{format(deltaAt(rows[index],line.key))}} eV</template>
       </span>
      </div>
      <p class="minor">点を選ぶと下の構造が変わります。{{byLength?'横軸は格子変形を含む 3N 次元の累積変位です。':'横軸は始点からの点番号です。'}}</p>
     </div>
     <div v-if="curve.length>1" v-show="!running&&activeChart==='force'">
      <PathPlot ref="relaxPlot" :series="[{color:'#12858e',dots:true,data:curve.map(r=>[r.iter,r.residual])}]" xlabel="Iteration" ylabel="Max force (eV/Å)"/>
     </div>
     <ScfHistory v-if="!running&&activeChart==='scf'&&last" :history="history"/>
     <div v-if="!kinetic&&profiles.length>1" v-show="!running&&activeChart==='compare'" class="comparison">
      <p v-if="different" class="problem">格子・端点または DFT 条件が異なります。障壁の差には計算手法以外の影響も含まれます。</p>
      <div class="row checks">
       <label v-for="r in profiles" :key="r.method">
        <input type="checkbox" :checked="!hiddenMethods.includes(r.method)" :style="{accentColor:r.color}"
         :disabled="visibleProfiles.length===1&&visibleProfiles.includes(r)"
         @change="hiddenMethods=$event.target.checked?hiddenMethods.filter(id=>id!==r.method):[...hiddenMethods,r.method]">
        {{r.label}} · {{r.steps.length}} 点 · {{({common:'共通格子',initial:'初状態固定',final:'終状態固定',linear:'格子補間'})[r.mode]}}
       </label>
      </div>
      <PathPlot v-if="profiles.length>1" ref="comparisonPlot" :series="comparison" xlabel="(i − 1) / (N − 1)" :ylabel="metric==='energy'?'ΔE (eV/cell)':'ΔF (eV/cell)'"/>
      <p class="minor">同じ入力構造で各手法の最新の収束結果を保持します。横軸は点番号を 0～1 に規格化し、縦軸は各始点を基準とします。</p>
      <button class="action" @click="profiles=[]">比較を解除</button>
     </div>
     <p v-if="!running&&!kinetic&&profiles.length===1" class="minor">{{profiles[0].label}} の経路を保持中です。同じ入力構造で別の手法が収束すると比較できます。<button class="action" @click="profiles=[]">比較を解除</button></p>
     <Structure ref="structure" compact :p="preview"/>
     <p class="minor">{{image.atoms.length}} 原子 · a, b, c = {{image.base.map(v=>norm(v).toFixed(4)).join(', ')}} Å</p>
     <details class="fold" v-if="rows.length"><summary>各点のエネルギーと SCF 反復数</summary>
      <div class="scroll">
       <table><thead><tr><th>点</th><th>E (eV)</th><th>F (eV)</th><th>SCF</th></tr></thead>
        <tbody><tr v-for="(r,i) in rows" :key="i" :class="{chosen:index===i}"><td><button @click="index=i">{{i+1}}</button></td>
         <td>{{format(r?.step.energy)}}</td><td>{{format(r?.step.free)}}</td><td>{{r?(r.converged?r.step.it:'未収束'):'—'}}</td></tr></tbody>
       </table>
      </div>
     </details>
     <details class="fold" v-if="complete&&!kinetic&&(!running||comparing)&&!path.variable">
      <summary>経路上の電子状態を比較（追加 SCF）</summary>
      <label>部分状態密度を調べる原子<select v-model="site" :disabled="running" @change="electronic=[]">
       <option v-for="(a,j) in image.atoms" :key="j" :value="j">{{a.s}} #{{metadata?.ids[j]??j+1}}</option>
      </select></label>
      <button class="action" :disabled="running" @click="start(false,true)">始点・最高点・選択点・終点を比較（追加 SCF）</button>
      <template v-if="electronic.length">
       <div class="row key"><button v-for="(r,j) in electronic" :key="j" class="action" :aria-pressed="index===r.i" @click="index=r.i"><i :style="{background:compareColors[j]}"/>点 {{r.i+1}} · μ {{r.mu.toFixed(3)}} eV</button></div>
       <label>表示量<select v-model="spectrum"><option value="total">全 DOS</option><option value="local">原子 PDOS</option><option value="delta">始点からの密度差</option></select></label>
       <PathPlot v-if="spectrum!=='delta'" :series="tracks(spectrum)" xlabel="E − μ (eV)" ylabel="DOS (1/eV)"/>
       <PathPlot v-else :series="tracks('delta').slice(1)" xlabel="w" ylabel="Δρ (e/Å³)"/>
       <p class="minor">各点の μ を 0 eV とし、幅 0.15 eV で平滑化。PDOS は共通の半径 {{electronic[0].radius.toFixed(3)}} Å 内の s・p・d 成分の和です。Δρ は同じ格子での価電子密度から始点を引いた ab 面平均です。原子の移動も含みます。</p>
      </template>
     </details>
     <details class="fold" v-if="image.atoms.length>1"><summary>移動軌跡・変位ベクトル・原子間距離</summary>
      <label>注目原子<select v-model.number="site" :disabled="running" @change="electronic=[]"><option v-for="(a,i) in image.atoms" :value="i">{{a.s}} #{{metadata?.ids[i]??i+1}}</option></select></label>
      <label>相手原子<select v-model.number="atomB"><option v-for="(a,i) in image.atoms" :value="i" :disabled="i===site">{{a.s}} #{{metadata?.ids[i]??i+1}}</option></select></label>
      <div class="row"><button class="action" v-for="(p,j) in planes" :aria-pressed="p[0]===plane[0]&&p[1]===plane[1]" @click="plane=p">{{['xy','xz','yz'][j]}}</button></div>
      <PathPlot :series="paths" :xlabel="'xyz'[plane[0]]+' (Å)'" :ylabel="'xyz'[plane[1]]+' (Å)'" :selected-index="index" vectors/>
      <p class="minor">白抜き＝始点、矢印＝始点から選択点、橙＝注目原子。横軸と縦軸の縮尺は同じです。</p>
      <template v-if="pairDistances[index]!=null&&site!==atomB">
       <p>選択点の最短距離 {{pairDistances[index].toFixed(4)}} Å</p>
       <PathPlot :series="[{color:'#167e97',dots:true,data:pairDistances.map((r,i)=>[i+1,r])}]" :cursor="index+1" xlabel="Image" ylabel="d (Å)" selectable @pick="index=Math.max(0,Math.min(count-1,$event-1))"/>
      </template>
     </details>
     <details class="fold"><summary>初状態からの原子変位（Å）</summary>
      <p v-if="path.variable" class="minor">格子の変形による変位も含みます。</p>
      <div class="scroll"><table>
       <thead><tr><th>原子</th><th>Δx</th><th>Δy</th><th>Δz</th><th>|Δr|</th></tr></thead>
       <tbody><tr v-for="[atom,...v] in displacements" :key="atom"><td>{{atom}}</td><td v-for="(x,i) in v" :key="i">{{x.toFixed(4)}}</td></tr></tbody>
      </table></div>
     </details>
     <details class="fold"><summary>選択した構造の分率座標</summary><pre>{{poscar(image,label(index))}}</pre></details>
     <details class="fold"><summary>構造・計算結果を保存（CSV・PNG・JSON・ZIP）</summary>
     <p class="minor">一括保存には各点の POSCAR と計算済みの履歴を含みます。{{kinetic?'':'中断後の再開には「条件・履歴 JSON」を保存し、上の「計算を復元」から読み込んでください。'}}</p>
     <SimulationFiles name="path" :items="files"/>
     </details>
    </template>
    <p v-else>両端の構造を入力すると、中間構造を自動生成します。</p>
   </section>
  </div>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped src="../simulation-ui.css"></style>
<style scoped>
.section-title{font-size:17px;font-weight:650;margin-bottom:10px}
.lab .fold>summary{margin:0}
.chart-picker{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px}
.checks label{display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer}
.show-live{display:flex;gap:6px;align-items:center}
.show-live input,.checks input{width:16px;height:16px;appearance:auto;margin:0;flex:none}
@media(max-width:500px){.chart-picker{grid-template-columns:1fr}}
fieldset{border:0;padding:0;margin:0;min-width:0}
input[type=file]{height:auto;padding:6px;font-size:13px;line-height:2;max-width:100%}
input::file-selector-button{font:inherit;border:0;border-radius:5px;color:var(--vp-button-brand-text);background:var(--vp-button-brand-bg);margin-right:8px;padding:0 8px;cursor:pointer}
.lab .input-state{overflow-wrap:anywhere;font-size:13px;margin:2px 0 16px}
.lab .method-tabs{margin:0;grid-template-columns:repeat(5,minmax(0,1fr))}
.lab .method-desc{margin:10px 0 20px;color:var(--vp-c-text-2)}
@media(max-width:760px){.lab .method-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}.method-tabs button:first-child{grid-column:1/-1}}
textarea,pre{width:100%;border:1px solid var(--line);border-radius:8px;padding:8px;font:13px/1.6 monospace;overflow:auto;white-space:pre;background:var(--vp-c-bg)}
textarea{resize:vertical}
.lab .controls{margin:10px 0}
.controls label{min-width:0}
label input,label select{margin-top:4px}
.rail{display:grid;grid-template-columns:repeat(auto-fit,minmax(35px,1fr));gap:5px}
.rail button{font-size:14px;border-radius:7px;padding:6px 0;background:var(--vp-c-bg);border:1px solid var(--line);border-bottom-width:3px}
.rail .ok{border-bottom-color:#17997a}
.rail .bad{border-bottom-color:#df6543}
.live,.scroll{margin:12px 0}
.key{justify-content:center;font-size:13px;font-variant-numeric:tabular-nums}
.key i.dashed{border-top:3px dashed currentColor}
.key i{display:inline-block;width:20px;height:3px;margin:0 6px 4px}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:13px}
td,th{padding:3px 6px;border-bottom:1px solid var(--line)}
td button{padding:2px 10px;color:var(--accent);font-weight:650}
.chosen{background:var(--vp-c-brand-soft)}
.run{font-size:16px;padding:9px 24px}
</style>
