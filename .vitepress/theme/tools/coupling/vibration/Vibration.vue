<script setup>
import Reading from '../Reading.vue'
import Milestones from '../Milestones.vue'
import {ref,computed,watch,shallowRef,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase,useData} from 'vitepress'
import ToolFooter from '../../ToolFooter.vue'
import {entries as fields,groups,materials,ints as integers,defaults,preset,presets,material,issue,errors,clean,signature} from './settings.mjs'
import {restore} from './archive.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import Results from './Results.vue'
import Hop from './Hop.vue'
const hop=ref(false)
function mode(v){
 end()
 hop.value=v
 const url=new URL(location.href)
 url.hash=v?'vacancy':''
 history.replaceState(history.state,'',url)
}
import Guide from './Guide.vue'
const p=ref(defaults()),busy=ref(false),paused=ref(false),loading=ref(false),config=ref(-1)
const rows=shallowRef([]),bank=shallowRef({}),index=ref(0),playing=ref(false),error=ref(''),origin=ref('')
const elapsed=ref(0),progress=shallowRef(null)
const cache=shallowRef(null),reuse=ref(true),used=ref(0)
const compatible=computed(()=>cache.value?.signature===signature(p.value))
const problem=computed(()=>issue(p.value))
const badField=computed(()=>fields.find(a=>a[0]===problem.value))
const frames=computed(()=>rows.value.filter(r=>r.frame))
const row=computed(()=>frames.value[index.value])
let timer,worker,token=0,started=0,follow=true
function end(){clearInterval(timer);playing.value=false}
function stop(){
 worker?.terminate()
 worker=null;end();busy.value=paused.value=false
 progress.value=null
}
function reset(){
 token++;stop()
 rows.value=[];bank.value={};index.value=0;elapsed.value=0;origin.value=error.value=''
 loading.value=false;follow=true
}
watch(p,reset,{deep:true,flush:'sync'})
function nearest(step){
 let i=0
 frames.value.forEach((r,j)=>{if(Math.abs(r.stats.step-step)<Math.abs(frames.value[i].stats.step-step))i=j})
 pick(i)
}
function pick(i){end();index.value=i;follow=i===frames.value.length-1}
function play(){
 if(playing.value)return end()
 if(index.value===frames.value.length-1)index.value=0
 playing.value=true;follow=false
 timer=setInterval(()=>{if(index.value===frames.value.length-1)end();else index.value++},60)
}
function run(){
 if(problem.value)return
 reset()
 const now=token,prior=reuse.value&&compatible.value?cache.value.bank:null
 used.value=0
 started=performance.now();busy.value=true
 function fail(e){
   if(now!==token)return
   stop();error.value=errors[e]||errors.numeric
 }
 try{
   worker=new Worker(new URL('./vibration.worker.mjs',import.meta.url),{type:'module'})
   worker.onerror=()=>fail('numeric')
   worker.onmessage=({data})=>{
     if(now!==token)return
     elapsed.value=(performance.now()-started)/1000
     if(data.error)return fail(data.error)
     if(data.progress)progress.value=data.progress
     if(data.rows){
       progress.value=null
       const next={...bank.value}
       for(const {k,pair} of data.samples){
         next[k]=pair
         if(prior?.[k])used.value+=2
       }
       if(data.samples.length)bank.value=next
       rows.value=rows.value.concat(data.rows)
       if(follow)index.value=frames.value.length-1
     }
     if(data.paused)paused.value=true
     if(data.done){
       cache.value={signature:signature(p.value),bank:{...(prior||{}),...bank.value}}
       stop();origin.value='done'
     }
   }
   worker.postMessage({p:toRaw(p.value),cache:prior})
 }catch{fail('numeric')}
}
async function open(file){
 reset()
 const now=token
 loading.value=true
 try{
   if(file?.name.endsWith('.json')){
     const q=clean(JSON.parse(await file.text()))
     if(now===token)p.value=q
     return
   }
   const blob=file||await (await fetch(withBase('/tools/dft-md-si.bin'))).blob()
   const data=await restore(blob)
   if(now!==token)return
   p.value=data.p;bank.value=data.bank;rows.value=data.rows;index.value=file?frames.value.length-1:Math.min(36,frames.value.length-1)
   if(!file)cache.value={signature:signature(data.p),bank:data.bank}
   origin.value=file?'file':'sample'
 }catch{if(now===token)error.value=file?errors.input:errors.load}
 finally{if(now===token)loading.value=false}
}
onMounted(()=>{hop.value=location.hash==='#vacancy';if(!hop.value)open()})
onUnmounted(()=>{token++;stop()})
const {frontmatter}=useData()
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
   <a class="tool-label" :href="withBase('/tools/multiscale#dft-md')">← <span>マルチスケール計算</span></a>
   <h1>{{frontmatter.title}}</h1>
   <p class="tool-desc">電子励起に伴う光学振動と、Al の空孔移動を選べます。どちらも特定の変位に沿った DFT の力で多原子 MD を補正します。</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading :id="hop?'vacancy':'dft-md'"/>
  <div class="row tabs modes">
   <button id="optic-mode" :disabled="busy" :aria-pressed="!hop" @click="mode(false);if(!rows.length)open()">電子励起と結合振動</button>
   <button id="vacancy-mode" :disabled="busy" :aria-pressed="hop" @click="mode(true)">空孔移動</button>
  </div>
  <Hop v-if="hop"/>
  <template v-else>
  <section class="setup">
   <div class="bar">
     <h2>計算条件</h2>
     <div class="row">
      <button :disabled="busy||loading" @click="open()">Si 計算例</button>
      <button :disabled="busy" @click="p=defaults()">初期設定</button>
      <button :disabled="!!problem" @click="save('optic.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
      <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.dmd" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
     </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>結晶<select id="material" :value="p.material" @change="p={...p,...material($event.target.value)}"><option v-for="m in materials" :key="m">{{m}}</option></select></label>
     <label>多原子系の力<select id="method" v-model="p.method"><option value="nep">NEP89 · ML</option><option value="tersoff">Tersoff</option></select></label>
     <label>電子励起<select id="pulse" v-model="p.pulse"><option value="single">単一パルス</option><option value="double">二重パルス</option><option value="steady">持続励起</option></select></label>
     <label>初期相対変位 (Å)<input id="initial" type="number" step=".005" v-model.number="p.initial"></label>
    </div>
    <div class="row tabs">
     <button v-for="([name],i) in groups" :key="i" :aria-expanded="config===i" @click="config=config===i?-1:i">
      <span>{{name}}</span> {{config===i?'−':'＋'}}
     </button>
     <button :aria-expanded="config===4" @click="config=config===4?-1:4"><span>条件セット</span> {{config===4?'−':'＋'}}</button>
     <label v-if="compatible" class="reuse"><input type="checkbox" id="reuse" v-model="reuse"><span>同じ電子計算条件の DFT 結果を再利用</span></label>
    </div>
    <div v-if="config>=0" class="config">
     <div v-if="config===4" class="row">
       <button v-for="(t,i) in presets" :key="i" @click="p=preset(i)">{{t}}</button>
     </div>
     <div v-else class="inputs">
       <label v-if="config===2">交換相関汎関数<select v-model="p.xc"><option>PBE</option><option>LDA</option></select></label>
       <template v-for="([key,title,unit,min,max,,kind]) in groups[config][1]" :key="key">
        <label v-if="key!=='initial'&&(!kind||kind===p.pulse)&&!(p.pulse==='steady'&&['onset','duration'].includes(key))">
         <span>{{title}}</span> <small>{{unit}}</small><input type="number" v-model.number="p[key]" :id="key" :min="min" :max="max" :step="integers.has(key)?1:'any'" :aria-invalid="problem===key">
        </label>
       </template>
     </div>
    </div>
   </fieldset>
   <p v-if="problem" class="problem" role="alert"><template v-if="badField">{{badField[1]}} · {{badField[3]}} – {{badField[4]}} {{badField[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b>{{p.xc}} · {{p.cut}} Ry · {{p.mesh}}³ k</b>
     <span>MD {{8*p.cells**3}} atoms · {{fmt(p.cells*p.a)}} Å</span><span>{{p.steps}} × {{p.dt}} fs = {{fmt(p.dt*p.steps)}} fs</span>
    </div>
    <div class="row">
     <button v-if="busy" @click="worker.postMessage(paused?'resume':'pause');paused=false">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" :disabled="!!problem" @click="busy?stop():run()">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div v-if="busy" class="progress" role="status">
    <span v-if="paused">停止中</span>
    <span v-else-if="progress?.it">SCF · Q {{fmt(progress.q)}} Å · {{progress.smear}} eV · Iter. {{progress.it}} · Δρ {{fmt(progress.residual)}}</span>
    <span v-else-if="progress">MD · {{progress.prepare}} / {{p.prepare}}</span>
    <span v-else>MD · {{rows.at(-1)?.stats.step??0}} / {{p.steps}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.step??0"></progress>
    <small>{{elapsed.toFixed(1)}} s</small>
   </div>
   <p class="problem" role="alert" v-if="error">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの DFT 計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s <span v-if="used">· <span>再利用セル数</span> {{used}}</span></small>
    <button :disabled="frames.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="frames.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{row.stats.step}} / {{p.steps}} · {{fmt(row.stats.time)}} fs</span>
   </section>
   <Milestones id="dft-md" :rows="frames" :index="index" :p="p" @pick="pick"/>
   <Results :p="p" :bank="bank" :rows="rows" :row="row" @pick="nearest"/>
  </template>
  <p class="note" v-else>{{loading?'計算例の読込中':busy?'未計算の変位では 2 つの電子温度で SCF を解きます。':'初回の SCF 計算には時間がかかります。パルスや MD 条件を変えた場合、同じ変位の電子状態を再利用できます。'}}</p>
  <Guide/>
  </template>
  <ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.modes{margin:0 0 16px}
.modes button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
.reuse{display:flex;align-items:center;gap:6px;margin:0 0 0 auto}.reuse input{height:16px;width:16px;padding:0;appearance:auto}
.note{color:var(--muted);font-size:13px;margin-top:10px}
</style>
