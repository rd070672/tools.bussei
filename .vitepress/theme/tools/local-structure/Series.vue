<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref,shallowRef,onMounted,onBeforeUnmount,watch,watchPostEffect,nextTick} from 'vue'
import {materials,folder,decode,shell,selectionFromQuery} from './series.mjs'
import {draw,geometry,colors} from '../trajectory-scene.mjs'
import {openTrajectory} from '../trajectory-transfer.mjs'
import {csv} from '../path-export.mjs'
import LocalCluster from '../LocalCluster.vue'
import PathPlot from '../PathPlot.vue'

// The parent keys this component by material. No trajectory or thresholds are
// shared across different elements.
const props=defineProps({material:String})
const key=props.material,m=materials[key],initial={Al:1,Fe:0,Si:16}[key]
// Keep the existing CSV code, but distinguish coordination from a molecular formula in the figure.
const displayLabel=label=>label==='Si₄'?'四面体型 Si':label
const frames=shallowRef([]),rows=shallowRef([]),scene=ref(),cluster=ref()
const t=ref(0),center=ref(initial),cut=ref(m.cut),threshold=ref(.85),pair=ref(false)
const local=ref(false),az=ref(23),el=ref(18),playing=ref(false),failed=ref(false),transferError=ref(false)
const frame=computed(()=>frames.value[t.value]),row=computed(()=>rows.value[t.value])
const near=computed(()=>shell(frame.value,center.value,cut.value))
const series=computed(()=>[{color:'#138fa0',data:rows.value.map((r,i)=>[i,r.count])}])
const abort=new AbortController()
let worker,timer,drag,points
onMounted(async()=>{
 try{
  const query=new URLSearchParams(location.search)
  const response=await fetch(folder+key+'.dump',{signal:abort.signal})
  if(!response.ok)throw Error()
  const data=decode(await response.text(),key)
  if(abort.signal.aborted)return
  const saved=selectionFromQuery(query,data,0,initial)
  center.value=saved.center;t.value=saved.t;pair.value=saved.pair
  frames.value=data
 }catch{if(!abort.signal.aborted)failed.value=true}
})
const busy=ref(true)
watch([frames,cut,threshold],()=>{
 if(!frames.value.length)return
 stop()
 worker?.terminate()
 busy.value=true
 failed.value=false
 const current=new Worker(new URL('./series.worker.mjs',import.meta.url),{type:'module'})
 worker=current
 current.onmessage=({data})=>{
  if(current!==worker||abort.signal.aborted)return
  const first=!rows.value.length
  if(data.rows)rows.value=data.rows
  else failed.value=true
  busy.value=false
  current.terminate()
  if(first&&location.hash==='#local')nextTick(()=>scene.value?.closest('#local')?.scrollIntoView())
 }
 current.onerror=()=>{
  if(current===worker){failed.value=true;busy.value=false}
  current.terminate()
 }
 worker.postMessage({frames:frames.value,key,cut:cut.value,threshold:threshold.value})
})
onBeforeUnmount(()=>{stop();abort.abort();worker?.terminate()})
function stop(){clearInterval(timer);playing.value=false}
function jump(i){stop();t.value=Math.min(frames.value.length-1,Math.max(0,Math.round(i)))}
function play(){
 if(playing.value)return stop()
 if(t.value===frames.value.length-1)t.value=0
 playing.value=true
 timer=setInterval(()=>{if(++t.value===frames.value.length-1)stop()},240)
}
function reset(){
 stop();center.value=initial;t.value=0;cut.value=m.cut;threshold.value=.85
 pair.value=false;local.value=false;az.value=23;el.value=18
 nextTick(()=>cluster.value?.reset())
}
defineExpose({reset})
function show(i,index){
 jump(i);center.value=index;scene.value.scrollIntoView({block:'center'})
}
watchPostEffect(()=>{
 if(!scene.value||!row.value||busy.value)return
 const {atoms,L,time}=frame.value,index=center.value
 const cloud=geometry(atoms,L,3),adj=atoms.map(()=>[])
 let visible=atoms.map((_,i)=>i)
 if(local.value){
  cloud.mid=[0,0,0];cloud.span=2.25*cut.value
  cloud.xyz[index]=[0,0,0]
  visible=[index]
  for(const {i,v} of near.value){
   cloud.xyz[i]=v;visible.push(i);adj[index].push(i);adj[i].push(index)
  }
 }
 points=draw(scene.value,{f:{az:az.value,el:el.value,index,zoom:1,radius:local.value?2:1,
  bonds:local.value,cut:cut.value,cell:!local.value},cloud,adj,atoms,visible,dim:3,box:L,trail:[],
  paint:row.value.labels.map(l=>l===m.target?colors.FCC:colors.Other),
  caption:key+' #'+(index+1)+'    F'+t.value+'    '+time.toFixed(1)+' ps'})
})
function start(e){
 drag=[e.clientX,e.clientY,az.value,el.value]
 scene.value.setPointerCapture(e.pointerId)
}
function rotate(e){
 if(!drag)return
 az.value=drag[2]+.5*(e.clientX-drag[0]);el.value=drag[3]-.5*(e.clientY-drag[1])
}
function pick(e){
 if(!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>4)return
 const rect=scene.value.getBoundingClientRect()
 const x=720*(e.clientX-rect.left)/rect.width,y=476*(e.clientY-rect.top)/rect.height
 const hit=points?.find(({p,r})=>Math.hypot(p[0]-x,p[1]-y)<=r+2)
 if(hit)center.value=hit.i
}
function png(){
 const a=document.createElement('a')
 a.href=scene.value.toDataURL();a.download=key+'-F'+t.value+'.png';downloadResult(a)
}
function save(){
 const i=center.value
 csv(key+'-local-'+(i+1),[['frame','time_ps','cut_A','q_min','target','count','fraction','mean_coord','atom_id','coord','label','q'],
 ...rows.value.map((r,j)=>[j,frames.value[j].time,cut.value,key==='Si'?threshold.value:'',m.target,r.count,r.count/m.count,r.mean,i+1,r.coord[i],r.labels[i],r.q?.[i]??''])])
}
async function transfer(){
 stop()
 try{await openTrajectory({frames:frames.value,position:t.value,atomIndex:center.value,source:key+' · LAMMPS',dim:3,cut:cut.value})}
 catch{transferError.value=true}
}
</script>
<template>
 <div class="lab">
  <div class="row links">
   <a href="#local">原子の近傍</a>
   <a href="#extract" @click="stop">局所構造の切り出し · DFT / NEB</a>
   <a :href="folder+key+'.dump'" download>{{key}}.dump ↓</a>
   <a :href="folder+'in.'+key" download>in.{{key}} ↓</a>
  </div>
  <p v-if="failed" class="problem" role="alert">軌跡の照合または全フレームの解析に失敗しました。再読み込みしてください。</p>
  <p v-else-if="busy" role="status">全フレームを解析中</p>
  <div id="local" v-if="row" class="workbench" data-conditions>
   <section class="editor">
    <h2>{{m.label}} · {{m.count}} atoms</h2>
    <p>LAMMPS · {{m.model}}<br>{{m.hot}} K (6 ps) → {{m.cold}} K (24 ps)</p>
    <p>結晶の一部を固定して加熱し、固定を解除して急冷した時点を 0 ps とします。</p>
    <label>中心原子<select v-model="center"><option v-for="(a,i) in frame.atoms" :key="i" :value="i">{{key}} #{{a.key}}</option></select></label>
    <div class="controls">
     <label>カットオフ (Å)<select v-model="cut"><option v-for="n in 13" :key="n" :value="+(m.cut+(n-7)*.05).toFixed(2)">{{(m.cut+(n-7)*.05).toFixed(2)}}</option></select></label>
     <label v-if="key==='Si'">q ≥<select v-model="threshold"><option v-for="v in [.65,.7,.75,.8,.85,.9,.95,.99]" :key="v" :value="v">{{v}}</option></select></label>
    </div>
    <template v-if="!busy&&!failed">
     <div class="strip">{{key}} #{{center+1}} · {{displayLabel(row.labels[center])}}<br>
      配位数　{{row.coord[center]}} <span v-if="row.q"> · q = {{row.q[center]?.toFixed(4)??'—'}}</span><br>
      平均配位数　{{row.mean.toFixed(2)}}
     </div>
     <p v-if="key==='Si'">4配位で四面体秩序度 q がしきい値以上の Si を数えます。非晶質にも現れるため、この割合を結晶化率とはみなせません。</p>
     <p v-else>固定カットオフの共通近接原子解析（CNA）で局所構造を判定します。熱振動や距離の設定で判定が変わります。</p>
     <details><summary>近接原子と距離 (Å)</summary>
      <div class="row"><button v-for="a in near" :key="a.i" class="action" @click="center=a.i">#{{a.id}} · {{a.d.toFixed(3)}}</button></div>
     </details>
     <div class="row">
      <button class="action" data-bs-export @click="save">CSV ↓</button>
      <button class="action" @click="transfer">軌跡解析で開く</button>
     </div>
     <p v-if="transferError" role="alert">軌跡を転送できません。dump ファイルを保存し、軌跡解析で読み込んでください。</p>
    </template>
   </section>
   <section class="answers" v-show="!busy&&!failed">
    <div class="bar"><h2>{{key}} · {{frame.time.toFixed(1)}} ps</h2><button class="action" @click="png">PNG ↓</button></div>
    <div class="row">
     <button class="action" :aria-pressed="!local" @click="local=false">セル全体</button>
     <button class="action" :aria-pressed="local" @click="local=true">原子の近傍</button>
    </div>
    <canvas ref="scene" width="1440" height="952" @pointerdown="start" @pointermove="rotate" @pointerup="pick" @lostpointercapture="drag=null" :aria-label="m.label"></canvas>
    <div class="row"><b :style="{color:colors.FCC}">●</b>{{displayLabel(m.target)}}　{{row.count}} / {{m.count}} ({{(100*row.count/m.count).toFixed(1)}} %)
     <b :style="{color:colors.Other}">●</b> その他　{{m.count-row.count}}</div>
    <div class="row">
     <button class="action run" @click="play">{{playing?'停止':'再生'}}</button>
     <button class="action" :disabled="!t" @click="jump(t-1)">−1</button>
     <input type="range" min="0" :max="frames.length-1" :value="t" @input="jump(+$event.target.value)" aria-label="Frame">
     <button class="action" :disabled="t===frames.length-1" @click="jump(t+1)">+1</button>
     <strong>F{{t}} / {{frames.length-1}}</strong>
    </div>
    <PathPlot :series="series" :cursor="t" selectable xlabel="Frame" ylabel="Count" @pick="jump"/>
   </section>
  </div>
  <LocalCluster v-if="row" ref="cluster" data-conditions :frames="frames" :frame="t" :atom="center" :pair="pair" @show="show"/>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>
canvas{touch-action:none;cursor:grab}
#local{scroll-margin-top:110px}
</style>
