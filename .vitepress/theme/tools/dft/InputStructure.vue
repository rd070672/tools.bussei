<script setup>
import {computed,reactive,ref,watch} from 'vue'
import Structure from './Structure.vue'
import {cellSummary,inputSystem} from './cell-summary.mjs'
const props=defineProps({p:Object,source:Object,name:String,reference:Boolean,only:Boolean})
const view=reactive({primitive:false,links:true,labels:false,az:-.62,el:.44})
const systems={cubic:'立方晶系',tetragonal:'正方晶系',orthorhombic:'斜方晶系',hexagonal:'六方晶系',trigonal:'三方晶系',monoclinic:'単斜晶系',triclinic:'三斜晶系'}
const reduced=computed(()=>props.source&&props.source.structure.sites.length!==props.p.structure.sites.length)
const original=ref(!!reduced.value)
watch(()=>props.p.a,()=>{original.value=false})
const shown=computed(()=>original.value&&reduced.value?props.source:props.p)
const info=computed(()=>cellSummary(shown.value,view.primitive))
const system=computed(()=>systems[inputSystem(props.p)])
const valid=computed(()=>Number.isFinite(props.p.a)&&props.p.a>0)
</script>
<template>
 <section class="input-structure">
  <div class="bar">
   <h2>{{reference?'参照構造':'入力構造'}}</h2>
   <span class="name">{{name||p.material}}</span>
  </div>
  <template v-if="valid">
   <div class="meta">
    <span>{{p.structure?'結晶系（推定）':'結晶系'}}　<b>{{system||'判定保留'}}</b></span>
    <span>原子数　<b>{{info.count}}</b></span>
    <span>V = {{info.volume.toFixed(3)}} Å³</span>
   </div>
   <div class="metrics">
    <span v-for="(x,i) in info.lengths" :key="i">{{'abc'[i]}} = {{x.toFixed(4)}} Å</span>
    <span v-for="(x,i) in info.angles" :key="i+3">{{'αβγ'[i]}} = {{x.toFixed(2)}}°</span>
   </div>
   <div class="toggle" v-if="reduced">
    <button class="action" :aria-pressed="original" @click="original=true">読込セル ({{source.structure.sites.length}})</button>
    <button class="action" :aria-pressed="!original" @click="original=false">計算セル ({{p.structure.sites.length}})</button>
   </div>
   <Structure compact :p="shown" :view="view"/>
   <p class="hint" v-if="only">表示専用です。計算には読み込みエラーの解消が必要です。</p>
   <p class="hint" v-else-if="reduced">読込時のセルと原始胞を切り替えて確認できます。計算には原始胞を使います。</p>
   <p class="hint" v-else-if="info.alternate">{{view.primitive?'原始胞を表示中です。':'慣用胞を表示中です。'}} <span>計算セルの原子数</span>　{{info.atoms}}</p>
   <p class="hint" v-else>ドラッグで回転できます。</p>
   <details v-if="p.structure" class="hint">
    <summary>結晶系の判定について</summary>
    格子と元素別の原子配置を保つ対称操作から推定します。座標の丸めや微小な変形で判定が変わります。計算に使う対称性には影響しません。
   </details>
  </template>
  <p class="hint" v-else>正の格子定数を入力してください。</p>
 </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.input-structure{padding-bottom:15px;margin-bottom:18px;border-bottom:1px solid var(--line);min-width:0}
.bar{margin-bottom:9px}.name{color:var(--accent);font-size:14px;font-weight:600;overflow-wrap:anywhere;max-width:100%}
.meta,.toggle{display:flex;gap:5px 15px;flex-wrap:wrap;align-items:center;margin:9px 0;font-size:14px}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:9px 10px;gap:4px;background:var(--vp-c-bg);border-radius:9px;font-size:14px;margin-bottom:6px;font-variant-numeric:tabular-nums}
.metrics span{overflow-wrap:anywhere}
.hint{margin:7px 0 0;font-size:13px}
summary{color:var(--accent);cursor:pointer}
.action[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
@media(max-width:1050px){.metrics{font-size:13px}}
@media(max-width:450px),(min-width:768px) and (max-width:900px){.metrics{grid-template-columns:1.1fr 1fr;grid-template-rows:repeat(3,auto);grid-auto-flow:column}}
</style>
