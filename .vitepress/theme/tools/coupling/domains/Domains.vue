<script setup>
import Reading from '../Reading.vue'
import Milestones from '../Milestones.vue'
import {useFieldRun} from '../useFieldRun.mjs'
import {withBase,useData} from 'vitepress'
import {studies} from '../models.mjs'
import {defaults,inputs,groups,grids,issue,errors,integers,presets,controls,shapes,spins} from './settings.mjs'
import {stride} from './solve.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import {pack,unpack} from './archive.mjs'
import Results from './Results.vue'
import Guide from './Guide.vue'
import ToolFooter from '../../ToolFooter.vue'

const {p,config,origin,error,loading,busy,paused,elapsed,rows,index,playing,instance,problem,bad,row,pick,play,stop,open,download,run,pause}=useFieldRun({
 defaults,issue,inputs,errors,pack,unpack,example:'/tools/pf-llg.bin',filename:'PF-LLG.pll',
 createWorker:()=>new Worker(new URL('./domains.worker.mjs',import.meta.url),{type:'module'})
})
function visible(k){
 if(k==='count')return p.value.shape==='multi'
 if(k==='scale')return p.value.shape!=='noise'
 if(k==='seed')return ['noise','multi'].includes(p.value.shape)||p.value.spin==='ripple'
 return true
}
const {frontmatter}=useData()
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <a class="tool-label" :href="withBase('/tools/multiscale#pf-llg')">← <span>マルチスケール計算</span></a>
  <h1>{{frontmatter.title}}</h1>
  <p class="tool-desc">{{studies['pf-llg'].description}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading id="pf-llg"/>
  <section class="setup">
   <div class="bar">
    <h2>計算条件</h2>
    <div class="row">
     <button @click="open()" :disabled="busy||loading">Fe–Cr–Co 計算例</button>
     <button @click="p=defaults()" :disabled="busy">初期設定</button>
     <button :disabled="!!problem" @click="save('PF-LLG.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
     <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.pll" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
    </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>材料モデル<select id="material" :value="p.material" @change="e=>p={...p,material:e.target.value,...presets[e.target.value]}"><option v-for="(_,key) in presets" :key="key">{{key}}</option></select></label>
     <label>初期構造<select id="shape" v-model="p.shape"><option v-for="(v,k) in shapes" :key="k" :value="k">{{v}}</option></select></label>
     <label>初期磁区<select id="spin" v-model="p.spin"><option v-for="(v,k) in spins" :key="k" :value="k">{{v}}</option></select></label>
     <label>面内格子<select id="grid" v-model="p.n"><option v-for="v in grids" :key="v" :value="v">{{v}} × {{v}}</option></select></label>
     <label v-for="[k,v,unit,min,max] in controls" :key="k">
      <span><span>{{v}}</span> {{unit}} {{k==='mean'?' · '+presets[p.material].rich:''}}</span>
      <input type="number" :id="k" v-model.number="p[k]" :min="min" :max="max" step="any" :aria-invalid="problem===k">
     </label>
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
    </div>
   </fieldset>
   <p class="caption">各材料は仮想二元系の設定例です。拡散と磁化の時間は独立に積算します。</p>
   <p v-if="problem" class="problem" role="alert"><template v-if="bad">{{bad[1]}} · {{bad[3]}} – {{bad[4]}} {{bad[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b>{{p.length}} × {{p.length}} nm</b><span>Δx = {{fmt(p.length/p.n)}} nm</span><span>PF · {{fmt(p.dt*p.steps)}} s</span><span>LLG · {{fmt(p.spinDt*p.steps*p.inner)}} ps</span>
     <span v-if="stride(p)>1">保存間隔 {{stride(p)}}</span>
    </div>
    <div class="row"><button v-if="busy" @click="pause">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" @click="busy?stop():run()" :disabled="!!problem">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div class="progress" v-if="busy"><span>PF ⇄ LLG · {{rows.at(-1)?.stats.step??0}} / {{p.steps}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.step??0"></progress><span>{{elapsed.toFixed(1)}} s</span></div>
   <p v-if="error" class="problem" role="alert">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの連成計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s</small>
    <button :disabled="rows.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="rows.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{row.stats.step}} / {{p.steps}} · PF {{fmt(row.stats.time)}} s · LLG {{fmt(row.stats.spinTime)}} ps</span>
   </section>
   <Milestones id="pf-llg" :rows="rows" :index="index" :p="p" @pick="pick"/>
   <Results :busy="busy" :key="instance" :p="p" :rows="rows" :row="row" :index="index" @pick="pick"><button @click="download">結果保存</button></Results>
  </template>
  <p v-else class="caption">{{loading?'計算例の読込中':busy?'PF ⇄ LLG':'条件変更後は実行ボタンで再計算してください。'}}</p>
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
