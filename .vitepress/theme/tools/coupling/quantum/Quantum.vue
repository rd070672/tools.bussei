<script setup>
import Reading from '../Reading.vue'
import Milestones from '../Milestones.vue'
import {useFieldRun} from '../useFieldRun.mjs'
import {withBase} from 'vitepress'
import {studies} from '../models.mjs'
import {defaults,inputs,groups,grids,issue,errors,integers,presets,signature,paths,sources,spins} from './settings.mjs'
import {conversion} from './solve.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import {pack,unpack} from './archive.mjs'
import Results from './Results.vue'
import Guide from './Guide.vue'
import ToolFooter from '../../ToolFooter.vue'

import {computed,ref,shallowRef} from 'vue'
import Exchange from './Exchange.vue'
import {shellCSV} from './exchange.mjs'
async function readTable(e){
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 if(file.size>100000){error.value=errors.jij;return}
 const target=p.value
 target.csv=await file.text()
}
const cache=shallowRef(null),reuse=ref(true),progress=ref({})
const bank=computed(()=>cache.value?.key===signature(p.value)?cache.value:null)
const calc=computed(()=>problem.value?null:conversion(p.value,bank.value))
function receive(data){
 if(data.bank)cache.value=data.bank
 else if(data.progress){
   progress.value=data.progress
   if(data.progress.train)Object.assign(cache.value,data.progress)
 }else return false
 return true
}
const {p,config,origin,error,loading,busy,paused,elapsed,rows,index,playing,instance,problem,bad,row,pick,play,stop,open,download,run,pause}=useFieldRun({
 defaults,issue,inputs,errors,pack:(cfg,list)=>pack(cfg,list,bank.value),unpack,limit:135000000,
 receive,restore:d=>cache.value=d.bank,payload:p=>{progress.value={};return {p,bank:reuse.value?bank.value:null}},
 example:'/tools/dft-llg.bin',filename:'DFT-LLG.qll',
 createWorker:()=>new Worker(new URL('./quantum.worker.mjs',import.meta.url),{type:'module'})
})
function visible(k){
 if(k==='seed')return p.value.spin==='ripple'
 if(k==='hold')return p.value.path==='loop'
 if(k==='stiff')return p.value.source==='input'
 if(['eta','shells'].includes(k))return p.value.source!=='input'
 return true
}
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <a class="tool-label" :href="withBase('/tools/multiscale#dft-llg')">← <span>マルチスケール計算</span></a>
  <h1><span>第一原理LLG</span> · <span>{{studies['dft-llg'].title}}</span></h1>
  <p class="tool-desc">{{studies['dft-llg'].description}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading id="dft-llg"/>
  <section class="setup">
   <div class="bar">
    <h2>計算条件</h2>
    <div class="row">
     <button @click="open()" :disabled="busy||loading">BCC Fe · 磁化緩和</button>
     <button id="fe-loop" @click="open(null,'/tools/dft-llg-loop.bin')" :disabled="busy||loading">BCC Fe · 往復掃引</button>
     <button @click="p=defaults()" :disabled="busy">初期設定</button>
     <button :disabled="!!problem" @click="save('DFT-LLG.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
     <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.qll" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
    </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>材料モデル<select id="material" :value="p.material" @change="e=>p={...p,material:e.target.value,...presets[e.target.value]}"><option v-for="(_,key) in presets" :key="key" :value="key">{{key==='Fe'?'BCC':'FCC'}} {{key}}</option></select></label>
     <label>磁場履歴<select id="path" v-model="p.path"><option v-for="(v,k) in paths" :key="k" :value="k">{{v}}</option></select></label>
     <label>初期磁区<select id="spin" v-model="p.spin"><option v-for="(v,k) in spins" :key="k" :value="k">{{v}}</option></select></label>
     <label>面内格子<select id="grid" v-model="p.n"><option v-for="v in grids" :key="v" :value="v">{{v}} × {{v}}</option></select></label>
     <label>交換相関汎関数<select v-model="p.xc"><option>PBE</option><option>LDA</option></select></label>
     <label>交換係数の取得方法<select v-model="p.source" id="source"><option v-for="(v,k) in sources" :key="k" :value="k">{{v}}</option></select></label>
    </div>
    <div class="import" v-if="p.source==='csv'">
     <p>距離 (Å), 配位数, J (meV) の順で、近接殻ごとに入力します。任意で ⟨X²⟩, ⟨Y²⟩, ⟨Z²⟩ (Å²) を追加できます。</p>
     <textarea v-model="p.csv" id="shellTable" rows="3" aria-label="Jij CSV" placeholder="r_A,z,J_meV&#10;2.48203,8,20"></textarea>
     <div class="row"><label class="btn">交換表を開く<input type="file" accept=".csv,.txt" @change="readTable"></label>
      <button v-if="bank" @click="p.csv=shellCSV(bank.rows);p.double=false">DFT の値を転記</button>
      <label><input type="checkbox" v-model="p.double"> 二重計数の入力を換算 (H = −Σᵢ≠ⱼ Jᵢⱼ eᵢ·eⱼ)</label>
     </div>
    </div>
    <div class="row tabs">
     <button v-for="([v],k) in groups" :key="k" :aria-expanded="config===k" @click="config=config===k?-1:k"><span>{{v}}</span> {{config===k?'−':'＋'}}</button>
    </div>
    <div v-if="config>=0" class="config">
     <div class="inputs">
      <template v-for="[k,v,unit,min,max] in groups[config][1]" :key="k">
       <label v-if="visible(k)"><span>{{v}}</span> <small>{{unit}}</small>
        <input type="number" v-model.number="p[k]" :id="k" :min="min" :max="max" :step="integers.includes(k)?1:'any'" :aria-invalid="problem===k">
       </label>
      </template>
     </div>
     <p v-if="config===1&&p.source!=='input'" class="caption">近接殻の上限が 0 のとき全殻を使用します。</p>
    </div>
    <div class="row opts">
     <label v-if="p.source!=='input'"><input type="checkbox" v-model="p.isotropic">交換剛性の等方平均</label>
     <label v-if="bank"><input type="checkbox" v-model="reuse">同じ条件の電子状態を再利用</label>
    </div>
   </fieldset>
   <p class="caption">電子状態を新たに解く場合は数分かかることがあります。既定の粗い k 点では交換・異方性の値は未収束です。</p>
   <p v-if="p.material==='Co'" class="caption">FCC Co の試算では 3³ 点で磁化が残り、4³ 点では消失しました。磁気状態の収束には特に注意してください。</p>
   <Exchange v-if="calc" :result="calc" :p="p"/>
   <p v-if="problem" class="problem" role="alert"><template v-if="bad">{{bad[1]}} · {{bad[3]}} – {{bad[4]}} {{bad[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b>{{p.length}} × {{p.length}} nm</b><span>Δx = {{fmt(p.length/p.n)}} nm</span><span>{{p.mesh}}³ k · {{p.cut}} Ry</span><span>LLG · {{fmt(p.spinDt*(p.steps*p.inner+(p.path==='loop'?p.hold:0)))}} ps</span>
    </div>
    <div class="row"><button v-if="busy&&row" @click="pause">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" @click="busy?stop():run()" :disabled="!busy&&(!!problem||!!calc?.warning)">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div class="progress" v-if="busy"><span v-if="row">SOC ⇄ LLG · {{rows.at(-1).stats.step}} / {{p.steps}}</span>
    <span v-else>{{progress.stage?.toUpperCase()||'DFT'}} {{progress.it}} {{progress.res?fmt(progress.res):''}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.step"></progress><span>{{elapsed.toFixed(1)}} s</span></div>
   <p v-if="error" class="problem" role="alert">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの連成計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s</small>
    <button :disabled="rows.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="rows.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{row.stats.step}} / {{p.steps}} · LLG {{fmt(row.stats.spinTime)}} ps</span>
   </section>
   <Milestones id="dft-llg" :calc="calc" :rows="rows" :index="index" :p="p" @pick="pick"/>
   <Results :bank="bank" :busy="busy" :key="instance" :p="p" :rows="rows" :row="row" :index="index" @pick="pick"><button @click="download">結果保存</button></Results>
  </template>
  <p v-else class="caption">{{loading?'計算例の読込中':busy?'DFT → Jᵢⱼ → A · SOC ⇄ LLG':'条件変更後は実行ボタンで再計算してください。'}}</p>
  <Guide/><ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.opts,.import{font-size:14px;margin:14px 0}
.import textarea{width:100%;border:1px solid var(--vp-c-divider);padding:8px;border-radius:7px;font:14px/1.5 monospace}
.setup .opts label,.setup .import label:not(.btn){display:inline-flex;align-items:center;gap:6px;margin:0 12px 0 0;font-weight:500}
.setup .opts input[type=checkbox],.setup .import input[type=checkbox]{appearance:auto;width:17px;height:17px;min-height:0;padding:0;flex-shrink:0;margin:0}
@media(min-width:1020px){.quick{grid-template-columns:repeat(3,minmax(0,1fr))}}
.caption{margin:10px 0}
.quick select{appearance:auto}
.quick label>span{font:inherit;color:inherit}
</style>
