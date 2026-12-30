<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref,toRefs} from 'vue'
import Plot from './Plot.vue'
import {orbitalNames,pdos,pdosRows,fatBands} from './spectra.mjs'
import {projectionRows,weight} from './projection.mjs'

const props=defineProps({r:Object,kind:String,range:Array,sigma:Number})
const figure=ref()
const {site,spin,total,orbital}=toRefs(props.r.analysis.view[props.kind])
const fat=computed(()=>props.kind==='fat')
const selected=computed(()=>props.r.sites[site.value])
const key=orbital
const options=computed(()=>['split','spd','s','p','d','t2g','eg','1','2','3','4','5','6','7','8'])
const projected=computed(()=>pdos(props.r,selected.value.ids,key.value,props.sigma,props.range,spin.value,total.value))
const graph=computed(()=>fat.value?
  fatBands(props.r,selected.value.ids,key.value,props.range,spin.value):projected.value)
const title=computed(()=>[fat.value?'Fat band':'PDOS',selected.value.label,orbitalNames[key.value],props.r.p.xc].join(' · '))
const counts=computed(()=>{
  const n=[0,0]
  for(const x of props.r.levels)n[x.s]+=x.w*x.occ*weight(x.weights,selected.value.ids,key.value==='split'?'spd':key.value)
  return n
})
const legend=computed(()=>{
  if(!fat.value)return graph.value.tracks
  const split=key.value==='split'
  const items=projected.value.tracks.filter(t=>t.s===projected.value.tracks[0].s).map(t=>({...t,name:t.name.replace(/ [↑↓]$/,'')}))
  if(props.r.p.spin)for(const s of [0,1])if(spin.value<0||spin.value===s)
    items.push({name:s?'┄ ↓':'─ ↑',color:split?'#76849b':s?'#ed803e':'#3081e5'})
  return items
})
function save(){figure.value.save()}
function download(raw){
  const r=props.r
  const rows=raw?projectionRows(r,fat.value):pdosRows(projected.value)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
  link.download=[r.p.material,r.p.xc,r.p.a,raw&&fat.value?'fat-band':'pdos',raw?'all-weights':selected.value.label+'-'+key.value+'-sigma'+props.sigma].join('-')+'.csv'
  downloadResult(link);setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
defineExpose({save,download,imageCanvas:()=>figure.value.imageCanvas(),table:()=>pdosRows(projected.value)})
</script>
<template>
  <div class="projection">
    <div class="filters">
      <label>元素・サイト<select v-model="site"><option v-for="(s,i) in r.sites" :key="i" :value="i">{{s.label}}</option></select></label>
      <label>軌道<select :value="key" @change="orbital=$event.target.value"><option v-for="v in options" :key="v" :value="v">{{orbitalNames[v]}}</option></select></label>
      <label v-if="r.p.spin">スピン<select v-model="spin"><option :value="-1">↑ + ↓</option><option :value="0">↑</option><option :value="1">↓</option></select></label>
    </div>
    <div class="controls">
      <button class="action" :aria-pressed="total" @click="total=!total">全DOSを重ねる</button>
      <span v-for="t in legend" :key="t.name"><i :style="{background:t.color}"/>{{t.name}}</span>
    </div>
    <Plot ref="figure" :kind="kind" :r="r" :graph="graph" :side="fat?projected:null" :title="title" :legend="legend"/>
    <div class="numbers">
      <span>R = {{r.radius.toFixed(3)}} Å</span>
      <span>投影占有数</span>
      <span v-if="!r.p.spin">{{counts[0].toFixed(3)}} e</span>
      <template v-else><span>↑ {{counts[0].toFixed(3)}} e</span><span>↓ {{counts[1].toFixed(3)}} e</span></template>
    </div>
    <p v-if="fat&&key==='split'" class="hint">円の面積は s・p・d の合計、色の内訳は各成分の比率です。</p>
    <p v-else-if="fat" class="hint">円の面積は選択した軌道の重みに比例します。点に触れるとバンド番号と寄与率を確認できます。</p>
    <p v-if="r.p.spin&&spin===-1" class="hint">↓ は負側に表示します。CSV には正の値を保存します。</p>
    <p class="hint">原子球内の s・p・d 成分を投影しています。占有数は表示範囲によらず全標本点で積算します。球の外の電子や高次成分は含みません。</p>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 12px}
select{margin-top:5px}
.controls,.numbers{display:flex;flex-wrap:wrap;align-items:center;gap:8px 15px;margin:12px 0;font-size:14px}
.numbers{font-variant-numeric:tabular-nums;background:var(--vp-c-bg-soft);border-radius:8px;padding:10px}
i{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:5px;vertical-align:middle}
.action[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
.hint{margin-top:8px}
</style>
