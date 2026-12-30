<script setup>
import {downloadResult} from '../measure.mjs'
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {openStructure} from './structure-transfer.mjs'
function sendFeff(){
 const {atoms}=frame.value,L=box.value
 const note=L?'Lattice="'+[L[0],0,0,0,L[1],0,0,0,L[2]].join(' ')+'"':'finite'
 try{openStructure('feff',[atoms.length,note,...atoms.map(a=>[a.el,...a.r].join(' '))].join('\n'),'trajectory',{index:f.value.index,caption:'F'+f.value.t+(f.value.avg?' · 時間平均':'')})}
 catch{issue.value='1 MB の上限とポップアップの許可を確認してください。'}
}
import {axisViews,angles as viewAngles} from './axis-views.mjs'
import {ovitoPTM} from './trajectory-ovito.mjs'
function setAxis(indices){
 const [az,el]=viewAngles(indices.map((v,i)=>v*(box.value?.[i]||1)),true)
 Object.assign(f.value,{az,el})
}
import {ref,computed,shallowRef,watch,onMounted,onBeforeUnmount,nextTick,watchPostEffect,defineAsyncComponent} from 'vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import Plot from './md/Plot.vue'
import Spectrum from './TrajectoryPlot.vue'
import TrajectoryOrder from './TrajectoryOrder.vue'
import {averageFrame,angles,csp,hullFaces,fieldMap} from './trajectory-descriptors.mjs'
import {rings,ringView,occupancy,coordinationDefects,categories} from './trajectory-local.mjs'
import {gifEncoder} from './trajectory-gif.mjs'
import {commonNeighbors,fraction421,analyze,cellAt,displacement,parse} from './trajectory.mjs'
import {webm,capture} from './trajectory-video.mjs'
import {receiveTrajectory} from './trajectory-transfer.mjs'
import {diffusion,histogram,order,shell,strain,structureFactor} from './trajectory-metrics.mjs'
import {draw,geometry,colors,palette,ramp} from './trajectory-scene.mjs'
import {norm,rotate,sub} from './polytope.mjs'
import {growth,structures,teColors,teCut} from './trajectory-gst.mjs'
import teCache from './gst225-ptm.json'
import {runs as gapRuns,reference as loadGap} from './gst/reference.mjs'
const LocalCluster=defineAsyncComponent(()=>import('./LocalCluster.vue'))
const extracting=ref(false)
const fromParticles=ref(false)
function showLocal(i,center){
 jump(i);f.value.index=center;f.value.avg=0;f.value.near=true
 canvas.value.scrollIntoView({block:'center'})
}
async function openLocal(){
 stop()
 extracting.value=true
 await nextTick()
 document.getElementById('extract')?.scrollIntoView({block:'start'})
}

const teMode='結晶化（Te）'
const hasTe=ref(false)
const history=computed(()=>hasTe.value?growth(frames.value,teCache.rows,f.value.teLimit):null)
const region=computed(()=>history.value?.data[f.value.t])
const colorTe=computed(()=>mode.value===teMode)
const growthChart=computed(()=>{
 const rows=history.value.data
 const max=Math.max(5,Math.ceil(Math.max(...rows.map(r=>r.classified))/5)*5)
 const y=n=>91-82*n/max
 const line=key=>rows.map((r,i)=>[34+476*i/last.value,y(r[key])].join(',')).join(' ')
 return {max,all:line('classified'),largest:line('largest'),y}
})
function jump(i){stop();f.value.t=i}
function growthCSV(){
 csv('gst225-te',[['frame','source_frame','cut_A','rmsd_limit','Te_BCC','Te_FCC','Te_HCP','Te_other','largest_same_type'],
  ...history.value.data.map(({counts,largest},i)=>[i,frames.value[i].step,teCut,f.value.teLimit,...structures.map(k=>counts[k]),largest])])
}

