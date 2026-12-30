<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {ref,computed,reactive,shallowRef,onMounted,watch} from 'vue'
import {defaults,solvePath,saddle,arc,walk} from './path.mjs'
import {discover} from './discover.mjs'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile,canvasPng} from '../simulation-files.mjs'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import PathPlot from '../PathPlot.vue'
import Landscape from './Landscape.vue'
import CrystalPath from './CrystalPath.vue'
import KmcHistory from './KmcHistory.vue'

const tabs=['二重井戸 · NEB / CI-NEB / String','一次元鎖 · オンザフライ KMC','四つの谷 · Off-lattice KMC','結晶構造と DFT']
const crystal=ref()
const generation=ref(0),busy=ref(false)
const methods=['NEB','CI-NEB','String']
const tab=ref(3),which=ref(1),index=ref(0),error=ref('')
const p=reactive({...defaults}),applied=shallowRef({...defaults})
const km=reactive({temperature:600,steps:60,seed:225,trials:80})
const results=shallowRef([]),events=shallowRef([])
const params=[
 ['images','両端を含む点数',5,31,1],['height','H (eV)',.1,2,.01],
 ['offset','Δ (eV)',-2,2,.01],['bend','b (Å)',-1,1,.05],
 ['spring','k (eV/Å²)',.2,6,.1],['tol','F (eV/Å)',.00001,.1,.00001],['steps','最大反復数',1,6000,100]
]
const settings=[['temperature','T (K)',250,1200],['steps','遷移数',1,500],['seed','乱数シード',0,4294967295],['trials','探索数 / 状態',1,500]]
const chosen=computed(()=>results.value[which.value])
const snap=computed(()=>chosen.value?.history[index.value])
const profile=computed(()=>arc(snap.value.points).map((s,i)=>[s,snap.value.energies[i]]))
const event=computed(()=>events.value[index.value])
const coords=x=>Array.isArray(x)?'('+x.map(a=>a.toFixed(2)).join(', ')+')':String(x)
const trace=ref(),view=ref('profile'),overlays=ref([])
const colors=['#12858e','#cc7e25','#9273cf']
const axisLabels={profile:'s (Å)',force:'Iteration',barrier:'Iteration'}
const valueLabels={profile:'ΔE (eV)',force:'Max force (eV/Å)',barrier:'Barrier (eV)'}
const series=computed(()=>[which.value,...overlays.value.filter(i=>i!==which.value)].map(i=>{
 const r=results.value[i]
 const state=i===which.value?snap.value:r.final
 const data=view.value==='profile'?arc(state.points).map((s,j)=>[s,state.energies[j]])
   :r.history.map(h=>[h.iter,view.value==='force'?h.residual:h.energies[h.peak]])
 return {label:methods[i],color:colors[i],dots:view.value==='profile',data,selected:i===which.value}
}))
function pickIteration(x){
 const history=chosen.value.history
 index.value=history.reduce((best,h,i)=>Math.abs(h.iter-x)<Math.abs(history[best].iter-x)?i:best,0)
}
function changeTab(i){
 if(busy.value||tab.value===i)return
 tab.value=i
 run()
}
function select(i){which.value=i;index.value=chosen.value.history.length-1}
function run(manual=false){
 if(manual===true&&tab.value<3)meter.start()
 error.value='';results.value=[];events.value=[];index.value=0
 try{
  applied.value={...p}
  if(tab.value===0){
   results.value=['neb','ci','string'].map(m=>solvePath(applied.value,m))
   select(which.value)
  }else if(tab.value<3){
   const {temperature,steps,seed,trials}=km
   if(seed<0||seed>4294967295)throw Error('range')
   events.value=tab.value===1?walk(applied.value,temperature,steps,seed):discover(temperature,steps,seed,trials)
  }
  meter.end(results.value.some(x=>!x.converged)?'unconverged':'complete')
 }catch(e){meter.end('error');error.value=e.message}
}
function reset(){
 Object.assign(p,defaults);Object.assign(km,{temperature:600,steps:60,seed:225,trials:80})
 view.value='profile';overlays.value=[]
 generation.value++;busy.value=false;tab.value=3;which.value=1;run()
}
const answers=ref(null)
const files=computed(()=>{
 const current=snap.value
 const items=[
  jsonFile('conditions.json','条件 JSON',()=>({mode:tabs[tab.value],path:tab.value===2?undefined:applied.value,kmc:tab.value?km:undefined,method:current?methods[which.value]:undefined,index:index.value})),
   plotFile('profile.png',current?'グラフ PNG':'遷移グラフ PNG',()=>current?answers.value.querySelector('svg'):trace.value.svg,
    current?methods[which.value]+' · '+current.iter+' it.':trace.value?.title,current?series.value:trace.value?.legend)
 ]
 if(current||event.value?.exits)items.push(file('landscape.png','経路 PNG',()=>canvasPng(answers.value.querySelector('canvas'))))
 if(current){
  items.push(file(methods[which.value]+'-iter'+current.iter+'.csv','表示経路 CSV',()=>[['s_A','energy_eV'],...profile.value]))
  results.value.forEach((r,i)=>items.push(file(methods[i]+'.csv',methods[i]+' 履歴 CSV',()=>[
   ['iteration','image','x_A','y_A','s_A','energy_eV','residual_eV_A','climbing','converged'],
   ...r.history.flatMap(h=>arc(h.points).map((s,j)=>[h.iter,j,...h.points[j],s,h.energies[j],h.residual,h.climb,r.converged&&h===r.history.at(-1)]))
  ])))
 }else{
  items.push(file('events.csv','遷移 CSV',()=>[['step','time_s','wait_s','from_x','from_y','to_x','to_y','barrier_eV','rate_per_s'],
   ...events.value.map((e,i)=>{
    const exit=e.exits?e:e.to>e.from?e.right:e.left
    return [i+1,e.time,e.wait,...(e.exits?[...e.from,...e.to]:[e.from,'',e.to,'']),exit.barrier,exit.k]
   })]),jsonFile('exits.json','遷移候補 JSON',()=>events.value))
 }
 return items
})
async function share(input){
 if(!input){
  return tab.value===3?{tab:3,...crystal.value.share()}:{tab:tab.value,which:which.value,path:{...p},km:{...km}}
 }
 if(![0,1,2,3].includes(input.tab)||busy.value)throw Error()
 if(input.tab===3)crystal.value.share(input)
 else{
  if(![0,1,2].includes(input.which))throw Error()
  for(const [list,values] of [[params,input.path],[settings,input.km]]){
   for(const [k,,min,max] of list){
    const v=values[k]
    if(!Number.isFinite(v)||v<min||v>max||(['steps','images','seed','trials'].includes(k)&&!Number.isInteger(v)))throw Error()
   }
  }
  for(const [k] of params)p[k]=input.path[k]
  for(const [k] of settings)km[k]=input.km[k]
  which.value=input.which
  results.value=[];events.value=[]
 }
 tab.value=input.tab
}
watch([p,km],()=>{results.value=[];events.value=[];error.value=''})
onMounted(run)
</script>
<template>
 <div class="physics-tool lab" data-share="neb-1" @tool-settings="$event.detail.request=share">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p><h1>反応経路とエネルギー障壁</h1>
   <p class="tool-desc">共通の結晶構造と DFT 条件で、エネルギー経路、鞍点、状態間の遷移と待ち時間を調べます。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset"/>
   <section class="modes">
    <h2>計算対象</h2>
    <div class="mode-row" role="group" aria-label="計算対象">
     <button v-for="i in [3,0,1,2]" :key="i" :aria-pressed="tab===i" :disabled="busy" @click="changeTab(i)">
      {{['二重井戸','一次元鎖','四つの谷','結晶構造と DFT'][i]}}
      <small>{{['演習 · NEB / CI-NEB / String','演習 · オンザフライ KMC','演習 · Off-lattice KMC','実構造・ファイル・例題'][i]}}</small>
     </button>
    </div>
   </section>
   <CrystalPath ref="crystal" v-show="tab===3" :key="generation" @busy="busy=$event"/>
   <div v-if="tab!==3" class="workbench">
    <section class="editor">
      <h2>{{tab===0?'連続座標の二重井戸':tab===1?'左右の障壁を逐次計算':'格子を仮定せず鞍点を探索'}}</h2>
      <p v-if="tab===0">直線から出発し、両端を固定して経路を緩和します。H は山の高さの係数、Δ は終点の相対エネルギー、b は谷の曲がりです。</p>
      <p v-if="tab===1">左右への移動を許した一次元鎖で、初めて訪ねた区間の障壁を CI-NEB で求め、逆方向にも同じ鞍点を使います。</p>
      <p v-if="tab===2">四つの谷を持つ二次元モデルです。初めて訪れた状態で乱数から停留点を探し、鞍点の両側を下って移動先を決めます。探索数が少ないと経路を見落とします。</p>
      <div v-if="tab" class="controls">
       <label v-for="[key,label,min,max] in settings.slice(0,2)" :key="key">{{label}}<input type="number" v-model.number="km[key]" :min="min" :max="max"></label>
      </div>
      <details v-if="tab" class="fold"><summary>乱数と探索<small>シード {{km.seed}}</small></summary>
       <div class="controls">
       <label v-for="[key,label,min,max] in settings.slice(2,tab===2?4:3)" :key="key">{{label}}<input type="number" v-model.number="km[key]" :min="min" :max="max"></label>
       </div>
      </details>
      <template v-if="tab!==2">
       <component :is="tab?'details':'div'" :class="{fold:tab}">
        <summary v-if="tab">ポテンシャルと経路<small>{{p.images}} 点 · H = {{p.height}} eV</small></summary>
        <div class="controls">
        <label v-for="[key,label,min,max,step] in params.slice(0,4)" :key="key">{{label}}<input type="number" :min="min" :max="max" :step="step" v-model.number="p[key]"></label>
        </div>
       </component>
       <details class="fold"><summary>ばねと収束条件<small>最大 {{p.steps}} 回 · {{p.tol}} eV/Å</small></summary>
        <div class="controls">
        <label v-for="[key,label,min,max,step] in params.slice(4)" :key="key">{{label}}<input type="number" :min="min" :max="max" :step="step" v-model.number="p[key]"></label>
       </div>
       <p class="minor">5 ≤ N ≤ 31 · 0.1 ≤ H ≤ 2 · |Δ| ≤ H · |b| ≤ 1<br>0.2 ≤ k ≤ 6 · 10⁻⁵ ≤ F ≤ 0.1 · 1–6000</p>
       </details>
      </template>
      <button data-bs-run class="action run" @click="run(true)">{{tab?'遷移を計算':'3手法を計算'}}</button>
      <p v-if="error" class="problem">{{error==='range'?'入力範囲を確認してください。鎖では 0.8 H 以上の山を使い、H と Δ に余裕が必要です。':'探索数または反復上限を増やすか、条件を見直してください。'}}</p>
      <p class="minor">教育用ポテンシャルを用いたモデル計算です。GST225 の物性値は含みません。</p>
      <template v-if="chosen">
       <h2>最終結果を比較 · eV</h2>
       <button v-for="(r,i) in results" :key="i" class="method" :aria-pressed="i===which" @click="select(i)">
        <b>{{methods[i]}}</b> {{r.converged?r.barrier.toFixed(6):'未収束'}} <small>{{r.final.iter}} it.</small>
       </button>
       <p>解析解　{{saddle(applied).toFixed(6)}} eV</p>
      </template>
    </section>
    <section ref="answers" class="answers">
     <template v-if="snap">
      <div class="bar"><h2>{{methods[which]}} · {{snap.climb?'CI':'U(x,y)'}}</h2></div>
      <Landscape :p="applied" :snap="snap"/>
      <div class="row">反復 {{snap.iter}}<input type="range" min="0" :max="chosen.history.length-1" v-model.number="index" aria-label="Iteration"></div>
      <p class="minor">黄は経路の最高点、緑は始点、橙は終点です。</p>
      <div class="strip">{{index===chosen.history.length-1&&chosen.converged?'収束':'未収束'}} · F = {{snap.residual.toExponential(2)}} eV/Å<br>
       順方向 / 逆方向　{{snap.energies[snap.peak].toFixed(5)}} / {{(snap.energies[snap.peak]-applied.offset).toFixed(5)}} eV</div>
      <label>グラフ<select v-model="view">
       <option value="profile">経路に沿ったエネルギー</option>
       <option value="force">最大力の推移</option>
       <option value="barrier">順方向の障壁の推移</option>
      </select></label>
      <div class="row checks">
       <label v-for="(name,i) in methods" :key="i">
        <input type="checkbox" :checked="i===which||overlays.includes(i)" :disabled="i===which"
          @change="overlays=$event.target.checked?[...overlays,i]:overlays.filter(j=>j!==i)" :style="{accentColor:colors[i]}">
        <i :style="{background:colors[i]}"/>{{name}}
       </label>
      </div>
      <PathPlot :series="series" :cursor="view==='profile'?profile[snap.peak][0]:snap.iter" :xlabel="axisLabels[view]" :ylabel="valueLabels[view]" :selectable="view!=='profile'" @pick="view!=='profile'&&pickIteration($event)"/>
      <p class="minor" v-if="view==='profile'&&series.length>1">太線は選択した反復、細線は各手法の最終反復です。未収束の経路は参考値です。</p>
      <p class="minor" v-else-if="view!=='profile'">グラフ上で反復を選ぶと、{{methods[which]}} の経路が変わります。</p>
     </template>
     <template v-else-if="event">
      <div class="bar"><h2>{{coords(event.from)}} → {{coords(event.to)}}</h2></div>
      <Landscape v-if="event.exits" :event="event"/>
      <div class="row">{{index+1}} / {{events.length}}<input type="range" min="0" :max="events.length-1" v-model.number="index" aria-label="Jump"></div>
      <div class="strip">t = {{event.time.toExponential(4)}} s · Δt = {{event.wait.toExponential(3)}} s<br>
       {{tab===1?'計算済み区間':'探索済み状態'}}　{{event.computed}}</div>
      <details class="fold"><summary>遷移先ごとの障壁と速度</summary>
      <p v-for="(a,i) in event.exits||[event.left,event.right]" :key="i">{{event.exits?coords(a.to):i?'→':'←'}} · {{a.barrier.toFixed(4)}} eV · {{a.k.toExponential(3)}} s⁻¹</p>
      </details>
      <p v-if="event.exits" class="minor">黄線は選んだ経路の始点・鞍点・終点を結びます。</p>
      <KmcHistory ref="trace" :events="events" :index="index" :model="tab===1?'chain':'surface'" @pick="index=$event"/>
     </template>
     <p v-else>条件を指定し、計算を実行してください。</p>
     <details class="fold" v-if="snap||event"><summary>結果を保存（CSV・PNG・JSON・ZIP）</summary>
     <SimulationFiles v-if="snap||event" :name="['neb','kmc','off-lattice'][tab]" :items="files"/>
     </details>
    </section>
   </div>
   <div class="row links"><a href="/tools/local-structure">結晶化過程の局所構造解析</a><a href="/tools/dft">DFT</a><a href="/tools/md">MD</a><a href="/tools/monte-carlo">Monte Carlo</a></div>
   <details class="notes fold"><summary>モデルケース・計算原理・適用範囲</summary><div class="vp-doc"><slot/></div></details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped src="../simulation-ui.css"></style>
<style scoped>
.checks label{display:flex;gap:5px;align-items:center;cursor:pointer}
.checks input{appearance:auto;width:16px;height:16px}
.checks i{display:block;width:14px;height:3px}
.lab .fold>summary{margin:0}
.lab .run{margin:12px 0;padding:9px 18px;border-radius:8px;font-size:15px}
.method{display:flex;justify-content:space-between;width:100%;padding:9px 12px;gap:6px;border-radius:8px;font-variant-numeric:tabular-nums}
</style>
