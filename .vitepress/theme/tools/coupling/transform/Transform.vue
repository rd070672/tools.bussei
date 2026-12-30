<script setup>
import {ref,shallowRef,watch,computed,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase} from 'vitepress'
import {studies} from '../models.mjs'
import {defaults,inputs,groups,grids,issue,errors,integers,presets,boundaries,shapes,paths} from './settings.mjs'
import {stride} from './transform.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import {pack,unpack} from './archive.mjs'
import Results from './Results.vue'
import Guide from './Guide.vue'
import ToolFooter from '../../ToolFooter.vue'

const p=ref(defaults()),config=ref(-1),origin=ref(''),error=ref(''),loading=ref(false)
const busy=ref(false),paused=ref(false),elapsed=ref(0),rows=shallowRef([]),index=ref(0),playing=ref(false),instance=ref(0)
const problem=computed(()=>issue(p.value)),bad=computed(()=>inputs.find(f=>f[0]===problem.value))
const row=computed(()=>rows.value[index.value])
let worker,timer,clock,start,version=0
function pick(i){
 clearInterval(timer);playing.value=false;index.value=i
}
function play(){
 if(playing.value){pick(index.value);return}
 playing.value=true
 if(index.value===rows.value.length-1)index.value=0
 timer=setInterval(()=>{
   if(index.value===rows.value.length-1)pick(index.value)
   else index.value++
 },90)
}
function stop(){
 worker?.terminate();worker=null
 clearInterval(clock);busy.value=false;paused.value=false
}
function clear(){
 version++;instance.value++;stop();pick(0);rows.value=[];origin.value='';error.value='';loading.value=false
}
watch(p,clear,{deep:true,flush:'sync'})
onUnmounted(clear)
async function open(file){
 const key=++version
 loading.value=true;error.value=''
 try{
   if(file?.name.endsWith('.json')){
     if(file.size>40000)throw Error('input')
     const data=JSON.parse(await file.text())
     if(issue(data))throw Error('input')
     if(key===version)p.value=data
     return
   }
   const stream=file?file.stream():(await fetch(withBase('/tools/pf-fem.bin'))).body
   const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader()
   const chunks=[]
   let n=0
   for(;;){
     const {value,done}=await reader.read()
     if(done)break
     if((n+=value.length)>48000000||version!==key){await reader.cancel();throw Error('input')}
     chunks.push(value)
   }
   const data=unpack(await new Blob(chunks).arrayBuffer())
   if(key!==version)return
   p.value=data.p
   rows.value=data.rows;index.value=data.rows.length-1
   origin.value=file?'file':'sample'
 }catch{if(key===version)error.value=errors.input}
 finally{if(key===version)loading.value=false}
}
onMounted(()=>open())
async function download(){
 const stream=new Blob([pack(toRaw(p.value),rows.value)]).stream().pipeThrough(new CompressionStream('gzip'))
 save('PF-FEM.pfe',await new Response(stream).blob())
}
function run(){
 clear()
 busy.value=true;start=performance.now();elapsed.value=0
 const key=version
 clock=setInterval(()=>elapsed.value=(performance.now()-start)/1000,200)
 worker=new Worker(new URL('./transform.worker.mjs',import.meta.url),{type:'module'})
 worker.onerror=()=>{if(version===key){stop();error.value=errors.step}}
 worker.onmessage=({data})=>{
   if(key!==version)return
   if(data.row){
     const last=index.value>=rows.value.length-1
     rows.value=[...rows.value,data.row]
     if(last)index.value=rows.value.length-1
   }else{
     elapsed.value=(performance.now()-start)/1000;stop()
     if(data.error)error.value=errors[data.error]||errors.step
     else origin.value='done'
   }
 }
 worker.postMessage(toRaw(p.value))
}
function pause(){
 paused.value=!paused.value
 worker.postMessage(paused.value?'pause':'resume')
}
function visible(k){
 if(['seed','count'].includes(k))return p.value.shape==='multi'
 if(k==='turn')return p.value.bc!=='relaxed'&&['reverse','unload'].includes(p.value.path)
 return true
}
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <a class="tool-label" :href="withBase('/tools/multiscale#pf-fem')">← <span>マルチスケール計算</span></a>
  <h1>PF–FEM · <span>変態ひずみと組織発展</span></h1>
  <p class="tool-desc">{{studies['pf-fem'].description}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <section class="setup">
   <div class="bar">
    <h2>計算条件</h2>
    <div class="row">
     <button @click="open()" :disabled="busy||loading">Fe–C 計算例</button>
     <button @click="p=defaults()" :disabled="busy">初期設定</button>
     <button :disabled="!!problem" @click="save('PF-FEM.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
     <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.pfe" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
    </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>材料モデル<select id="material" :value="p.material" @change="e=>p={...p,material:e.target.value,...presets[e.target.value]}"><option v-for="(_,key) in presets" :key="key">{{key}}</option></select></label>
     <label>初期構造<select id="shape" v-model="p.shape"><option v-for="(v,k) in shapes" :key="k" :value="k">{{v}}</option></select></label>
     <label>巨視的な拘束条件<select id="bc" v-model="p.bc"><option v-for="(v,k) in boundaries" :key="k" :value="k">{{v}}</option></select></label>
     <label>格子・要素分割<select id="grid" v-model="p.n"><option v-for="v in grids" :key="v" :value="v">{{v}} × {{v}}</option></select></label>
     <label v-if="p.bc!=='relaxed'">ひずみ経路<select id="path" v-model="p.path"><option v-for="(v,k) in paths" :key="k" :value="k">{{v}}</option></select></label>
     <label v-if="p.bc!=='relaxed'"><span>指定ひずみ (%)</span><input id="load" v-model.number="p.load" type="number" step=".05" min="-2" max="2"></label>
     <label>初期温度 (K)<input id="temperature" type="number" v-model.number="p.temperature"></label>
     <label>終了時の温度変化 (K)<input id="delta" type="number" v-model.number="p.delta"></label>
    </div>
    <div class="row tabs">
     <button v-for="([v],k) in groups" :key="k" :aria-expanded="config===k" @click="config=config===k?-1:k"><span>{{v}}</span> {{config===k?'−':'＋'}}</button>
    </div>
    <div v-if="config>=0" class="config">
     <div class="inputs">
      <template v-for="[k,v,unit,min,max] in groups[config][1]" :key="k">
       <label v-if="visible(k)&&!['temperature','delta'].includes(k)"><span>{{v}}</span> <small>{{unit}}</small>
        <input type="number" v-model.number="p[k]" :id="k" :min="min" :max="max" :step="integers.includes(k)?1:'any'" :aria-invalid="problem===k">
       </label>
      </template>
     </div>
    </div>
   </fieldset>
   <p class="caption">材料名は仮想合金の設定例です。変態ひずみと時間尺度は実測値に合わせていません。</p>
   <p v-if="problem" class="problem" role="alert"><template v-if="bad">{{bad[1]}} · {{bad[3]}} – {{bad[4]}} {{bad[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b>{{p.length}} × {{p.length}} nm</b><span>Δx = {{fmt(p.length/p.n)}} nm</span><span>Q4 · {{p.n*p.n}}</span><span>{{p.steps}} steps · {{fmt(p.dt*p.steps)}} ns</span>
     <span v-if="stride(p)>1">保存間隔 {{stride(p)}}</span>
    </div>
    <div class="row"><button v-if="busy" @click="pause">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" @click="busy?stop():run()" :disabled="!!problem">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div class="progress" v-if="busy"><span>PF ⇄ FEM · {{rows.at(-1)?.stats.step??0}} / {{p.steps}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.step??0"></progress><span>{{elapsed.toFixed(1)}} s</span></div>
   <p v-if="error" class="problem" role="alert">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの連成計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s</small>
    <button :disabled="rows.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="rows.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{row.stats.step}} / {{p.steps}} · {{fmt(row.stats.time)}} ns · {{fmt(row.stats.temp)}} K</span>
   </section>
   <Results :key="instance" :p="p" :rows="rows" :row="row" :index="index" @pick="pick"><button @click="download">結果保存</button></Results>
  </template>
  <p v-else class="caption">{{loading?'計算例の読込中':busy?'PF ⇄ FEM':'条件変更後は実行ボタンで再計算してください。'}}</p>
  <Guide/><ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.caption{margin:10px 0}
.quick select{appearance:auto}
.quick label>span{font:inherit;color:inherit}
</style>