const frames=shallowRef([]),source=ref(''),issue=ref(''),loading=ref(false),dragging=ref(false)
const f=ref({}),input=ref(),canvas=ref(),pasted=ref(''),playing=ref(false),recording=ref(false)
const pt=shallowRef(),pending=ref(''),video=ref(false)
function averaged(t){
 const v=f.value
 if(!v.avg)return frames.value[t]
 const manual=v.box.trim()?v.box.trim().split(/[,\s]+/).map(Number):null
 return averageFrame(frames.value,t,v.avg,manual)
}
const frame=computed(()=>averaged(f.value.t)),last=computed(()=>frames.value.length-1)
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(4)):'—'
const sample=computed(()=>frames.value[0]?.sample)
const dim=computed(()=>f.value.dim)
const elements=computed(()=>[...new Set(frames.value[0].atoms.map(a=>a.el))])
const variable=computed(()=>frames.value.some(row=>String(row.L)!==String(frames.value[0].L)))
const shifted=computed(()=>frames.value.some(row=>String(row.origin)!==String(frames.value[0].origin)))
const box=computed(()=>frame.value.L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number)))
const cnaRadius=computed(()=>f.value.cnaCut===''?f.value.cut:f.value.cnaCut)
const cnaGraph=computed(()=>{
 if(f.value.adaptive||cnaRadius.value===f.value.cut)return {}
 const rc=cnaRadius.value,L=box.value
 if(!(rc>0)||!Number.isFinite(rc)||L&&rc>=Math.min(...L)/2)
  return {error:'CNA 専用距離を正の値かつ周期セルの最短辺の半分未満にしてください。'}
 try{return {adj:analyze(frame.value.atoms,L,rc).adj}}catch(e){return {error:e.message}}
})
const stats=computed(()=>{
 try{
  const L=box.value
  if(L&&(L.length!==3||!L.every(x=>Number.isFinite(x)&&x>0)))throw Error('セルの3辺を正の数で入力してください。')
  const {cut,a,b}=f.value
  if(dim.value===3&&(f.value.color==='CNA'||f.value.filter)&&cnaGraph.value.error)return {error:cnaGraph.value.error}
  return analyze(frame.value.atoms,L,cut,a,b,dim.value)
 }catch(e){return {error:e.message}}
})
let generation=0,timer,worker,drag,hits=[],exportId=0
function stop(){
 clearTimeout(timer);playing.value=false
 exportId++
 recording.value=false
}
function cancel(){meter.end();worker?.terminate();worker=null;pending.value=''}
function use(data){
 const rows=data.frames,first=rows[0],d=data.dim||first.dim||3
 let cut=data.cut||(first.sample?3.5:3.1)
 if(first.L)cut=Math.min(cut,...rows.map(row=>.48*Math.min(...row.L.slice(0,d))))
 stop();cancel()
 pt.value=null
 hasTe.value=!!data.te
 f.value={t:data.position??0,dim:d,cut:+cut.toPrecision(5),box:'',index:first.atoms[data.atomIndex]?data.atomIndex:0,az:d===2?0:24,el:d===2?90:21,zoom:1,radius:1,cell:true,
  near:false,trail:false,bonds:false,color:'元素',teLimit:.12,gray:.28,element:'',ids:'',slice:false,axis:2,position:50,width:35,
  a:'',b:'',ref:0,dt:'',start:0,end:rows.length-1,msdEl:'',drift:!!data.fromMD,affine:!!data.fromMD,moving:!!data.fromMD,origins:false,fps:10,angle:10,min:3,limit:.12,charts:['rdf'],multi:false,compare:true,forward:false,coordEl:'',
  demo:data.demo,panel:'基本表示',format:video.value?'WebM':'GIF',lo:'',hi:'',filter:'',avg:0,adaptive:!first.sample,species:first.sample?'Te':'',cnaCut:first.sample?teCut:'',cnaOpacity:.36,show421:false,
  left:first.sample?'Te':'',center:first.sample?'Ge':'',right:first.sample?'Te':'',n:first.sample?6:12,target:first.sample?6:12,
  size:4,maxRing:8,focus:0,only:false,alt:false,clusterMin:3,res:8,depth:false,kind:'原子密度',mapEl:first.atoms[0].el}
 if(data.demo==='au147')Object.assign(f.value,{panel:'CNA',color:'CNA',adaptive:true})
 if(data.demo==='fa-rotation')Object.assign(f.value,{bonds:true,radius:.65})
 frames.value=rows;source.value=data.source;issue.value=data.warning||'';pasted.value=''
 fromParticles.value=!!data.particles
 extracting.value=!fromParticles.value&&d===3&&(!!data.extract||location.hash==='#extract')
}
async function load(task){
 if(recording.value)return
 const id=++generation
 stop();loading.value=true;issue.value=''
 try{
  const data=await task()
  if(id===generation)use(data)
 }catch(e){if(id===generation)issue.value=e.message}
 finally{if(id===generation)loading.value=false}
}
const sampleURL='/tools/gst225.xyz'
function reset(){
 return load(async()=>{
  const response=await fetch(sampleURL)
  if(!response.ok)throw Error('GST225 の例を取得できませんでした。')
  const text=(await response.text()).replaceAll('\r\n','\n')
  const rows=parse(text)
  // Never reuse cached indices for user files or a different XYZ revision.
  const digest=await globalThis.crypto?.subtle?.digest('SHA-256',new TextEncoder().encode(text))
  const te=teCache.teCut===teCut&&teCache.rows.length===rows.length&&digest&&
   Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')===teCache.sha256
  return {frames:rows,source:'GST225 · Ge₂Sb₂Te₅',te,warning:te?'':'収録データを照合できないため、元素で表示しています。'}
 })
}
function read(file){
 if(!file)return
 load(async()=>{
  if(file.size>32*1024*1024)throw Error('ファイルは32 MB以内にしてください。')
  const frames=parse(await file.text());measure('file_upload');return {frames,source:file.name}
 })
}
onMounted(()=>{
 video.value=document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')
 if(location.hash.startsWith('#md-'))load(async()=>{
  const data=await receiveTrajectory()
  if(!data)throw Error('MD のデータを取得できません。計算結果から再度開いてください。')
  return data
 })
 else if(gapRuns.includes(new URLSearchParams(location.search).get('gap'))){
  const id=new URLSearchParams(location.search).get('gap')
  load(async()=>({frames:await loadGap(id),source:id,cut:3.5}))
 }
 else reset().then(()=>{
  const query=new URLSearchParams(location.search)
  const t=Number(query.get('gstFrame')),index=Number(query.get('atom'))-1
  if(hasTe.value&&query.has('gstFrame')&&Number.isInteger(t)&&Number.isInteger(index)&&frames.value[t]?.atoms[index])
   Object.assign(f.value,{t,index,near:true,panel:'CNA',color:'CNA',species:frames.value[t].atoms[index].el==='Te'?'Te':'',cnaCut:frames.value[t].atoms[index].el==='Te'?teCut:3.5})
 })
})
onBeforeUnmount(()=>{generation++;stop();cancel()})
watch(()=>[frames.value,f.value.cut,f.value.box],()=>{cancel();pt.value=null})
watch(()=>[f.value.t,f.value.limit,f.value.angle,f.value.min],()=>{if(pending.value==='ptm')cancel();pt.value=null;if(['PTM','結晶粒'].includes(f.value.color))f.value.color='元素'})
watch(stats,s=>{if(s?.error)stop()})
const refIndex=computed(()=>Number.isInteger(f.value.ref)&&f.value.ref>=0&&f.value.ref<=last.value?f.value.ref:0)
const motion=computed(()=>sample.value?null:displacement(frames.value,frames.value[0].L||!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number),refIndex.value,f.value.msdEl,{drift:f.value.drift,affine:f.value.affine,moving:f.value.moving}))
const times=computed(()=>{
 const rows=frames.value
 if(rows.every((row,i)=>Number.isFinite(row.time)&&(!i||row.time>rows[i-1].time)))return rows.map(row=>row.time)
 return f.value.dt>0?rows.map((_,i)=>i*f.value.dt/1000):null
})
const uniformTimes=computed(()=>!variable.value&&times.value?.length>=3&&times.value.every((t,i,a)=>Math.abs(t-a[0]-i*(a[1]-a[0]))<1e-7))
const averagedMSD=computed(()=>!!(f.value.origins&&uniformTimes.value&&motion.value))
const msd=computed(()=>{
 if(!averagedMSD.value)return motion.value?.map((v,i)=>[times.value?.[i]??i,v.msd])
 const ids=frames.value[0].atoms.flatMap((a,i)=>(!f.value.moving||!a.fixed)&&(!f.value.msdEl||a.el===f.value.msdEl)?[i]:[])
 const rows=motion.value
 return rows.map((_,lag)=>{
  const n=Math.min(32,rows.length-lag)
  let sum=0
  for(let j=0;j<n;j++){
   const t=n===1?0:Math.round(j*(rows.length-1-lag)/(n-1))
   for(const i of ids)for(let k=0;k<3;k++)sum+=(rows[t+lag].delta[i][k]-rows[t].delta[i][k])**2
  }
  return [times.value[lag]-times.value[0],ids.length?sum/(n*ids.length):null]
 })
})
const fit=computed(()=>!demo.value&&times.value&&msd.value&&msd.value[0][1]!=null&&!variable.value&&(averagedMSD.value||f.value.start>=refIndex.value)?diffusion(msd.value,f.value.start,f.value.end,dim.value):null)
const orders=computed(()=>stats.value.adj.map((ids,i)=>order(shell(frame.value.atoms,box.value,i,ids))))
const baseline=computed(()=>{
 const row=averaged(refIndex.value),L=row.L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number))
 try{return {row,L,adj:analyze(row.atoms,L,f.value.cut,'','',dim.value).adj}}catch{return null}
})
const local=computed(()=>baseline.value?.adj.map((ids,i)=>{
 const {row,L}=baseline.value
 return strain(shell(row.atoms,L,i,ids),shell(frame.value.atoms,box.value,i,ids),dim.value)
}))
const solid=computed(()=>f.value.charts.includes('vor')?cellAt(frame.value.atoms,box.value,f.value.index):null)
const shape=computed(()=>{
 const c=solid.value
 if(!c)return []
 const s=74/Math.max(...c.vertices.map(norm))
 return c.faces.map(face=>{
  const a=face.map(v=>rotate(v,f.value.az,f.value.el))
  return {depth:a.reduce((t,p)=>t+p[2],0)/a.length,xy:a.map(([x,y])=>[x*s,y*s].join(',')).join(' ')}
 }).sort((a,b)=>a.depth-b.depth)
})
// Graph selection is independent of the colors and geometry of the atom view.
const graphs=computed(()=>[
 ['rdf',box.value?'g(r)':'原子対数'],['coord','配位数分布'],
 ...(dim.value===3?[['order','配向秩序'],['sq','構造因子']]:[]),
 ['angles','結合角分布'],
 ...(dim.value===3?[['field','空間分布'],['vor','ボロノイ解析']]:[]),
 ...(!sample.value&&last.value?[['msd','平均二乗変位']]:[])
])
function toggleGraph(id){
 const v=f.value
 if(!v.multi){
  if(id!=='vor'&&pending.value==='cells')cancel()
  v.charts=[id]
  return
 }
 if(v.charts.includes(id)){
  v.charts=v.charts.filter(k=>k!==id)
  if(id==='vor'&&pending.value==='cells')cancel()
 }else v.charts.unshift(id)
}
const reference=computed(()=>{
 if(!last.value||!f.value.compare)return null
 const row=averaged(0),L=row.L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number))
 try{return {row,L,stats:analyze(row.atoms,L,f.value.cut,f.value.a,f.value.b,dim.value)}}
 catch{return null}
})
const refAngles=computed(()=>{
 const r=reference.value
 return r&&angles(r.row.atoms,r.L,r.stats.adj,f.value.left,f.value.center,f.value.right).rows
})
const coord=computed(()=>stats.value.coord.filter((_,i)=>!f.value.coordEl||frame.value.atoms[i].el===f.value.coordEl))
const coordinationBins=computed(()=>{
 const counts=new Map(histogram(coord.value))
 return Array.from({length:Math.max(...coord.value)+1},(_,i)=>[i,counts.get(i)||0])
})
function scattering(row,L){
 try{return {rows:structureFactor(row.atoms,L)}}catch(e){return {error:e.message}}
}
const sq=computed(()=>scattering(frame.value,box.value))
const refSq=computed(()=>reference.value&&scattering(reference.value.row,reference.value.L).rows)
const qRange=rows=>rows?.filter(([q])=>f.value.forward||box.value||q>=1)
const cells=shallowRef(),tracks=shallowRef()
const examples=[
 {id:'au147',name:'Au₁₄₇ · 金ナノ粒子の融解',cut:3.5,info:'加熱中の局所秩序を比較します。フレーム140と220で適応CNAのHCP数を確認してください。'},
 {id:'fa-rotation',name:'FAPbI₃ · FA⁺ の回転',cut:1.6,info:'FA⁺ 1分子を炭素中心で表示します。フレーム0と96で C #1 から N #2 への向きを比較してください。'}
]
const demo=computed(()=>examples.find(d=>d.id===f.value.demo))
function example(d){
 load(async()=>{
  const res=await fetch('/tools/'+d.id+'.xyz')
  if(!res.ok)throw Error('例を取得できませんでした。')
  return {frames:parse(await res.text()),source:d.name,cut:d.cut,demo:d.id}
 })
}
const panels=computed(()=>[
 '基本表示','原子の抽出','リング統計',
 ...(dim.value===3?['配位多面体','CNA','欠陥・CSP','PTM・結晶粒']:[]),
 ...(last.value&&!variable.value?['時間平均']:[]),
 ...(dim.value===3&&last.value?['結晶核追跡']:[])
])
function panel(name){
 const v=f.value
 v.panel=name
 if(name==='CNA')v.color='CNA'
 else if(name==='リング統計')v.color='リング'
 else if(name==='欠陥・CSP')v.color='CSP'
 else if(name==='結晶核追跡'&&tracks.value)v.color='クラスター'
 else if(!['時間平均','原子の抽出'].includes(name))v.color='元素'
}
function changeMode(m){
 panel(({リング:'リング統計',CNA:'CNA',CSP:'欠陥・CSP',配位異常:'欠陥・CSP',サイト占有:'欠陥・CSP',クラスター:'結晶核追跡',PTM:'PTM・結晶粒',結晶粒:'PTM・結晶粒'})[m]||'基本表示')
 f.value.color=m
}
function presetCna(){
 Object.assign(f.value,{species:'Te',adaptive:false,cnaCut:teCut,filter:'',near:false,show421:false})
}
const cna=computed(()=>{
 const {adaptive,species}=f.value
 const rc=cnaRadius.value
 const adj=cnaGraph.value.adj||stats.value.adj
 return commonNeighbors(frame.value.atoms,box.value,adj,rc,sample.value&&species==='Ge+Sb'?['Ge','Sb']:species,adaptive)
})
const cnaSummary=computed(()=>{
 const active=cna.value.filter(a=>a.label!=='Excluded')
 const found=active.filter(a=>a.label!=='Other')
 return {count:active.length,found:found.length,shells:active.filter(a=>[12,14].includes(a.ids.length)).length}
})
const detail=computed(()=>cna.value[f.value.index])
const show421=computed(()=>mode.value==='CNA'&&f.value.show421)
const poly=computed(()=>f.value.panel==='配位多面体'?hullFaces(shell(frame.value.atoms,box.value,f.value.index,stats.value.adj[f.value.index])):[])
const bonds=computed(()=>angles(frame.value.atoms,box.value,stats.value.adj,f.value.left,f.value.center,f.value.right))
const csps=computed(()=>stats.value.adj.map((ids,i)=>csp(shell(frame.value.atoms,box.value,i,ids),f.value.n)))
const defects=computed(()=>coordinationDefects(stats.value.coord,stats.value.coord.map(()=>f.value.target)))
const sites=computed(()=>occupancy(baseline.value.row.atoms,frame.value.atoms,box.value))
const empty=computed(()=>geometry(baseline.value.row.atoms,box.value,dim.value).xyz.filter((_,i)=>sites.value.counts[i]===0))
const loops=computed(()=>{
 try{return {groups:rings(frame.value.atoms,box.value,stats.value.adj,f.value.maxRing,f.value.alt)}}
 catch(e){return {error:e.message,groups:[]}}
})
const ring=computed(()=>ringView(loops.value.groups,frame.value.atoms,f.value.size,f.value.index,f.value.only,f.value.focus))
function saveRings(){
 const key=i=>frame.value.atoms[i].key
 csv('rings',[['frame','size','number','atom_ids'],...loops.value.groups.flatMap((paths,n)=>paths.map((path,j)=>[f.value.t,n,j+1,path.map(key).join(' ')]))])
}
const field=computed(()=>fieldMap(cloud.value,frame.value.atoms,f.value.res,f.value.kind,f.value.mapEl,orders.value,f.value.depth))
const bins=computed(()=>{
 const {az,el,depth,res}=f.value
 return field.value.data.map(({center,id,value,count})=>{
  const [x,y,z]=rotate(sub(center,cloud.value.mid),az,el).map(x=>x*260/cloud.value.span)
  return {x:depth?150+x:id[0]*300/res,y:depth?150+y:(res-id[1]-1)*300/res,z,fill:value==null?'#8998aa':ramp(value/(field.value.max||1)),title:center.map(fmt).join(', ')+' Å · N = '+count+' · '+fmt(value)}
 }).sort((a,b)=>a.z-b.z)
})
const track=computed(()=>tracks.value?.[f.value.t])
const trackSeries=computed(()=>tracks.value.map((r,t)=>[t,r.largest]))
function nextEvent(event){
 return tracks.value.findIndex((r,t)=>t>f.value.t&&r.events.some(e=>e.event.includes(event)))
}
function saveTracks(){
 csv('clusters',[['frame','id','structure','atoms','parents','event','atom_ids'],...tracks.value.flatMap(({events,labels},t)=>events.map(e=>[t,e.id,e.label,e.size,e.parents.join(' '),e.event,labels.flatMap((id,i)=>id===e.id?[frames.value[t].atoms[i].key]:[]).join(' ')]))])
}
watch(()=>[frames.value,f.value.cut,f.value.box,f.value.teLimit,f.value.clusterMin],()=>{
 tracks.value=null
 if(pending.value==='clusters')cancel()
})
watch(()=>[frames.value,f.value.t,f.value.box,f.value.avg],()=>{
 cells.value=null;pt.value=null
 if(f.value.color==='ボロノイ体積')f.value.color='元素'
 if(['cells','ptm'].includes(pending.value))cancel()
})
watch(()=>[f.value.t,f.value.maxRing,f.value.size,f.value.only,f.value.index,f.value.cut,f.value.alt,f.value.avg],()=>{
 f.value.focus=0
 if(f.value.size>f.value.maxRing)f.value.size=f.value.maxRing
})

