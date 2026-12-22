<script setup>
import {ref,computed,shallowRef,watch,onMounted,onBeforeUnmount,nextTick,watchPostEffect} from 'vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import Plot from './md/Plot.vue'
import {analyze,cellAt,displacement,parse} from './trajectory.mjs'
import {webm,capture} from './trajectory-video.mjs'
import {receiveTrajectory} from './trajectory-transfer.mjs'
import {diffusion,histogram,order,shell,strain,structureFactor} from './trajectory-metrics.mjs'
import {draw,geometry,colors,palette,ramp} from './trajectory-scene.mjs'
import {norm,rotate,sub} from './polytope.mjs'

const frames=shallowRef([]),source=ref(''),issue=ref(''),loading=ref(false),dragging=ref(false)
const f=ref({}),input=ref(),canvas=ref(),pasted=ref(''),playing=ref(false),recording=ref(false)
const pt=shallowRef(),series=shallowRef(),pending=ref(''),video=ref(false)
const frame=computed(()=>frames.value[f.value.t]),last=computed(()=>frames.value.length-1)
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(4)):'—'
const sample=computed(()=>frames.value[0]?.sample)
const dim=computed(()=>f.value.dim)
const elements=computed(()=>[...new Set(frames.value[0].atoms.map(a=>a.el))])
const variable=computed(()=>frames.value.some(row=>String(row.L)!==String(frames.value[0].L)))
const box=computed(()=>frame.value.L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number)))
const stats=computed(()=>{
 try{
  const L=box.value
  if(L&&(L.length!==3||!L.every(x=>Number.isFinite(x)&&x>0)))throw Error('セルの3辺を正の数で入力してください。')
  const {cut,a,b}=f.value
  return analyze(frame.value.atoms,L,cut,a,b,dim.value)
 }catch(e){return {error:e.message}}
})
let generation=0,timer,worker,drag,hits=[],exportId=0
function stop(){
 clearTimeout(timer);playing.value=false
 exportId++
 recording.value=false
}
function cancel(){worker?.terminate();worker=null;pending.value=''}
function use(data){
 const rows=data.frames,first=rows[0],d=data.dim||first.dim||3
 let cut=data.cut||(first.sample?3.5:3.1)
 if(first.L)cut=Math.min(cut,...rows.map(row=>.48*Math.min(...row.L.slice(0,d))))
 stop();cancel()
 pt.value=series.value=null
 f.value={t:data.position??0,dim:d,cut:+cut.toPrecision(5),box:'',index:0,az:d===2?0:24,el:d===2?90:21,zoom:1,radius:1,cell:true,
  near:false,trail:false,bonds:false,color:'元素',element:'',ids:'',slice:false,axis:2,position:50,width:35,
  a:'',b:'',ref:0,dt:'',start:0,end:rows.length-1,msdEl:'',fps:10,angle:10,min:3,limit:.12,sq:false,vor:false}
 frames.value=rows;source.value=data.source;issue.value='';pasted.value=''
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
  return {frames:parse(await response.text()),source:'GST225 · Ge₂Sb₂Te₅'}
 })
}
function read(file){
 if(!file)return
 load(async()=>{
  if(file.size>32*1024*1024)throw Error('ファイルは32 MB以内にしてください。')
  return {frames:parse(await file.text()),source:file.name}
 })
}
onMounted(()=>{
 video.value=document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')
 if(location.hash.startsWith('#md-'))load(async()=>{
  const data=await receiveTrajectory()
  if(!data)throw Error('MD のデータを取得できません。計算結果から再度開いてください。')
  return data
 })
 else reset()
})
onBeforeUnmount(()=>{generation++;stop();cancel()})
watch(()=>[frames.value,f.value.cut,f.value.box],()=>{cancel();series.value=null;pt.value=null})
watch(()=>[f.value.t,f.value.limit,f.value.angle,f.value.min],()=>{if(pending.value==='ptm')cancel();pt.value=null;if(['PTM','結晶粒'].includes(f.value.color))f.value.color='元素'})
watch(stats,s=>{if(s?.error)stop()})
const refIndex=computed(()=>Number.isInteger(f.value.ref)&&f.value.ref>=0&&f.value.ref<=last.value?f.value.ref:0)
const motion=computed(()=>sample.value?null:displacement(frames.value,frames.value[0].L||!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number),refIndex.value,f.value.msdEl))
const times=computed(()=>{
 const rows=frames.value
 if(rows.every((row,i)=>Number.isFinite(row.time)&&(!i||row.time>rows[i-1].time)))return rows.map(row=>row.time)
 return f.value.dt>0?rows.map((_,i)=>i*f.value.dt/1000):null
})
const msd=computed(()=>motion.value?.map((v,i)=>[times.value?.[i]??i,v.msd]))
const fit=computed(()=>times.value&&msd.value&&!variable.value&&f.value.start>=refIndex.value?diffusion(msd.value,f.value.start,f.value.end,dim.value):null)
const orders=computed(()=>stats.value.adj.map((ids,i)=>order(shell(frame.value.atoms,box.value,i,ids))))
const baseline=computed(()=>{
 const row=frames.value[refIndex.value],L=row.L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number))
 try{return {row,L,adj:analyze(row.atoms,L,f.value.cut,'','',dim.value).adj}}catch{return null}
})
const local=computed(()=>baseline.value?.adj.map((ids,i)=>{
 const {row,L}=baseline.value
 return strain(shell(row.atoms,L,i,ids),shell(frame.value.atoms,box.value,i,ids),dim.value)
}))
const solid=computed(()=>f.value.vor?cellAt(frame.value.atoms,box.value,f.value.index):null)
const shape=computed(()=>{
 const c=solid.value
 if(!c)return []
 const s=74/Math.max(...c.vertices.map(norm))
 return c.faces.map(face=>{
  const a=face.map(v=>rotate(v,f.value.az,f.value.el))
  return {depth:a.reduce((t,p)=>t+p[2],0)/a.length,xy:a.map(([x,y])=>[x*s,y*s].join(',')).join(' ')}
 }).sort((a,b)=>a.depth-b.depth)
})
const sq=computed(()=>{
 if(!f.value.sq)return null
 try{return {rows:structureFactor(frame.value.atoms,box.value)}}catch(e){return {error:e.message}}
})
function calculate(kind){
 stop();cancel();issue.value=''
 const w=new Worker(new URL('./trajectory.worker.mjs',import.meta.url),{type:'module'})
 worker=w;pending.value=kind
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.error)issue.value=data.error
  else if(kind==='ptm'){pt.value=data;f.value.color='PTM'}
  else series.value=data.rows
  cancel()
 }
 w.onerror=()=>{issue.value='解析に失敗しました。';cancel()}
 const {cut,limit,min,angle}=f.value
 w.postMessage(kind==='ptm'?{atoms:frame.value.atoms,L:box.value,adj:stats.value.adj,limit,min,angle}:{frames:frames.value,L:box.value,cut})
}
const options=computed(()=>['元素','配位数',...(dim.value===3?['CNA','Q₄','Q₆']:[]),
 ...(!sample.value?['変位','局所せん断ひずみ','D²min']:[]),...(pt.value?['PTM','結晶粒']:[])])
