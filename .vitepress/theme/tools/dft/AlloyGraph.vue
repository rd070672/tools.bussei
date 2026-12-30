<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref} from 'vue'
import Plot from './Plot.vue'
import {overlayDOS,overlayCSV,propertyGraph} from './alloy.mjs'
const props=defineProps({rows:Array,selected:Number,data:Array,metric:String,channel:String,range:Array,sigma:Number})
defineEmits(['select'])
const figure=ref()
const current=computed(()=>props.rows[props.selected])
const overlay=computed(()=>props.metric==='overlay')
const source=computed(()=>overlayDOS(props.rows,props.sigma,props.range,props.channel))
const legend=computed(()=>source.value.tracks.filter((t,i,a)=>!i||t.index!==a[i-1].index)
  .map(t=>({name:props.data[t.index].name,color:t.color,index:t.index})))
const graph=computed(()=>{
  if(!overlay.value)return propertyGraph(current.value.p,props.data,props.metric)
  const g=source.value
  const tracks=g.tracks.map(t=>({...t,emphasis:t.index===props.selected}))
  return {...g,tracks:tracks.sort((a,b)=>Number(a.emphasis)-Number(b.emphasis))}
})
const title=computed(()=>{
  const p=current.value.p
  const suffix=overlay.value||props.metric==='percent'?' · σ = '+props.sigma+' eV':''
  return p.material+' · '+p.xc+' · '+p.mesh+'³ · VCA'+suffix+(overlay.value?' · '+({both:'↑ / ↓',sum:'DOS',up:'↑',down:'↓'})[props.channel]:'')
})
const ready=computed(()=>graph.value.tracks.length>0)
function download(){
  const a=document.createElement('a')
  const rows=overlayCSV(source.value,props.sigma)
  a.href=URL.createObjectURL(new Blob(['\uFEFF',rows.map(r=>r.join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
  a.download=current.value.p.material+'-DOS-'+props.channel+'-sigma'+props.sigma+'.csv'
  downloadResult(a);setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
defineExpose({save:()=>figure.value?.save(),download,ready,imageCanvas:()=>figure.value?.imageCanvas(),table:()=>overlayCSV(source.value,props.sigma)})
</script>
<template>
  <div class="alloy-graph">
    <Plot v-if="ready" ref="figure" :r="current" :kind="overlay?'overlay':'alloy'" :graph="graph" :title="title"
      :legend="overlay?legend:null"/>
    <p v-else class="hint">有効なデータがありません。収束状態とフェルミ準位の DOS を確認してください。</p>
    <template v-if="overlay">
      <p class="hint">各組成の化学ポテンシャルを 0 eV にそろえています。凡例を押すとその組成を強調します。CSV では両スピンの DOS を正の値で保存します。</p>
      <div class="keys">
        <button v-for="t in legend" :key="t.index" :aria-pressed="t.index===selected" @click="$emit('select',t.index)">
          <i :style="{background:t.color}"/>{{t.name}}
        </button>
      </div>
    </template>
    <p v-if="metric==='percent'" class="hint">P(μ) = 100 × (D↑ − D↓) / (D↑ + D↓)。全 DOS がほぼゼロの組成では偏極率を表示しません。</p>
    <p v-if="metric==='energy'||metric==='delta'" class="hint">ΔE は開始組成の全エネルギーとの差です。組成により電子数とイオンの基準エネルギーが変わるため、この差から相の安定性は判定できません。</p>
    <p v-if="metric==='delta'&&!rows[0].converged" class="hint">開始組成が未収束のため差を求められません。</p>
    <p v-if="rows.some(r=>!r.converged)" class="hint">未収束の組成はグラフから除外しています。</p>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.keys{display:flex;gap:6px;flex-wrap:wrap;max-height:168px;overflow:auto;padding:4px 0}
.keys button{display:flex;gap:7px;align-items:center;border:1px solid var(--line);border-radius:8px;padding:5px 8px;font-size:13px}
.keys button[aria-pressed=true]{border-color:var(--accent);font-weight:650}
i{height:4px;border-radius:2px;width:14px}
</style>