function calculate(kind){
 stop();cancel();issue.value=''
 const w=new Worker(new URL('./trajectory.worker.mjs',import.meta.url),{type:'module'})
 worker=w;pending.value=kind
 w.onmessage=({data})=>{
  if(worker!==w)return
  meter.end(data.error?'error':'complete');if(data.error)issue.value=data.error
  else if(kind==='cells'){cells.value=data;f.value.color='ボロノイ体積'}
  else if(kind==='clusters'){tracks.value=data;f.value.color='クラスター'}
  else if(kind==='ptm'){pt.value=data;f.value.color='PTM'}
  cancel()
 }
 w.onerror=()=>{if(worker!==w)return;meter.end('error');issue.value='解析に失敗しました。';cancel()}
 const {cut,limit,min,angle}=f.value
 meter.start();if(kind==='cells')return w.postMessage({kind,atoms:frame.value.atoms,L:box.value})
 if(kind==='clusters')return w.postMessage({kind,frames:frames.value,L:box.value,cut:hasTe.value?teCut:cut,min:f.value.clusterMin,teLabels:history.value?.data.map(r=>r.labels)})
 w.postMessage({atoms:frame.value.atoms,L:box.value,adj:stats.value.adj,limit,min,angle})
}
const options=computed(()=>['元素','配位数','リング',...(dim.value===3?['CNA','Q₄','Q₆','CSP','配位異常']:[]),
 ...(dim.value===3&&!sample.value&&!variable.value&&last.value&&baseline.value?['サイト占有']:[]),
 ...(cells.value?['ボロノイ体積']:[]),...(track.value&&!f.value.avg?['クラスター']:[]),
 ...(!sample.value?['変位','局所せん断ひずみ','D²min']:[]),...(pt.value?['PTM','結晶粒']:[]),...(hasTe.value&&!f.value.avg?[teMode]:[])])
