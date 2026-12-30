<script setup>
import Reading from '../Reading.vue'
import AutoProperties from '../AutoProperties.vue'
import Milestones from '../Milestones.vue'
import {ref,computed,watch,shallowRef,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase} from 'vitepress'
import ToolFooter from '../../ToolFooter.vue'
import {setup,entries,defaults,clean,material,crystals,metals,shapes,flaws,signature,issue,errors,integers,titles,descriptions} from './settings.mjs'
import {outline} from '../../fem/specimens.mjs'
import {geometry} from './plate.mjs'
import {trajectoryKey,complete} from './response.mjs'
import {slab} from './opening.mjs'
const props=defineProps({kind:String})
const kind=props.kind,d=kind==='dft',name=kind.toUpperCase()+'–FEM',fields=entries(kind),groups=setup[kind]
const direct=shallowRef({}),instance=ref(0)
import {restore} from './archive.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import Results from './Results.vue'
import Guide from './Guide.vue'
const p=ref(defaults(kind)),busy=ref(false),paused=ref(false),loading=ref(false),config=ref(-1)
const rows=shallowRef([]),bank=shallowRef({}),index=ref(0),playing=ref(false),error=ref(''),origin=ref('')
const elapsed=ref(0),progress=shallowRef(null)
const cache=shallowRef(null),reuse=ref(true),used=ref(0)
const compatible=computed(()=>d?p.value.method==='dft'&&cache.value?.signature===signature(p.value):cache.value?.key===trajectoryKey(p.value))
const grid=computed(()=>{if(issue(p.value))return null;try{return geometry(p.value)}catch{return null}})
const problem=computed(()=>issue(p.value)||(!grid.value?'meshError':''))
const N=computed(()=>d||problem.value?0:slab(p.value).N)
function visible(key,cond){
 if(!d&&p.value.autoElastic&&['young','nu'].includes(key))return false
 const q=p.value
 if(!cond)return true
 if(cond==='cycle')return q.cycle
 if(cond==='holes')return !['plain','custom','dumbbell'].includes(q.shape)
 if(cond==='flaw')return q.defect!=='clean'
 if(cond==='dft')return q.method==='dft'
 return cond===q.shape
}
function shape(v){
 const q=p.value
 if(v==='custom'&&!q.contours)q.contours=outline({...q,cx:q.length*q.xcHole/100,cy:q.height*q.ycHole/100,radius:q.height*q.holeSize/200})
 q.shape=v
}
const badField=computed(()=>fields.find(a=>a[0]===problem.value))
const row=computed(()=>rows.value[index.value])
let timer,worker,token=0,started=0,follow=true
function end(){clearInterval(timer);playing.value=false}
function stop(){
 worker?.terminate()
 worker=null;end();busy.value=paused.value=false
 progress.value=null
}
function reset(){
 token++;instance.value++;stop();direct.value={}
 rows.value=[];bank.value={};index.value=0;elapsed.value=0;origin.value=error.value=''
 loading.value=false;follow=true
}
watch(p,reset,{deep:true,flush:'sync'})
function pick(i){end();index.value=i;follow=i===rows.value.length-1}
function play(){
 if(playing.value)return end()
 if(index.value===rows.value.length-1)index.value=0
 playing.value=true;follow=false
 timer=setInterval(()=>{if(index.value===rows.value.length-1)end();else index.value++},205)
}
function run(){
 if(problem.value)return
 reset()
 const now=token,prior=d&&reuse.value&&compatible.value?cache.value.bank:null
 if(prior)direct.value={...cache.value.direct}
 used.value=0
 started=performance.now();busy.value=true
 function fail(e){
   if(now!==token)return
   stop();error.value=errors[e]||errors.numeric
 }
 try{
   worker=new Worker(new URL('./mechanics.worker.mjs',import.meta.url),{type:'module'})
   worker.onerror=()=>fail('numeric')
   worker.onmessage=({data})=>{
     if(now!==token)return
     elapsed.value=(performance.now()-started)/1000
     if(data.error)return fail(data.error)
     if(data.progress)progress.value=data.progress
     if(data.row){
       progress.value=null
       const next={...bank.value}
       for(const sample of data.samples){
         next[sample.key??sample.k]=sample
         if(prior?.[sample.key])used.value++
       }
       if(data.samples.length)bank.value=next
       rows.value=rows.value.concat(data.row)
       if(follow)index.value=rows.value.length-1
     }
     if(data.paused)paused.value=true
     if(data.done){
       if(!d&&complete(p.value,bank.value))cache.value={key:trajectoryKey(p.value),bank:bank.value}
       if(p.value.method==='dft')cache.value={signature:signature(p.value),direct:direct.value,bank:{...(prior||{}),...bank.value}}
       stop();origin.value='done'
     }
   }
   worker.postMessage({p:toRaw(p.value),cache:!d&&reuse.value&&compatible.value?cache.value:prior})
 }catch{fail('numeric')}
}
async function open(file){
 reset()
 const now=token
 loading.value=true
 try{
   if(file?.name.endsWith('.json')){
     const q=clean(JSON.parse(await file.text()))
     if(q.kind!==kind)throw Error('input')
     if(now===token)p.value=q
     return
   }
   const blob=file||await (await fetch(withBase('/tools/'+kind+'-fem.bin'))).blob()
   const data=await restore(blob)
   if(now!==token)return
   if(data.p.kind!==kind)throw Error('input')
   p.value=data.p;direct.value=data.direct;bank.value=data.bank;rows.value=data.rows;index.value=data.rows.length-1
   if(!file&&!d&&complete(data.p,data.bank))cache.value={key:trajectoryKey(data.p),bank:data.bank}
   if(!file&&d)cache.value={direct:data.direct,signature:signature(data.p),bank:data.bank}
   origin.value=file?'file':'sample'
 }catch{if(now===token)error.value=file?errors.input:errors.numeric}
 finally{if(now===token)loading.value=false}
}
onMounted(()=>open())
onUnmounted(()=>{token++;stop()})
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
   <a class="tool-label" :href="withBase('/tools/multiscale#'+kind+'-fem')">← <span>マルチスケール計算</span></a>
   <h1><span>{{d?'第一原理FEM':'MD×FEM'}}</span> · {{titles[kind]}}</h1>
   <p class="tool-desc">{{descriptions[kind]}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading :id="kind+'-fem'"/>
  <section class="setup">
   <div class="bar">
     <h2>計算条件</h2>
     <div class="row">
      <button :disabled="busy||loading" @click="open()">{{d?'Si 計算例':'Cu 計算例'}}</button>
      <button :disabled="busy" @click="p=defaults(kind)">初期設定</button>
      <button :disabled="!!problem" @click="save(kind+'-fem.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
      <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.mfe" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
     </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>物質<select id="material" :value="p.material" @change="p={...p,...material(kind,$event.target.value)}"><option v-for="m in Object.keys(d?crystals:metals)" :key="m">{{m}}</option></select></label>
     <label>微視計算<select id="method" :value="p.method" @change="p={...p,method:$event.target.value,...(d?{}:{outer:$event.target.value==='nep'?4:1})}">
       <option v-if="d" value="dft">DFT · SCF</option><option v-else value="eam">EAM</option><option value="nep">NEP89 · ML</option>
     </select></label>
     <label v-if="d">試験片形状<select id="shape" :value="p.shape" @change="shape($event.target.value)">
       <option v-for="(v,k) in shapes" :key="k" :value="k">{{v}}</option></select></label>
     <label v-else>原子層の初期欠陥<select id="defect" v-model="p.defect"><option v-for="(v,k) in flaws" :key="k" :value="k">{{v}}</option></select></label>
     <label>{{d?'最終引張ひずみ (%)':'最大端部開口 (nm)'}}<input id="load" type="number" step="any" v-model.number="p.load"></label>
    </div>
    <label v-if="p.shape==='custom'">輪郭座標 (nm) ・1 行目が外周、以降は穴<textarea rows="3" v-model="p.contours"></textarea></label>
    <AutoProperties v-if="!d" kind="beam" :p="p" :s="row?.stats" :cached="compatible&&reuse" @change="p=$event"/>
    <div class="row tabs">
     <button v-for="([title],i) in groups" :key="i" :aria-expanded="config===i" @click="config=config===i?-1:i">
      <span>{{title}}</span> {{config===i?'−':'＋'}}
     </button>
     <label v-if="compatible" class="reuse"><input type="checkbox" id="reuse" v-model="reuse"><span v-if="d">同じ電子計算条件の DFT 結果を再利用</span><span v-else>開口履歴を再利用</span></label>
     <label v-if="!d" class="reuse"><input type="checkbox" id="cycle" v-model="p.cycle"><span>負荷後の除荷</span></label>
    </div>
    <div v-if="config>=0" class="config">
     <div class="inputs">
       <label v-if="d&&config===1&&p.method==='dft'">交換相関汎関数<select v-model="p.xc"><option>PBE</option><option>LDA</option></select></label>
       <template v-for="[key,title,unit,min,max,,cond] in groups[config][1]" :key="key">
        <label v-if="visible(key,cond)">
         <span>{{title}}</span> <small>{{unit}}</small><input type="number" v-model.number="p[key]" :id="key" :min="min" :max="max" :step="integers.has(key)?1:'any'" :aria-invalid="problem===key">
        </label>
       </template>
     </div>
    </div>
   </fieldset>
   <p v-if="problem" class="problem" role="alert"><template v-if="badField">{{badField[1]}} · {{badField[3]}} – {{badField[4]}} {{badField[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b v-if="p.method==='dft'">{{p.xc}} · {{p.cut}} Ry · {{p.mesh}}³ k</b>
     <b v-else>{{p.method==='nep'?'NEP89':'EAM'}} <span v-if="!d">· {{N}} atoms</span></b>
     <span>FEM · {{grid.cells.length}} △ {{d?'':'× 2'}} · {{p.length}} × {{p.height*(d?1:2)}} nm</span><span>{{p.steps}} steps</span>
    </div>
    <div class="row">
     <button v-if="busy" @click="worker.postMessage(paused?'resume':'pause');paused=false">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" :disabled="!!problem" @click="busy?stop():run()">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div v-if="busy" class="progress" role="status">
    <span v-if="paused">停止中</span>
    <span v-else-if="progress?.it">SCF · {{progress.key}} · Iter. {{progress.it}} · Δρ {{fmt(progress.res)}}</span>
    <span v-else-if="progress">MD · δ = {{fmt(progress.delta)}} Å</span>
    <span v-else>FEM · {{rows.at(-1)?.stats.step??0}} / {{p.steps}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.step??0"></progress>
    <small>{{elapsed.toFixed(1)}} s</small>
   </div>
   <p class="problem" role="alert" v-if="error">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの連成計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s <span v-if="used">· <span>再利用セル数</span> {{used}}</span></small>
    <button :disabled="rows.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="rows.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{row.stats.step}} / {{p.steps}} · {{fmt(row.stats.load)}} {{d?'%':'nm'}}</span>
   </section>
   <Milestones :id="kind+'-fem'" :rows="rows" :index="index" :p="p" @pick="pick"/>
   <Results :key="instance" :p="p" :bank="bank" :rows="rows" :row="row" :grid="grid" :direct="direct" :busy="busy" @pick="pick" @sample="a=>{direct={...direct,[a.key]:a}}"/>
  </template>
  <p v-else class="note">{{loading?'計算例の読込中':busy?'計算中です。新しい DFT 変形経路は数分かかる場合があります。':'条件変更後は実行ボタンで再計算してください。'}}</p>
  <Guide :d="d"/><ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
textarea{border:1px solid var(--line);display:block;width:100%;padding:8px;margin-top:8px}.reuse{display:flex;align-items:center;gap:6px;margin:0 0 0 auto}.reuse input{height:16px;width:16px;padding:0;appearance:auto}
.note{color:var(--muted);font-size:13px;margin-top:10px}
</style>