const mode=computed(()=>options.value.includes(f.value.color)?f.value.color:'元素')
const mapping=computed(()=>{
 const m=mode.value
 if(['元素','CNA','PTM','結晶粒'].includes(m)){
  const keys=m==='元素'?frame.value.atoms.map(a=>a.el):m==='CNA'?stats.value.labels:m==='PTM'?pt.value.matches.map(a=>a.label):pt.value.ids
  const unique=[...new Set(keys)],legend=unique.map((k,i)=>({name:k,color:m==='結晶粒'&&!k?'#8894aa':Object.hasOwn(colors,k)?colors[k]:palette[i]||'hsl('+137.51*i+' 75% 64%)',count:0}))
  const dict=new Map(legend.map(a=>[a.name,a]))
  const paint=keys.map(k=>{const o=dict.get(k);o.count++;return o.color})
  return {legend,paint}
 }
 const values=frame.value.atoms.map((_,i)=>{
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
  if((element&&el!==element)||(ids.trim()&&!selected.has(key)))return []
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
const caption=computed(()=>[f.value.t+' / '+last.value,times.value?fmt(times.value[f.value.t])+' ps':'',sample.value?'GST225':''].filter(Boolean).join('   ·   '))
function redraw(){
 if(!canvas.value||!frame.value||stats.value.error)return
 hits=draw(canvas.value,{f:f.value,atoms:frame.value.atoms,cloud:cloud.value,box:box.value,dim:dim.value,
  adj:stats.value.adj,visible:visible.value,paint:mapping.value.paint,trail:trail.value,caption:caption.value})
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
function save(name,blob){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function csv(name,rows){
 save(name+'.csv',new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
}
function atomsCSV(){
 const k=f.value.t
 csv('atoms',[['step','id','species','x_A','y_A','z_A','coordination','CNA','Q4','Q6','displacement_A','shear','Dmin2_A2','Exx','Eyy','Ezz','Exy','Exz','Eyz','PTM','RMSD','grain'],
 ...visible.value.map(i=>{
  const {key,el,r}=frame.value.atoms[i],v=sample.value?null:local.value?.[i],E=v?.E,m=pt.value?.matches[i]
  return [frame.value.step,key,el,...r,stats.value.coord[i],dim.value===3?stats.value.labels[i]:null,...(dim.value===3?orders.value[i]:[null,null]),
   sample.value?null:Math.sqrt(motion.value[k].sq[i]),v?.shear,v?.d2,E?.[0][0],E?.[1][1],E?.[2][2],E?.[0][1],E?.[0][2],E?.[1][2],m?.label,m?.rms,pt.value?.ids[i]]
 })])
}
async function record(){
 if(recording.value)return stop()
 stop();pt.value=null;issue.value=''
 const id=exportId,images=[],fps=f.value.fps,previous=f.value.t
 recording.value=true
 let bytes=0
 try{
  for(let i=0;i<=last.value;i++){
   f.value.t=i
   await nextTick()
   if(id!==exportId)return
   const image=await capture(canvas.value)
   if(id!==exportId)return
   bytes+=image.byteLength
   if(bytes>256*1024*1024)throw Error('動画が256 MBを超えました。フレームを間引いてください。')
   images.push(image)
  }
  save('trajectory.webm',webm(images,canvas.value.width,canvas.value.height,fps))
 }catch(e){issue.value=e.message}
 finally{if(id===exportId){recording.value=false;f.value.t=previous}}
}
</script>
<template>
 <div class="physics-tool trajectory" @dragover.prevent="dragging=true" @dragleave.self="dragging=false" @drop.prevent="dragging=false;read($event.dataTransfer.files[0])">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p><h1>MD軌跡解析</h1>
   <p class="tool-desc">記録済みの原子配置を再生し、局所構造や結晶粒、原子の移動を解析します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset"/>
   <div class="drop" :class="{over:dragging}" @dragleave="dragging=false">
    <input ref="input" type="file" hidden @change="read($event.target.files[0]);$event.target.value=''">
    <button class="primary-btn" :disabled="recording" @click="input.click()">ファイルを開く</button>
    <span>XYZ・Extended XYZ・LAMMPS dump をドロップ</span>
    <button class="link" :disabled="recording" @click="reset">GST225 の例を開く</button>
   </div>
   <details class="paste"><summary>座標を貼り付ける</summary>
    <textarea v-model="pasted" rows="4" aria-label="XYZ / LAMMPS dump"></textarea>
    <button class="action" @click="load(()=>({frames:parse(pasted),source:'貼り付け'}))">読み込む</button>
   </details>
   <p v-if="loading" role="status">読み込み中…</p>
   <p v-if="issue" role="alert">{{issue}} <span v-if="frame">現在のデータを保持しています。</span></p>
   <template v-if="frame">
    <div class="bar data"><h2>{{source}}</h2><span>{{frame.atoms.length}} 原子 · {{frames.length}} フレーム · {{dim}}D</span></div>
    <p class="info" v-if="sample">結晶化の記録から250フレームごとに抽出。セル長と時間間隔が不確かなため非周期で表示し、変位・ひずみ・拡散の評価を除外しています。<a :href="sampleURL" download>XYZ を保存</a> · <a href="#gst225">出典と条件</a></p>
    <p class="info" v-else-if="variable">可変セルです。MSDにはセルの伸縮も含まれるため、拡散係数の回帰を行いません。</p>
    <div class="workbench">
     <section class="editor" :inert="recording">
      <div class="bar"><h2>表示と解析条件</h2></div>
      <div class="pair">
       <label>色分け<select :value="mode" @change="f.color=$event.target.value"><option v-for="m in options" :key="m">{{m}}</option></select></label>
       <label>近接距離 (Å)<input type="number" step="any" min="0" v-model.number="f.cut" :disabled="recording"></label>
      </div>
      <label v-if="!frame.L&&!sample">周期セルの3辺 (Å)　空欄で非周期<input v-model="f.box" placeholder="12 12 12" :disabled="recording"></label>
      <p v-if="frame.L" class="minor">周期セル　{{frame.L.slice(0,dim).map(fmt).join(' × ')}} Å</p>
      <p v-if="stats.error" role="alert">{{stats.error}}</p>
      <template v-else>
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
       <details>
        <summary>スライス・原子の抽出</summary>
        <div class="pair">
         <label>元素<select v-model="f.element"><option value="">すべて</option><option v-for="k in elements" :key="k">{{k}}</option></select></label>
         <label>原子ID<input v-model="f.ids" placeholder="1, 2, 3"></label>
        </div>
        <div class="checks"><label><input type="checkbox" v-model="f.slice"> スライス</label>
         <select v-if="f.slice" aria-label="スライス軸" v-model.number="f.axis"><option v-for="(v,i) in ['X','Y','Z']" :key="v" :value="i">{{v}}</option></select>
        </div>
        <div v-if="f.slice" class="pair">
         <label>中心 {{f.position}}%<input type="range" min="0" max="100" v-model.number="f.position"></label>
         <label>厚さ {{f.width}}%<input type="range" min="1" max="100" v-model.number="f.width"></label>
        </div>
        <p class="minor">表示と原子別CSVに適用。近傍とグラフには全原子を使います。</p>
       </details>
       <div class="bar selected"><h2>選択原子</h2>
        <select aria-label="選択原子" v-model.number="f.index"><option v-for="(a,i) in frame.atoms" :key="a.key" :value="i">{{a.el}} #{{a.key}}</option></select>
       </div>
       <p class="minor">{{atom.r.map(fmt).join(' , ')}} Å {{visible.includes(f.index)?'':'（非表示）'}}</p>
       <dl>
        <div><dt>配位数</dt><dd>{{stats.coord[f.index]}}</dd></div>
        <div v-if="dim===3"><dt>CNA</dt><dd>{{stats.labels[f.index]}}</dd></div>
        <div v-if="dim===3"><dt>Q₄ / Q₆</dt><dd>{{orders[f.index].map(fmt).join(' / ')}}</dd></div>
        <div v-if="pt"><dt>PTM / RMSD</dt><dd>{{pt.matches[f.index].label}} / {{fmt(pt.matches[f.index].rms)}}</dd></div>
        <template v-if="!sample">
         <div><dt>変位 (Å)</dt><dd>{{fmt(Math.sqrt(motion[f.t].sq[f.index]))}}</dd></div>
         <div><dt>局所せん断ひずみ</dt><dd>{{fmt(local?.[f.index]?.shear)}}</dd></div>
         <div><dt>D²min (Å²)</dt><dd>{{fmt(local?.[f.index]?.d2)}}</dd></div>
        </template>
       </dl>
       <label v-if="!sample">基準フレーム (0–{{last}})<input type="number" min="0" :max="last" v-model.number="f.ref" @change="f.ref=refIndex"></label>
       <label v-if="dim===3"><input type="checkbox" v-model="f.vor"> ボロノイ多面体</label>
       <template v-if="f.vor">
        <div v-if="solid" class="pair"><svg viewBox="-85 -85 170 170"><polygon v-for="(face,j) in shape" :key="j" :points="face.xy" fill="#8373df" stroke="#958aff" :fill-opacity="face.depth>0?.68:.12"/></svg><p>{{fmt(solid.volume)}} Å³<br>{{fmt(solid.area)}} Å²<br><span v-for="(n,k) in solid.counts" :key="k">{{k}}角形 × {{n}}　</span></p></div>
        <p v-else>閉じた領域を取得できません。</p>
       </template>
       <button class="link" :disabled="!visible.length" @click="atomsCSV">表示原子のCSVを保存（{{visible.length}}）</button>
      </template>
     </section>
     <section v-if="!stats.error" class="answers">
      <div class="bar"><h2>原子配置</h2><span>{{sample?'原本フレーム':'Step'}} {{frame.step}}</span></div>
      <canvas ref="canvas" width="1440" height="952" aria-label="回転可能な原子配置" @pointerdown="grab" @pointermove="move" @pointerup="release" @pointercancel="drag=null"></canvas>
      <div class="player" :inert="recording">
       <button aria-label="前のフレーム" :disabled="playing||!f.t" @click="f.t--">◀</button>
       <button class="primary-btn" :disabled="!last||recording" @click="play">{{playing?'停止':'再生'}}</button>
       <button aria-label="次のフレーム" :disabled="playing||f.t===last" @click="f.t++">▶</button>
       <input type="range" aria-label="フレーム" min="0" :max="last" v-model.number="f.t" :disabled="recording">
       <select aria-label="再生速度" v-model.number="f.fps"><option v-for="n in [2,5,10,20,30]" :key="n" :value="n">{{n}} fps</option></select>
      </div>
      <div class="legend" v-if="mapping.legend"><span v-for="item in mapping.legend" :key="item.name"><i :style="{background:item.color}"></i>{{item.name}}　{{item.count}}</span></div>
      <div class="legend" v-else>0 <b class="ramp"></b> {{fmt(mapping.max)}} · {{mode}}　灰色は未定義</div>
      <p class="minor">ドラッグで回転、クリックで原子を選択</p>
      <div class="checks">
       <button class="action" @click="canvas.toBlob(b=>save('atoms.png',b))">PNG 保存</button>
       <button v-if="last" class="action" :disabled="!video||pending==='ptm'" @click="record">{{recording?'中止 '+(f.t+1)+' / '+frames.length:'動画を保存（WebM）'}}</button>
      </div>
      <p v-if="!video" class="minor">このブラウザはWebM録画に対応していません。</p>
      <p v-else-if="last" class="minor">選択した fps で全フレームを書き出します。PTM・結晶粒は静止画のみです。</p>
     </section>
    </div>
    <div class="plots" v-if="!stats.error" :inert="recording">
     <section>
      <h2>{{box?'動径分布関数 g(r)':'距離別の原子対数'}}</h2>
      <div class="pair"><label v-for="k in ['a','b']" :key="k">元素 {{k.toUpperCase()}}<select v-model="f[k]"><option value="">すべて</option><option v-for="el in elements" :key="el">{{el}}</option></select></label></div>
      <Plot v-if="stats.pairs" :points="stats.rdf" axis="r (Å)"/><p v-else>該当する原子対はありません。</p>
      <button class="link" :disabled="!stats.pairs" @click="csv('pairs',[['r_A',box?'g_r':'pairs'],...stats.rdf])">距離分布をCSVで保存</button>
     </section>
     <section>
      <h2>配位数分布</h2>
      <p class="minor">平均配位数　{{fmt(stats.coord.reduce((s,v)=>s+v,0)/stats.coord.length)}}</p>
      <div class="hist">
       <div v-for="[k,n] in histogram(stats.coord)" :key="k"><span>{{k}}</span><i :style="{width:100*n/frame.atoms.length+'%'}"></i><span>{{n}}</span></div>
      </div><p class="minor">左は配位数、右は原子数</p>
     </section>
     <section v-if="dim===3">
      <h2>結合配向秩序 Q₄・Q₆</h2>
      <p>近接原子が3個以上の原子について平均し、時間変化を表示します。</p>
      <button class="action" :disabled="!!pending" @click="calculate('series')">全フレームを解析</button>
      <template v-if="series">
       <p>Q₄　{{fmt(series[f.t][1])}}　 Q₆　{{fmt(series[f.t][2])}}　 N = {{series[f.t][3]}}</p>
       <Plot v-if="series.every(r=>r[3])" :points="series.map(r=>[r[0],r[1]])" :reference="series.map(r=>[r[0],r[2]])" :index="f.t" axis="Frame · Q₄ (―) / Q₆ (--)"/>
       <p v-else>対象原子のないフレームを含みます。CSVで確認できます。</p>
       <button class="link" @click="csv('order',[['frame','Q4','Q6','N'],...series])">Q₄・Q₆をCSVで保存</button>
      </template>
     </section>
     <section v-if="dim===3">
      <h2>構造因子 S(q)</h2>
      <p>{{box?'周期系の距離分布から計算します。':'有限系の原子対を等しい重みで集計します。'}} 散乱因子の元素依存性は含みません。</p>
      <label><input type="checkbox" v-model="f.sq"> S(q) を表示</label>
      <template v-if="sq?.rows">
       <Plot :points="sq.rows" axis="q (Å⁻¹)"/>
       <button class="link" @click="csv('sq',[['q_invA','S_q'],...sq.rows])">S(q) をCSVで保存</button>
      </template>
      <p v-else-if="sq?.error" role="alert">{{sq.error}}</p>
     </section>
     <section v-if="dim===3">
      <h2>PTM・結晶粒の識別</h2>
      <p>表示フレームのSC・FCC・HCP・BCCを簡易PTMで判定します。近接距離内の原子を使います。</p>
      <div class="pair">
       <label>RMSD 上限<input type="number" min=".01" max=".3" step=".01" v-model.number="f.limit"></label>
       <label>方位差 (°)<input type="number" min="0" max="90" v-model.number="f.angle"></label>
      </div>
      <label>最小原子数<input type="number" min="1" v-model.number="f.min"></label>
      <button class="action" :disabled="!!pending||recording||!(f.limit>0&&f.limit<=.3&&Number.isFinite(f.angle)&&f.angle>=0&&f.angle<=90&&Number.isInteger(f.min)&&f.min>0)" @click="calculate('ptm')">このフレームを解析</button>
      <template v-if="pt">
       <p>結晶粒 {{pt.sizes.length}} 個　粒番号 0 は未分類</p>
       <template v-if="pt.sizes.length">
        <button class="link" @click="f.color='結晶粒'">結晶粒で色分け</button>
        <h3>粒径分布（原子数）</h3>
        <div class="hist"><div v-for="[k,n] in histogram(pt.sizes)" :key="k"><span>{{k}}</span><i :style="{width:100*n/pt.sizes.length+'%'}"></i>{{n}} 粒</div></div>
        <button class="link" @click="csv('grains',[['grain','atoms'],...pt.sizes.map((n,i)=>[i+1,n])])">結晶粒をCSVで保存</button>
       </template>
      </template>
      <p v-if="sample" class="minor">GST225 の空孔や元素の並びを考慮していないため、分類率を結晶化率としては使えません。</p>
     </section>
     <section v-if="!sample&&last">
      <h2>平均二乗変位・拡散係数</h2>
      <label>対象元素<select v-model="f.msdEl"><option value="">すべて</option><option v-for="el in elements" :key="el">{{el}}</option></select></label>
      <p>MSD　{{fmt(motion[f.t].msd)}} Å²</p>
      <Plot :points="msd" :reference="fit?.line" :index="f.t" :axis="times?'t (ps)':'Frame'"/>
      <label v-if="!frames.every((r,i)=>Number.isFinite(r.time)&&(!i||r.time>frames[i-1].time))">保存間隔 (fs)　等間隔の場合のみ<input type="number" step="any" min="0" v-model.number="f.dt"></label>
      <template v-if="times&&!variable">
       <div class="pair"><label>開始フレーム<input type="number" :min="refIndex" :max="last" v-model.number="f.start"></label>
        <label>終了フレーム<input type="number" min="0" :max="last" v-model.number="f.end"></label></div>
       <p v-if="fit">D　{{fit.D===null?'負の傾きのため算出不可':fmt(fit.D)+' m²/s'}}　 R²　{{fmt(fit.r2)}}</p>
       <p v-else>基準フレーム以降を3点以上選択してください。</p>
       <p class="minor">重心移動を含む単一起点の推定値です。定常拡散の直線区間を指定してください。</p>
      </template>
      <button class="link" @click="csv('msd',[['step',times?'time_ps':'frame','MSD_A2'],...msd.map((r,i)=>[frames[i].step,...r])])">MSDをCSVで保存</button>
     </section>
    </div>
    <div v-if="pending" class="pending" role="status">解析中… <button class="link" @click="cancel">中止</button></div>
   </template>
   <div class="vp-doc notes"><slot/></div>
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
.drop.over,.over{background:var(--vp-c-brand-soft)}.drop .link{margin-left:auto}
input[hidden]{display:none}.primary-btn{background:var(--vp-c-brand-3);color:white;padding:8px 14px;border-radius:8px;font-weight:600}
.link,.info a,summary{color:var(--accent);font-weight:550;font-size:14px}.link:hover,.info a:hover{text-decoration:underline}
.paste{margin-bottom:20px}textarea{width:100%;border:1px solid var(--line);padding:6px}
.info,.minor,.data span,.answers .bar span{color:var(--muted);font-size:13px}.info{margin:-6px 0 16px}
.data h2{overflow-wrap:anywhere}.workbench{grid-template-columns:minmax(300px,.8fr) minmax(0,1.5fr)}
.editor,.answers,.plots section{padding:22px;min-width:0}
.pair,.plots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
input,select{height:38px;margin-top:4px}input[type=checkbox]{display:inline;width:auto;height:auto;margin:0;accent-color:var(--accent)}
input[type=range]{height:24px;padding:0;accent-color:var(--accent)}.checks label{margin:3px 0}
.checks select,.player select,.selected select{width:auto;max-width:58%;margin:0}.selected{margin:18px 0 0}
dl>div{padding:5px 0}dd,dt{font-size:14px}
canvas{width:100%;display:block;border-radius:12px;touch-action:none;cursor:grab}
.player{margin:12px 0;gap:8px}.player input{flex:1;min-width:60px}.player select{font-size:13px}
.legend{max-height:94px;overflow:auto}.legend i{display:inline-block;width:11px;height:11px;margin-right:6px;border-radius:50%}
.ramp{height:10px;width:130px;border-radius:8px;background:linear-gradient(90deg,#5b82ef,#58e8ea,#59ef76,#f6e65a,#ef604f)}
.plots{gap:18px;margin-top:20px}.plots section{border:1px solid var(--line);border-radius:14px}
.hist{max-height:220px;overflow:auto;margin-top:14px;font-size:13px}
.hist div{display:grid;grid-template-columns:40px 1fr 58px;align-items:center;gap:10px}
.hist i{height:10px;background:var(--vp-c-brand-2);border-radius:3px}
[role=alert]{color:var(--vp-c-danger-1)}
.pending{position:sticky;bottom:20px;margin:auto;width:fit-content;background:var(--vp-c-bg);padding:12px 18px;border-radius:14px;box-shadow:var(--vp-shadow-3)}
@media(max-width:860px){.workbench,.plots{grid-template-columns:1fr}.editor,.answers,.plots section{padding:15px}.answers{border-left:none}.drop .link{margin-left:0}.player input{order:5;flex-basis:100%}}
</style>