const mode=computed(()=>options.value.includes(f.value.color)?f.value.color:'元素')
const mapping=computed(()=>{
 const m=mode.value
 if(m==='リング')return ring.value
 if(m==='配位異常')return categories(defects.value,{不足:'#ffc252',過剰:'#fa7477',一致:'#7991ac'})
 if(m==='サイト占有')return categories(sites.value.assigned.map(j=>sites.value.counts[j]>1?'多重占有':'単独'),{多重占有:'#ffc252',単独:'#7991ac'})
 if(m==='クラスター'){
  const ids=track.value.labels
  return categories(ids.map(id=>id?'#'+id:'対象外'),Object.fromEntries([...new Set(ids)].map(id=>id?['#'+id,'hsl('+(id*137.508%360)+' 80% 63%)']:['対象外','#566784'])))
 }
 if(m===teMode){
  const {labels,counts}=region.value
  const legend=structures.map(k=>({name:k==='Other'?'その他':k,color:teColors[k],count:counts[k]}))
  return {legend,paint:labels.map(k=>teColors[k])}
 }
 if(['元素','CNA','PTM','結晶粒'].includes(m)){
  const keys=m==='元素'?frame.value.atoms.map(a=>a.el):m==='CNA'?cna.value.map(a=>a.label):m==='PTM'?pt.value.matches.map(a=>a.label):pt.value.ids
  const unique=[...new Set(keys)],legend=unique.map((k,i)=>({name:k,color:m==='結晶粒'&&!k?'#8894aa':Object.hasOwn(colors,k)?colors[k]:palette[i]||'hsl('+137.51*i+' 75% 64%)',count:0}))
  const dict=new Map(legend.map(a=>[a.name,a]))
  const paint=keys.map((k,i)=>{
   const o=dict.get(k);o.count++
   if(!show421.value)return o.color
   const fraction=fraction421(cna.value[i])
   return fraction==null?colors.Excluded:ramp(fraction)
  })
  return {legend,paint}
 }
 const values=frame.value.atoms.map((_,i)=>{
  if(m==='CSP')return csps.value[i]
  if(m==='ボロノイ体積')return cells.value[i]?.volume
  if(m==='配位数')return stats.value.coord[i]
  if(m==='Q₄'||m==='Q₆')return orders.value[i][m==='Q₄'?0:1]
  if(m==='変位')return Math.sqrt(motion.value[f.value.t].sq[i])
  return local.value?.[i]?.[m==='D²min'?'d2':'shear']
 })
 const max=m.startsWith('Q')?1:Math.max(0,...values.filter(Number.isFinite))
 return {max,paint:values.map(x=>Number.isFinite(x)?ramp(x/(max||1)):'#8792aa')}
})
const cloud=computed(()=>geometry(frame.value.atoms,box.value,dim.value))
const visible=computed(()=>{
 const {axis,slice,position,width,element,ids}=f.value,{xyz,hi,lo}=cloud.value
 const selected=new Set(ids.trim().split(/[\s,]+/).map(Number))
 return frame.value.atoms.flatMap(({el,key},i)=>{
  if(mode.value==='CNA'&&!f.value.cnaOpacity&&(show421.value?fraction421(cna.value[i])==null:['Other','Excluded'].includes(cna.value[i].label)))return []
  if(colorTe.value&&f.value.gray===0&&!region.value.size[i])return []
  if((element&&el!==element)||(ids.trim()&&!selected.has(key)))return []
  const {lo:min,hi:max,filter}=f.value
  if((min!==''&&stats.value.coord[i]<min)||(max!==''&&stats.value.coord[i]>max)||(filter&&cna.value[i].label!==filter))return []
  if(slice&&Math.abs((xyz[i][axis]-lo[axis])/(hi[axis]-lo[axis]||1)*100-position)>width/2)return []
  return [i]
 })
})
const trail=computed(()=>{
 const {trail,t,index}=f.value
 if(!trail||!visible.value.includes(index))return []
 if(sample.value){
  const points=[]
  for(let i=0;i<=t;i++){
   const r=frames.value[i].atoms[index].r
   if(i&&norm(sub(points.at(-1),r))>10)points.push(null)
   points.push(r)
  }
  return points
 }
 const end=motion.value[t].delta[index]
 return motion.value.slice(0,t+1).map(row=>sub(cloud.value.xyz[index],sub(end,row.delta[index])))
})
const atom=computed(()=>frame.value.atoms[f.value.index])
const caption=computed(()=>[f.value.t+' / '+last.value,times.value?fmt(times.value[f.value.t])+' ps':'',sample.value?'GST225':'',f.value.avg?'avg ±'+f.value.avg:''].filter(Boolean).join('   ·   '))
function redraw(){
 if(!canvas.value||!frame.value||stats.value.error)return
 hits=draw(canvas.value,{f:f.value,atoms:frame.value.atoms,cloud:cloud.value,box:box.value,dim:dim.value,
  faces:poly.value,ring:mode.value==='リング'?ring.value:null,empty:mode.value==='サイト占有'?empty.value:[],
  neighbors:mode.value==='CNA'&&f.value.near?new Set(detail.value.ids):null,
  te:colorTe.value?region.value:null,adj:stats.value.adj,visible:visible.value,paint:mapping.value.paint,trail:trail.value,caption:caption.value})
}
watchPostEffect(redraw)
function grab(e){if(recording.value)return;drag={x:e.clientX,y:e.clientY,az:f.value.az,el:f.value.el};e.currentTarget.setPointerCapture(e.pointerId)}
function move(e){
 if(!drag)return
 f.value.az=drag.az+(e.clientX-drag.x)*.55
 f.value.el=drag.el-(e.clientY-drag.y)*.55
}
function release(e){
 if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5){
  const b=canvas.value.getBoundingClientRect()
  const hit=hits.find(({p,r})=>Math.hypot(p[0]-(e.clientX-b.left)*720/b.width,p[1]-(e.clientY-b.top)*476/b.height)<r+2)
  if(hit)f.value.index=hit.i
 }
 drag=null
}
function play(){
 if(playing.value)return stop()
 if(f.value.t===last.value)f.value.t=0
 playing.value=true
 function tick(){
  if(f.value.t>=last.value)return stop()
  f.value.t++
  timer=setTimeout(tick,1000/f.value.fps)
 }
 timer=setTimeout(tick,1000/f.value.fps)
}
function exportPTM(){
 try{
  save('structure_ptm.py',new Blob([ovitoPTM(frame.value,box.value,f.value.limit)],{type:'text/plain'}))
 }catch(e){issue.value=e.message}
}
function save(name,blob){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(blob);downloadResult(a)
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function csv(name,rows){
 save(name+'.csv',new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
}
function atomsCSV(){
 const k=f.value.t
 if(dim.value===3&&cnaGraph.value.error){issue.value=cnaGraph.value.error;return}
 csv('atoms',[['step','id','species','x_A','y_A','z_A','coordination','CNA','Q4','Q6','displacement_A','shear','Dmin2_A2','Exx','Eyy','Ezz','Exy','Exz','Eyz','PTM','RMSD','grain','average_radius','CNA_species','CNA_method','CNA_cut_A','CNA_neighbors','CNA_421','CSP_A2','CSP_N','neighbor_cut_A','cluster_id','ring_size','rings_shown',...(hasTe.value&&!f.value.avg?['Te_structure','Te_cluster_atoms','Te_cut_A','Te_rmsd_limit']:[])],
 ...visible.value.map(i=>{
  const {key,el,r}=frame.value.atoms[i],v=sample.value?null:local.value?.[i],E=v?.E,m=pt.value?.matches[i]
  return [frame.value.step,key,el,...r,stats.value.coord[i],dim.value===3?cna.value[i].label:null,...(dim.value===3?orders.value[i]:[null,null]),
   sample.value?null:Math.sqrt(motion.value[k].sq[i]),v?.shear,v?.d2,E?.[0][0],E?.[1][1],E?.[2][2],E?.[0][1],E?.[0][2],E?.[1][2],m?.label,m?.rms,pt.value?.ids[i],f.value.avg,
   f.value.species||'all',f.value.adaptive?'adaptive12_14':'fixed',...(dim.value===3?[cna.value[i].cut,cna.value[i].ids.length,cna.value[i].n421,csps.value[i],f.value.n]:Array(5).fill(null)),f.value.cut,
   !f.value.avg?track.value?.labels[i]:null,...(mode.value==='リング'?[f.value.size,ring.value.counts[i]]:[null,null]),...(hasTe.value&&!f.value.avg?[region.value.labels[i],region.value.size[i],teCut,f.value.teLimit]:[])]
 })])
}
async function record(){
 if(recording.value)return stop()
 stop();pt.value=null;issue.value=''
 const id=exportId,images=[],fps=f.value.fps,previous=f.value.t
 recording.value=true
 let bytes=0
 try{
  const gif=f.value.format==='GIF'?gifEncoder(720,476,fps):null
  const buffer=document.createElement('canvas')
  buffer.width=720;buffer.height=476
  const ctx=buffer.getContext('2d',{willReadFrequently:true})
  for(let i=0;i<=last.value;i++){
   f.value.t=i
   await nextTick()
   if(id!==exportId)return
   if(gif){
    ctx.drawImage(canvas.value,0,0,720,476)
    bytes+=gif.add(ctx.getImageData(0,0,720,476).data)
    await new Promise(resolve=>setTimeout(resolve,0))
   }else{
    const image=await capture(canvas.value)
    bytes+=image.byteLength;images.push(image)
   }
   if(id!==exportId)return
   if(bytes>256*1024*1024)throw Error('動画が256 MBを超えました。フレームを間引いてください。')
  }
  if(gif)save('trajectory.gif',gif.finish())
  else save('trajectory.webm',webm(images,canvas.value.width,canvas.value.height,fps))
 }catch(e){issue.value=e.message}
 finally{if(id===exportId){recording.value=false;f.value.t=previous}}
}
</script>
<template>
 <div class="physics-tool trajectory" data-share-wait=".workbench" @dragover.prevent="dragging=true" @dragleave.self="dragging=false" @drop.prevent="dragging=false;read($event.dataTransfer.files[0])">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p><h1>原子構造・軌跡データ解析</h1>
   <p class="tool-desc">記録済みの原子配置を再生し、局所構造や結晶粒、原子の移動を解析します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset"/>
   <div class="drop" :class="{over:dragging}" @dragleave="dragging=false">
    <input ref="input" type="file" hidden @change="read($event.target.files[0]);$event.target.value=''">
    <button class="primary-btn" :disabled="recording" @click="input.click()">ファイルを開く</button>
    <span>XYZ・Extended XYZ・LAMMPS dump をドロップ</span>
    <button class="link" :disabled="recording" @click="reset">GST225 · 結晶化</button>
    <button class="link" v-if="dim===3&&!fromParticles" :disabled="recording" @click="openLocal">局所構造の切り出し · DFT / NEB</button>
    <a class="link" v-if="hasTe&&!f.avg" :href="'/tools/local-structure?frame='+f.t+'&atom='+atom.key">近傍原子と空孔候補を詳しく見る</a>
    <a class="link" href="/tools/local-structure#reference">ガラスと液体の比較</a>
    <button v-for="d in examples" :key="d.id" class="link" :disabled="recording" @click="example(d)">{{d.name}}</button>
   </div>
   <details class="paste"><summary>座標を貼り付ける</summary>
    <textarea v-model="pasted" rows="4" aria-label="XYZ / LAMMPS dump"></textarea>
    <button class="action" @click="load(()=>({frames:parse(pasted),source:'貼り付け'}))">読み込む</button>
   </details>
   <i v-if="frame&&!sample" hidden data-private-input></i>
   <p v-if="loading" role="status">読み込み中…</p>
   <p v-if="issue" role="alert">{{issue}} <span v-if="frame">現在のデータを保持しています。</span></p>
   <template v-if="frame">
    <div class="bar data"><h2>{{source}}</h2><span>{{frame.atoms.length}} {{fromParticles?'粒子':'原子'}} · {{frames.length}} フレーム · {{dim}}D</span></div>
    <p v-if="fromParticles" class="minor">粗視化した粒子中心を表示しています。原子・元素の欄は粒子・粒子種を示します。時間は実時間に換算していません。</p>
    <p class="info" v-if="sample">結晶化の記録から250フレームごとに抽出。セル長と時間間隔が不確かなため非周期で表示し、変位・ひずみ・拡散の評価を除外しています。 <a :href="sampleURL" download>XYZ を保存</a> · <a href="#gst225">出典と条件</a></p>
    <p class="info" v-else-if="variable">可変セルのため、拡散係数の回帰は行いません。MSDではセルの一様伸縮を除くか選択できます。</p>
    <button v-if="dim===3&&!fromParticles" class="action" @click="sendFeff">表示中の座標を XAFS へ ↗</button>
    <template v-if="extracting">
     <button class="link" @click="extracting=false">切り出し画面を閉じる</button>
     <p v-if="f.avg" class="info">切り出しには時間平均前の各時刻の座標を使います。</p>
     <LocalCluster :frames="frames" :frame="f.t" :atom="f.index" :box="frame.L?null:box" :spacing="f.dt" @show="showLocal"/>
    </template>
    <p v-if="demo" class="info">{{demo.info}} <a :href="'/tools/'+demo.id+'.xyz'" download>XYZ を保存</a> · <a href="#examples">出典と条件</a></p>
    <div v-if="demo" class="checks compare" :inert="recording"><button v-for="j in (f.demo==='au147'?[140,220]:[0,96])" :key="j" class="action" @click="jump(j)">フレーム {{j}}</button></div>
    <div class="workbench">
     <section class="editor" :inert="recording">
      <div class="bar"><h2>原子の表示と解析</h2></div>
      <div class="checks panels" aria-label="原子配置に重ねる解析" data-share-switch>
       <button v-for="name in panels" :key="name" class="action" :aria-pressed="f.panel===name" @click="panel(name)">{{name}}</button>
      </div>
      <div class="pair">
       <label>色分け<select :value="mode" @change="changeMode($event.target.value)"><option v-for="m in options" :key="m" :value="m">{{m}}</option></select></label>
       <label>近接距離 (Å)<input type="number" step="any" min="0" v-model.number="f.cut" :disabled="recording"></label>
      </div>
      <label v-if="!frame.L&&!sample">周期セルの3辺 (Å)　空欄で非周期<input v-model="f.box" placeholder="12 12 12" :disabled="recording"></label>
      <p v-if="frame.L" class="minor">周期セル　{{frame.L.slice(0,dim).map(fmt).join(' × ')}} Å</p>
      <p v-if="stats.error" role="alert">{{stats.error}} <button class="link" v-if="f.cnaCut!==''" @click="f.cnaCut=''">CNA 専用距離を解除</button></p>
      <template v-else>
       <div v-if="f.panel==='CNA'" class="analysis-card">
        <div class="pair">
         <label>判定対象<select v-model="f.species"><option value="">全元素</option><option v-for="el in elements" :key="el">{{el}}</option><option v-if="sample">Ge+Sb</option></select></label>
         <label>近傍の決め方<select v-model="f.adaptive"><option :value="false">固定距離</option><option :value="true">適応・12/14近傍</option></select></label>
        </div>
        <label v-if="!f.adaptive">CNA 専用距離 (Å)　空欄で近接距離を使用<input type="number" min="0" step="any" v-model.number="f.cnaCut" :placeholder="String(f.cut)"></label>
        <div v-if="sample" class="preset">
         <button class="link" @click="presetCna">Te 副格子に戻す（5.2 Å）</button>
         <p class="minor">初期設定は Te 同士の判定です。Ge・Sb 側の副格子には空孔があり、近傍が不足しやすくなります。フレーム 0 と 220 を比較してください。</p>
         <div class="checks"><button v-for="j in [0,120,200,220,240].filter(j=>j<=last)" :key="j" class="action" :aria-pressed="f.t===j" @click="jump(j)">Frame {{j}}</button></div>
        </div>
        <label><input type="checkbox" v-model="f.show421"> 421 対の割合で色分け</label>
        <p v-if="show421" class="minor">各原子の近傍対に占める 421 の割合です。結晶化率ではありません。</p>
        <label>{{show421?'未定義・対象外':'Other・Excluded'}}　{{Math.round(f.cnaOpacity*100)}}%<input type="range" min="0" max="1" step=".01" v-model.number="f.cnaOpacity"></label>
        <p><b>分類原子数</b>　{{cnaSummary.found}} / {{cnaSummary.count}}</p>
        <p v-if="!cnaSummary.found" class="minor">
         <span v-if="!cnaSummary.shells">12 または 14 近傍の原子がありません。判定対象と距離を確認してください。</span>
         <span v-else>近傍の結合がどの構造にも一致しません。表面や熱揺らぎでも未分類になります。</span>
         <button v-if="!f.adaptive" class="link" @click="f.adaptive=true">適応 CNA を試す</button>
        </p>
        <p class="minor">Other は未分類、Excluded は判定対象外です。</p>
        <p v-if="f.adaptive" class="minor">FCC・HCP・ICO は最近接の12個、BCC は14個で判定します。判定距離は原子ごとに求めます。</p>
        <strong>{{atom.el}} #{{atom.key}}　{{detail.label}}</strong>
        <template v-if="detail.label!=='Excluded'">
         <p>近傍 {{detail.ids.length}} 個　421 が {{detail.n421??'—'}} 対<br>判定距離 {{fmt(detail.cut)}} Å</p>
         <p v-if="detail.label==='Other'" class="minor">{{detail.ids.length!==12?'FCC に必要な近傍数と一致しません。':'421 以外の結合環境を含みます。'}}</p>
        </template>
        <button v-if="cna.some(a=>a.label==='FCC')" class="link" @click="f.index=cna.findIndex(a=>a.label==='FCC');f.near=true">FCC の原子を選んで近傍を強調</button>
       </div>
       <p v-if="f.panel==='配位多面体'" class="minor">選択原子の近傍を頂点とする凸包を重ねます。{{poly.length?poly.length+' 面':'立体を作れる4〜24個の近傍が必要です。'}}　「近傍を強調」で周囲を薄くできます。</p>
       <div v-if="f.panel==='時間平均'||f.avg" class="analysis-card">
        <label>座標の時間平均<select v-model="f.avg"><option :value="0">なし</option><option v-for="k in [1,2,3,5,10]" :key="k" :value="k">前後 {{k}} フレーム（最大 {{2*k+1}} 枚）</option></select></label>
        <p class="minor">端では利用できる範囲で平均します。熱揺らぎとともに速い変化も平滑化します。軌跡・変位・MSD は元座標を使います。Te の事前判定と核追跡は平均を解除して利用できます。</p>
       </div>
       <div v-if="f.panel==='リング統計'" class="analysis-card">
        <div class="pair">
         <label>最大員数<select v-model="f.maxRing"><option v-for="n in [4,5,6,7,8,9,10,11,12]" :key="n" :value="n">{{n}}</option></select></label>
         <label>強調する環<select v-model="f.size"><option v-for="n in f.maxRing-2" :key="n" :value="n+2">{{n+2}} 員環</option></select></label>
        </div>
        <label v-if="elements.includes('Te')"><input type="checkbox" v-model="f.alt"> Ge・Sb と Te の交互結合のみ</label>
        <p v-if="loops.error" role="alert">{{loops.error}}</p>
        <template v-else>
         <div class="checks"><button v-for="(g,k) in loops.groups.slice(3)" :key="k" class="link" :aria-pressed="f.size===k+3" @click="f.size=k+3;f.color='リング'">{{k+3}}員環 {{g.length}}</button></div>
         <label><input type="checkbox" v-model="f.only"> 選択原子を含む環を強調</label>
         <label>表示する環（{{ring.selected.length}} 個）<input type="number" min="0" :max="ring.selected.length" v-model.number="f.focus" @change="f.focus=ring.selected[f.focus-1]?f.focus:0"></label>
         <p class="minor">0 で該当する全環を表示。最短経路で閉じた環を重複なく集計します。{{f.focus&&ring.paths.length===1?ring.paths[0].map(i=>'#'+frame.atoms[i].key).join(' → '):''}}</p>
         <button data-bs-export class="link" @click="saveRings">全リングの原子IDをCSVで保存</button>
        </template>
       </div>
       <div v-if="f.panel==='欠陥・CSP'" class="analysis-card">
        <div class="checks"><button v-for="m in ['CSP','配位異常','サイト占有'].filter(m=>options.includes(m))" class="link" :aria-pressed="mode===m" @click="f.color=m">{{m}}</button></div>
        <template v-if="mode==='CSP'">
         <label>中心対称性パラメータの近傍数<select v-model="f.n"><option v-for="n in [4,6,8,12]" :key="n" :value="n">{{n}}</option></select></label>
         <p>選択原子　{{fmt(csps[f.index])}} Å²</p>
         <p class="minor">近接距離内で指定数に満たない原子は灰色です。大きい値は中心対称性の乱れを示します。</p>
        </template>
        <label v-if="mode==='配位異常'">基準配位数<input type="number" min="0" v-model.number="f.target"></label>
        <p v-if="mode==='サイト占有'">基準フレーム {{refIndex}} のサイトに対し、空き {{sites.vacancies.length}}（赤い×）・余剰 {{sites.extra}}。最近接サイトへの割当てで集計します。</p>
        <p class="minor">表面や熱揺らぎ、剛体移動も影響します。欠陥候補として確認してください。</p>
       </div>
       <div v-if="f.panel==='結晶核追跡'" class="analysis-card">
        <p class="minor">{{hasTe?'Te の簡易 PTM（5.2 Å）':'全元素の固定距離 CNA'}} で同じ構造の隣接原子を結びます。前後で共有原子が多い順に ID を引き継ぎます。安定核の判定や結晶方位の区別は行いません。</p>
        <label v-if="hasTe">Te の RMSD 上限<select v-model="f.teLimit"><option v-for="r in [.10,.12,.15,.18,.20]" :key="r" :value="r">{{r.toFixed(2)}}</option></select></label>
        <label>最小原子数<input type="number" v-model.number="f.clusterMin" min="1"></label>
        <button data-bs-run class="action" :disabled="!!pending||!!f.avg||!Number.isInteger(f.clusterMin)||f.clusterMin<1" @click="calculate('clusters')">クラスターを追跡</button>
        <template v-if="track&&!f.avg">
         <p>{{track.count}} 群　最大 {{track.largest}} 原子</p>
         <div class="checks"><button v-for="event in ['生成','合体','消滅']" :key="event" class="link" :disabled="nextEvent(event)<0" @click="jump(nextEvent(event))">次の{{event}}</button></div>
         <div class="events"><p v-for="e in track.events" :key="e.id">#{{e.id}} {{e.label}} · {{e.size}} 原子 · {{e.event}}</p></div>
         <button data-bs-export class="link" @click="saveTracks">全フレームの追跡結果をCSVで保存</button>
        </template>
       </div>
       <div v-if="f.panel==='PTM・結晶粒'" class="analysis-card">
      <p>ブラウザでは距離順の近接原子を使い、SC・FCC・HCP・BCC を判定します。</p>
      <template v-if="!fromParticles">
       <button class="link" data-bs-export @click="exportPTM">OVITO PTM 用 Python を保存</button>
       <p>表示中の全原子と RMSD 上限を渡します。Python で実行すると、構造、方位、原子間距離を ptm.csv に保存します。セル指定時は三方向周期境界です。</p>
       <p><a href="https://notes.bussei.jp/sys/tools-python#ovito" target="_blank" rel="noopener">Notes｜OVITO の実行と結果の読み方 ↗</a></p>
      </template>
      <div class="pair">
       <label>RMSD 上限<input type="number" min=".01" max=".3" step=".01" v-model.number="f.limit"></label>
       <label>方位差 (°)<input type="number" min="0" max="90" v-model.number="f.angle"></label>
      </div>
      <label>最小原子数<input type="number" min="1" v-model.number="f.min"></label>
      <button data-bs-run class="action" :disabled="!!pending||recording||!(f.limit>0&&f.limit<=.3&&Number.isFinite(f.angle)&&f.angle>=0&&f.angle<=90&&Number.isInteger(f.min)&&f.min>0)" @click="calculate('ptm')">このフレームを解析</button>
      <template v-if="pt">
       <p>結晶粒 {{pt.sizes.length}} 個　粒番号 0 は未分類</p>
       <template v-if="pt.sizes.length">
        <button class="link" @click="f.color='結晶粒'">結晶粒で色分け</button>
        <button class="link" @click="csv('grains',[['grain','atoms'],...pt.sizes.map((n,i)=>[i+1,n])])">結晶粒をCSVで保存</button>
       </template>
      </template>
      <p v-if="sample" class="minor">GST225 の空孔や元素の並びを考慮していないため、分類率を結晶化率としては使えません。</p>
       </div>
       <template v-if="colorTe">
        <div class="pair">
         <label>Te の RMSD 上限<select v-model="f.teLimit"><option v-for="r in [.10,.12,.15,.18,.20]" :key="r" :value="r">{{r.toFixed(2)}}</option></select></label>
         <label>灰色の濃さ　{{Math.round(f.gray*100)}}%<input type="range" min="0" max="1" step=".01" v-model.number="f.gray"></label>
        </div>
        <p class="minor">Te の FCC 副格子を簡易 PTM で調べます。Ge・Sb は空孔を含む別の副格子を占めます。各元素の配位数や配向秩序は下のグラフで比較できます。</p>
       </template>
       <div class="pair">
        <label>原子の大きさ<input type="range" min=".25" max="2" step=".05" v-model.number="f.radius"></label>
        <label>拡大率<input type="range" min=".45" max="3" step=".05" v-model.number="f.zoom"></label>
       </div>
       <div class="checks">
        <label v-if="box"><input type="checkbox" v-model="f.cell"> セル</label>
        <label><input type="checkbox" v-model="f.bonds"> 結合</label>
        <label><input type="checkbox" v-model="f.near"> 近傍を強調</label>
        <label v-if="last"><input type="checkbox" v-model="f.trail"> 選択原子の軌跡</label>
       </div>
       <p class="minor" v-if="sample&&f.trail">原本の座標を結び、10 Åを超える跳びで線を切ります。</p>
       <details :open="f.panel==='原子の抽出'">
        <summary>スライス・原子の抽出</summary>
        <div class="pair">
         <label>元素<select v-model="f.element"><option value="">すべて</option><option v-for="k in elements" :key="k">{{k}}</option></select></label>
         <label>原子ID<input v-model="f.ids" placeholder="1, 2, 3"></label>
        </div>
        <div class="pair"><label>配位数の下限<input type="number" min="0" v-model.number="f.lo"></label><label>配位数の上限<input type="number" min="0" v-model.number="f.hi"></label></div>
        <label v-if="dim===3">CNA 構造（現在の判定条件）<select v-model="f.filter"><option value="">すべて</option><option v-for="m in ['FCC','HCP','BCC','ICO','Other','Excluded']" :key="m">{{m}}</option></select></label>
        <button class="link" @click="Object.assign(f,{element:'',ids:'',lo:'',hi:'',filter:'',slice:false})">抽出条件を解除</button>
        <div class="checks"><label><input type="checkbox" v-model="f.slice"> スライス</label>
         <select v-if="f.slice" aria-label="スライス軸" v-model.number="f.axis"><option v-for="(v,i) in ['X','Y','Z']" :key="v" :value="i">{{v}}</option></select>
        </div>
        <div v-if="f.slice" class="pair">
         <label>中心 {{f.position}}%<input type="range" min="0" max="100" v-model.number="f.position"></label>
         <label>厚さ {{f.width}}%<input type="range" min="1" max="100" v-model.number="f.width"></label>
        </div>
        <p class="minor">すべての条件を満たす原子を表示と原子別CSVに適用。近傍とグラフには全原子を使います。</p>
       </details>
       <div class="bar selected"><h2>選択原子</h2>
        <select aria-label="選択原子" v-model.number="f.index"><option v-for="(a,i) in frame.atoms" :key="a.key" :value="i">{{a.el}} #{{a.key}}</option></select>
       </div>
       <p class="minor">{{atom.r.map(fmt).join(' , ')}} Å {{visible.includes(f.index)?'':'（非表示）'}}</p>
       <dl>
        <div v-if="colorTe"><dt>Te 局所構造</dt><dd>{{atom.el!=='Te'?'対象外':region.labels[f.index]==='Other'?'その他':region.labels[f.index]}}</dd></div>
        <div v-if="colorTe&&region.size[f.index]"><dt>連結原子数</dt><dd>{{region.size[f.index]}}</dd></div>
        <div><dt>配位数</dt><dd>{{stats.coord[f.index]}}</dd></div>
        <div v-if="dim===3&&(mode==='CNA'||f.filter)"><dt>CNA</dt><dd>{{detail.label}}</dd></div>
        <div v-if="dim===3"><dt>Q₄ / Q₆</dt><dd>{{orders[f.index].map(fmt).join(' / ')}}</dd></div>
        <div v-if="pt"><dt>PTM / RMSD</dt><dd>{{pt.matches[f.index].label}} / {{fmt(pt.matches[f.index].rms)}}</dd></div>
        <template v-if="!sample">
         <div><dt>変位 (Å)</dt><dd>{{fmt(Math.sqrt(motion[f.t].sq[f.index]))}}</dd></div>
         <div><dt>局所せん断ひずみ</dt><dd>{{fmt(local?.[f.index]?.shear)}}</dd></div>
         <div><dt>D²min (Å²)</dt><dd>{{fmt(local?.[f.index]?.d2)}}</dd></div>
        </template>
       </dl>
       <label v-if="!sample">基準フレーム (0–{{last}})<input type="number" min="0" :max="last" v-model.number="f.ref" @change="f.ref=refIndex"></label>
       <button class="link" :disabled="!visible.length" @click="atomsCSV">表示原子のCSVを保存（{{visible.length}}）</button>
      </template>
     </section>
     <section v-if="!stats.error" class="answers">
      <div class="bar"><h2>原子配置</h2><span>{{sample?'原本フレーム':'Step'}} {{frame.step}}</span></div>
      <div v-if="dim===3" class="checks" :inert="recording"><button v-for="{indices,label} in axisViews" :key="label" type="button" class="action" @click="setAxis(indices)">{{label}}</button></div>
      <canvas ref="canvas" width="1440" height="952" aria-label="回転可能な原子配置" @pointerdown="grab" @pointermove="move" @pointerup="release" @pointercancel="drag=null"></canvas>
      <div class="player" :inert="recording">
       <button aria-label="前のフレーム" :disabled="playing||!f.t" @click="f.t--">◀</button>
       <button class="primary-btn" :disabled="!last||recording" @click="play">{{playing?'停止':'再生'}}</button>
       <button aria-label="次のフレーム" :disabled="playing||f.t===last" @click="f.t++">▶</button>
       <input type="range" aria-label="フレーム" min="0" :max="last" v-model.number="f.t" :disabled="recording">
       <select aria-label="再生速度" v-model.number="f.fps"><option v-for="n in [2,5,10,20,30]" :key="n" :value="n">{{n}} fps</option></select>
      </div>
      <p class="minor" v-if="visible.length!==frame.atoms.length">表示 {{visible.length}} / {{frame.atoms.length}} 原子　凡例は抽出前の集計です。<button class="link" :disabled="recording" @click="panel('原子の抽出')">条件を確認</button></p>
      <div class="legend" v-if="show421">0% <b class="ramp"></b> 100% · 421　{{atom.el}} #{{atom.key}}　{{fraction421(detail)==null?'—':fmt(100*fraction421(detail))+'%'}}</div>
      <div class="legend" v-else-if="mapping.legend"><span v-for="item in mapping.legend" :key="item.name"><i :style="{background:item.color}"></i>{{item.name}}　{{item.count}}</span></div>
      <div class="legend" v-else>0 <b class="ramp"></b> {{fmt(mapping.max)}} · {{mode}}　灰色は未定義</div>
      <div class="graph-controls" :inert="recording">
       <div class="bar"><h3>再生に連動するグラフ</h3><span>Frame {{f.t}} / {{last}}</span></div>
      <label class="plot-check"><input type="checkbox" v-model="f.multi" data-playback @change="!f.multi&&toggleGraph(f.charts[0]||'rdf')">複数のグラフを並べる</label>
       <div class="checks panels" aria-label="グラフの選択">
        <button v-for="[id,title] in graphs" :key="id" class="action" :aria-pressed="f.charts.includes(id)" @click="toggleGraph(id)">{{title}}</button>
       </div>
       <label v-if="last&&f.charts.some(k=>['rdf','angles','sq'].includes(k))"><input type="checkbox" v-model="f.compare"> 破線で初期フレームを重ねる</label>
      </div>
      <div class="plots" :inert="recording">
       <section v-for="id in f.charts" :key="id" :data-chart="id" :class="{wide:id==='order'||f.charts.length===1}">
        <template v-if="id==='rdf'">
         <h3>{{box?'動径分布関数 g(r)':'距離別の原子対数'}}</h3>
         <Spectrum v-if="stats.pairs" :rows="stats.rdf" :reference="reference?.stats.rdf" axis="r (Å)"/>
         <p v-else>該当する原子対はありません。</p>
         <div class="pair"><label v-for="k in ['a','b']" :key="k">元素 {{k.toUpperCase()}}<select v-model="f[k]"><option value="">すべて</option><option v-for="el in elements" :key="el">{{el}}</option></select></label></div>
         <button class="link" :disabled="!stats.pairs" @click="csv('pairs',[['r_A',box?'g_r':'pairs'],...stats.rdf])">距離分布をCSVで保存</button>
        </template>
        <template v-else-if="id==='coord'">
         <h3>配位数分布</h3>
         <div class="hist">
          <div v-for="[k,n] in coordinationBins" :key="k"><span>{{k}}</span><i :style="{width:100*n/coord.length+'%'}"></i><span>{{n}}</span></div>
         </div>
         <p class="minor">平均配位数　{{fmt(coord.reduce((s,v)=>s+v,0)/coord.length)}} · N = {{coord.length}}</p>
         <label>中心元素<select v-model="f.coordEl"><option value="">全元素</option><option v-for="el in elements" :key="el">{{el}}</option></select></label>
         <button class="link" @click="csv('coordination',[['coordination','atoms'],...coordinationBins])">配位数分布をCSVで保存</button>
        </template>
        <TrajectoryOrder v-else-if="id==='order'" :key="source" :frames="frames" :frame="frame" :adj="stats.adj" :orders="orders" :cut="f.cut" :manual="f.box" :avg="f.avg" :t="f.t" :elements="elements" @csv="csv"/>
        <template v-else-if="id==='sq'">
         <h3>構造因子 S(q)</h3>
         <template v-if="sq.rows">
          <Spectrum :rows="qRange(sq.rows)" :reference="qRange(refSq)" axis="q (Å⁻¹)"/>
          <label v-if="!box"><input type="checkbox" v-model="f.forward"> q &lt; 1 Å⁻¹ も表示</label>
          <p class="minor">{{box?'周期系の距離分布から計算します。':'有限系の原子対を等しい重みで集計します。'}} 散乱因子の元素依存性は含みません。</p>
          <button class="link" @click="csv('sq',[['q_invA','S_q'],...sq.rows])">S(q) をCSVで保存</button>
         </template>
         <p v-else role="alert">{{sq.error}}</p>
        </template>
        <template v-else-if="id==='angles'">
         <h3>結合角分布</h3>
        <div class="triple"><label v-for="(k,j) in ['left','center','right']" :key="k">{{['端 A','中心 B','端 C'][j]}}<select v-model="f[k]"><option value="">全元素</option><option v-for="el in elements" :key="el">{{el}}</option></select></label></div>
        <p>∠ABC　{{bonds.count}} 組　平均 {{fmt(bonds.mean)}}°</p>
        <Spectrum v-if="bonds.count" :rows="bonds.rows" :reference="refAngles" axis="θ (°) · Δθ = 2°"/>
        <p v-else class="minor">近接距離と元素の組を確認してください。</p>
        <button class="link" @click="csv('angles',[['center_deg','count'],...bonds.rows])">角度分布をCSVで保存</button>
        </template>
        <template v-else-if="id==='field'">
         <h3>空間分布</h3>
        <div class="pair">
         <label>分布<select v-model="f.kind"><option v-for="k in ['原子密度','組成','Q₄','Q₆']" :key="k">{{k}}</option></select></label>
         <label>各軸の分割数<select v-model="f.res"><option v-for="n in [4,6,8,12,16]" :key="n" :value="n">{{n}}</option></select></label>
        </div>
        <label v-if="f.kind==='組成'">対象元素<select v-model="f.mapEl"><option v-for="el in elements" :key="el">{{el}}</option></select></label>
        <label><input type="checkbox" v-model="f.depth"> 3D 表示（原子配置と連動して回転）</label>
        <svg class="field" viewBox="0 0 300 300" aria-label="空間分布">
         <g v-for="(b,k) in bins" :key="k" :fill="b.fill"><title>{{b.title}}</title><circle v-if="f.depth" :cx="b.x" :cy="b.y" :r="60/f.res" opacity=".8"/><rect v-else :x="b.x" :y="b.y" :width="300/f.res" :height="300/f.res"/></g>
        </svg>
        <div class="legend">0 <b class="ramp"></b> {{fmt(field.max)}} {{f.kind==='原子密度'?'Å⁻³':''}}</div>
        <p class="minor">{{f.depth?'各区画の中心':'XY 投影（右が +X、上が +Y）'}}。空区画は省略。非周期系は原子の座標範囲で分割します。</p>
        <button class="link" @click="csv('field',[['x_A','y_A','z_A','atoms',f.kind],...field.data.map(b=>[...b.center,b.count,b.value])])">分布をCSVで保存</button>
        </template>
        <template v-else-if="id==='vor'">
         <h3>ボロノイ多面体</h3>
        <p>{{atom.el}} #{{atom.key}}</p>
        <div v-if="solid" class="pair"><svg viewBox="-85 -85 170 170"><polygon v-for="(face,j) in shape" :key="j" :points="face.xy" fill="#8373df" stroke="#958aff" :fill-opacity="face.depth>0?.68:.12"/></svg><p>{{fmt(solid.volume)}} Å³<br>{{fmt(solid.area)}} Å²<br><span v-for="(n,k) in solid.counts" :key="k">{{k}}角形 × {{n}}　</span></p></div>
        <p v-else>閉じた領域を取得できません。</p>
        <button data-bs-run class="action" :disabled="!!pending" @click="calculate('cells')">全原子の体積・面数を解析</button>
        <template v-if="cells">
         <p>閉じたセル {{cells.filter(Boolean).length}} 個　灰色は未定義</p>
         <button class="link" @click="csv('voronoi',[['id','volume_A3','area_A2','faces','n3','n4','n5','n6','n7','n8','n9plus'],...cells.map((c,i)=>[frame.atoms[i].key,...(c?[c.volume,c.area,c.faces,...c.counts,c.more]:Array(10).fill(null))])])">ボロノイ指数・体積をCSVで保存</button>
        </template>
        <p class="minor">全原子の解析結果は現在のフレームに限ります。</p>
        </template>
        <template v-else-if="id==='msd'">
      <h3>平均二乗変位・拡散係数</h3>
      <label>対象元素<select v-model="f.msdEl"><option value="">すべて</option><option v-for="el in elements" :key="el">{{el}}</option></select></label>
      <p class="minor">復元方法　{{frames[0].coordinates || (frames[0].unwrapped?'連続座標':'最短変位')}} <span v-if="box&&!frames[0].unwrapped"> · 各軸の移動は保存間隔ごとに半セル未満と仮定</span></p>
      <label><input type="checkbox" v-model="f.drift">{{frames[0].atoms.every(a=>a.mass)?'重心':'座標平均'}}の移動を除く（全対象原子で補正）</label>
      <label v-if="variable||shifted"><input type="checkbox" v-model="f.affine">セル原点の移動と一様伸縮を除く</label>
      <label v-if="frames[0].atoms.some(a=>a.fixed)"><input type="checkbox" v-model="f.moving">固定・駆動原子を除く</label>
      <label v-if="uniformTimes"><input type="checkbox" v-model="f.origins">複数起点で平均（各時間差で最大32起点）</label>
      <p v-if="msd[f.t][1]!=null">MSD　{{fmt(msd[f.t][1])}} Å²</p>
      <p v-if="msd[f.t][1]==null">該当する可動原子がありません。</p><Plot v-else :points="msd" :reference="fit?.line" :index="f.t" :read-only="recording||averagedMSD" @pick="jump($event)" :axis="averagedMSD?'Δt (ps)':times?'t (ps)':'Frame'"/>
      <label v-if="!frames.every((r,i)=>Number.isFinite(r.time)&&(!i||r.time>frames[i-1].time))">保存間隔 (fs)　等間隔の場合のみ<input type="number" step="any" min="0" v-model.number="f.dt"></label>
      <template v-if="times&&!variable&&!demo">
       <div class="pair"><label>{{averagedMSD?'開始フレーム差':'開始フレーム'}}<input type="number" :min="averagedMSD?0:refIndex" :max="last" v-model.number="f.start"></label>
        <label>{{averagedMSD?'終了フレーム差':'終了フレーム'}}<input type="number" min="0" :max="last" v-model.number="f.end"></label></div>
       <p v-if="fit">D　{{fit.D===null?'負の傾きのため算出不可':fmt(fit.D)+' m²/s'}}　 R²　{{fmt(fit.r2)}}</p>
       <p v-if="fit?.seD!=null" class="minor">D の回帰標準誤差　{{fmt(fit.seD)}} m²/s。時間相関や時間原点の重複を考慮していないため、独立試行間のばらつきより小さく出ることがあります。</p>
       <p v-if="!fit&&msd[0][1]!=null">{{averagedMSD?'フレーム差を':'基準フレーム以降を'}}3点以上選択してください。</p>
       <p class="minor">{{averagedMSD?'横軸は時間差、回帰区間はフレーム差で指定します。':'単一起点の推定値です。'}}定常拡散の直線区間を指定してください。</p>
      </template>
      <button class="link" @click="csv('msd',[[averagedMSD?'lag_frames':'step',averagedMSD?'lag_ps':times?'time_ps':'frame','MSD_A2','drift_removed','affine_removed','mobile_only','origins'],...msd.map((r,i)=>[averagedMSD?i:frames[i].step,...r,f.drift,(variable||shifted)&&f.affine,f.moving,averagedMSD?Math.min(32,frames.length-i):1])])">MSDをCSVで保存</button>
        </template>
       </section>
      </div>
      <Plot v-if="mode==='クラスター'&&track&&last" :points="trackSeries" :index="f.t" @pick="!recording&&jump($event)" axis="Frame · 最大原子数"/>
      <template v-if="pt?.sizes.length&&['PTM','結晶粒'].includes(mode)">
       <h3>粒径分布（原子数）</h3>
       <div class="hist"><div v-for="[k,n] in histogram(pt.sizes)" :key="k"><span>{{k}}</span><i :style="{width:100*n/pt.sizes.length+'%'}"></i>{{n}} 粒</div></div>
      </template>
      <div v-if="colorTe" class="te-history">
       <p class="minor">凡例は全 Te 175 原子の内訳です。灰色は未分類の Te と判定対象外の Ge・Sb です。</p>
       <div class="bar"><h3>Te の局所秩序</h3><span>抜粋フレーム　{{f.t}} / {{last}}</span></div>
       <div class="legend"><span><i class="all"></i>分類された Te　{{region.classified}}</span><span><i class="largest"></i>最大連結原子数　{{region.largest}}</span></div>
       <svg class="growth" viewBox="0 0 530 118" role="img" aria-label="Te の局所構造と最大連結原子数の推移">
        <path d="M34 9V91H510M34 50H510M34 9H510" fill="none" stroke="currentColor" opacity=".2"/>
        <polyline :points="growthChart.all" fill="none" stroke="var(--accent)" stroke-width="2"/>
        <polyline :points="growthChart.largest" fill="none" stroke="#dd8319" stroke-width="2" stroke-dasharray="4 3"/>
        <g :transform="'translate('+(34+476*f.t/last)+',0)'">
         <path d="M0 7V94" stroke="currentColor" stroke-width="1.5" opacity=".6"/>
         <circle :cy="growthChart.y(region.largest)" r="4" fill="#dd8319"/>
        </g>
        <g fill="currentColor" font-size="13" text-anchor="end"><text x="27" y="14">{{growthChart.max}}</text><text x="27" y="95">0</text></g>
        <g fill="currentColor" font-size="13" text-anchor="middle"><text v-for="j in [0,60,120,180,240]" :key="j" :x="34+476*j/last" y="110">{{j}}</text></g>
       </svg>
       <div class="checks" :inert="recording">
        <button class="action" @click="jump(0)">初期</button>
        <button v-if="history.first>=0" class="action" @click="jump(history.first)">初の3原子連結</button>
        <button class="action" @click="jump(history.peak)">最大の連結域</button>
        <button class="action" @click="jump(last)">最終</button>
       </div>
       <p class="minor">同じ構造の Te を 5.2 Å 以内で結び、最大の集まりの原子数を示します。連結だけでは安定核と判定できません。</p>
       <button class="link" @click="growthCSV">局所構造の推移をCSVで保存</button>
      </div>
      <p v-if="f.near" class="minor">近傍を強調中です。選択原子と近傍以外は薄く表示します。</p>
      <p class="minor">ドラッグで回転、クリックで原子を選択</p>
<details class="tool-fold movie" :open="recording"><summary>画像・動画を保存</summary>
      <div class="checks">
       <button class="action" @click="canvas.toBlob(b=>save('atoms.png',b))">PNG 保存</button>
       <select v-if="last" aria-label="動画形式" v-model="f.format" :disabled="recording"><option v-if="video">WebM</option><option>GIF</option></select>
       <button v-if="last" class="action" :disabled="!!pending||['PTM','結晶粒','ボロノイ体積'].includes(mode)"  @click="record">{{recording?'中止 '+(f.t+1)+' / '+frames.length:'動画を保存'}}</button>
      </div>
      <p v-if="!video" class="minor">このブラウザはWebM録画に対応していません。</p>
      <p v-else-if="last&&colorTe" class="minor">色分けと凡例を含む全フレームを保存します。</p>
      <p v-else-if="last" class="minor">選択した fps で全フレームを書き出します。PTM・結晶粒・ボロノイ体積は静止画のみです。</p>
</details>







     </section>
    </div>
    <div v-if="pending" class="pending" role="status">解析中… <button class="link" @click="cancel">中止</button></div>
   </template>
   <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
h2{font-size:19px;font-weight:650}h3{margin:12px 0;font-weight:600}
p,label,details{font-size:14px;line-height:1.7}section p,label,details{margin:11px 0}summary{cursor:pointer}
.drop,.checks,.player,.legend{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px}
.drop{padding:15px;border:1px dashed var(--vp-c-brand-2);border-radius:12px;background:var(--vp-c-bg-soft)}
.drop.over,.over{background:var(--vp-c-brand-soft)}.drop .link:first-of-type{margin-left:auto}
.compare,.panels{margin:0 0 16px;gap:6px}.panels .action{margin:0;font-size:14px;padding:7px 13px}
.panels button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
.analysis-card{border-block:1px solid var(--line);padding:10px 0;margin-bottom:10px}
.analysis-card .link[aria-pressed=true]{text-decoration:underline;text-underline-offset:4px;font-weight:700}
.analysis-card .link:disabled{opacity:.45}.events{max-height:144px;overflow:auto}
.triple{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.field{background:#152439;width:100%;max-width:320px;border-radius:6px;margin-bottom:8px}
input[hidden]{display:none}.primary-btn{background:var(--vp-c-brand-3);color:white;padding:8px 14px;border-radius:8px;font-weight:600}
.link,.info a,summary{color:var(--accent);font-weight:550;font-size:14px}.link:hover,.info a:hover{text-decoration:underline}
.paste{margin-bottom:20px}textarea{width:100%;border:1px solid var(--line);padding:6px}
.info,.minor,.data span,.answers .bar span{color:var(--muted);font-size:13px}.info{margin:-6px 0 16px}
.data h2{overflow-wrap:anywhere}
.editor,.answers,.plots section{padding:22px;min-width:0}
.pair,.plots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
input,select{height:38px;margin-top:4px}input[type=checkbox]{display:inline;width:auto;height:auto;margin:0;accent-color:var(--accent)}
input[type=range]{height:24px;padding:0;accent-color:var(--accent)}.checks label{margin:3px 0}
.checks select,.player select,.selected select{width:auto;max-width:58%;margin:0}.selected{margin:18px 0 0}
dl>div{padding:5px 0}dd,dt{font-size:14px}
canvas{width:100%;display:block;border-radius:12px;touch-action:none;cursor:grab}
.player{margin:12px 0;gap:8px}.player input{flex:1;min-width:60px}.player select{font-size:13px}
.legend{max-height:94px;overflow:auto}.legend i{display:inline-block;width:11px;height:11px;margin-right:6px;border-radius:50%}
.te-history{margin-top:8px;border-top:1px solid var(--line)}
.te-history .bar{margin-bottom:0;flex-wrap:wrap}
.te-history .legend{font-size:13px}
.te-history .all,.te-history .largest{width:17px;height:0;border-top:3px solid var(--accent);border-radius:0;vertical-align:middle}
.te-history .largest{border-top:3px dashed #dd8319}
.growth{display:block;width:100%;margin:7px 0}
.ramp{height:10px;width:130px;border-radius:8px;background:linear-gradient(90deg,#5b82ef,#58e8ea,#59ef76,#f6e65a,#ef604f)}
.editor .panels{margin-bottom:12px}
.panels .action{font-size:13px;padding:6px 10px}
.graph-controls{border-top:1px solid var(--line);margin-top:12px;padding-top:10px}
.graph-controls .bar,.graph-controls .panels{margin-bottom:7px}
.graph-controls h3,.plots h3{margin:0;font-size:15px}
.graph-controls label,.plots label,.plots p,.plots button{font-size:13px;margin:5px 0}
.plots{gap:10px;margin-top:10px;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr))}
.plots section{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--vp-c-bg)}
.plots .wide{grid-column:1/-1}
.plots select{height:32px;padding:0 6px}
.plots .hist{line-height:1.5;margin:6px 0}
.plots .hist div{grid-template-columns:24px 1fr 40px;gap:6px}
.hist div span:last-child{text-align:right}
.plots .hist i{border-radius:0 4px 4px 0}
.plots .pair,.plots .triple{gap:6px}
.graph-controls .panels{gap:5px}
.player{margin:8px 0}
.answers>.bar{margin-bottom:10px}
.preset .checks{gap:4px}.preset .action{font-size:12px;padding:5px 8px}
.preset [aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
.hist{max-height:220px;overflow:auto;margin-top:14px;font-size:13px}
.hist div{display:grid;grid-template-columns:40px 1fr 58px;align-items:center;gap:10px}
.hist i{height:10px;background:var(--vp-c-brand-2);border-radius:3px}
[role=alert]{color:var(--vp-c-danger-1)}
.pending{position:sticky;bottom:20px;margin:auto;width:fit-content;background:var(--vp-c-bg);padding:12px 18px;border-radius:14px;box-shadow:var(--vp-shadow-3)}
@media(max-width:860px){.workbench{grid-template-columns:minmax(0,1fr)}.editor,.answers,.plots section{padding:15px}.answers{border-left:none}.drop .link{margin-left:0}.player input{order:5;flex-basis:100%}}
</style>
