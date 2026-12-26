<script setup>
import {computed,ref} from 'vue'
import PathPlot from '../PathPlot.vue'
import KmcHistory from './KmcHistory.vue'
const jump=ref(0)
import {file,jsonFile,plotFile} from '../simulation-files.mjs'
import {poscar} from './images.mjs'
import {transitionRate} from './kinetics.mjs'

const props=defineProps({data:Object,options:Object})
const timeline=ref(),profile=ref(),selected=ref(0)
const letter=i=>String.fromCharCode(65+i)
const edgeName=e=>letter(e.a)+' ↔ '+letter(e.b)
const code={accepted:'採用',limit:'経路未収束',scf:'SCF 未収束',relax:'緩和未収束',shape:'原子接近',identical:'同一構造',
  endpoint:'内部障壁なし',unstable:'力が不安定',multistep:'中間に極小あり',duplicate:'同一状態',added:'登録'}
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(5)):'—'
const rate=barrier=>barrier==null?null:transitionRate(props.options,barrier)
const edge=computed(()=>props.data.edges[selected.value])
const graph=computed(()=>{
 const e=edge.value
 if(!e?.free?.every(Number.isFinite))return []
 return [{color:'#12858e',dots:true,data:e.free.map((v,i)=>[i+1,v-e.free[0]])}]
})
const files=computed(()=>{
 const {states,edges,events,search}=props.data
 const items=[
  jsonFile('kinetics.json','KMC 条件・全結果 JSON',()=>({options:props.options,states,edges,events,search})),
  file('transitions.csv','遷移経路 CSV',()=>[['from','to','status','iteration','force_eV_A','peak_F_eV','forward_eV','reverse_eV','forward_rate_per_s','reverse_rate_per_s'],
   ...edges.map(e=>[letter(e.a),letter(e.b),e.status,e.iter,e.residual,e.peak,e.forward,e.reverse,rate(e.forward),rate(e.reverse)])]),
  file('profiles.csv','全経路の自由エネルギー CSV',()=>[['from','to','image','F_eV','status'],
   ...edges.flatMap(e=>(e.free||[]).map((v,i)=>[letter(e.a),letter(e.b),i+1,v,e.status]))]),
  file('search.csv','状態探索 CSV',()=>[['source','state','status','iteration','F_eV','force_eV_A'],
   ...search.map(s=>[s.source,s.state==null?'':letter(s.state),s.reason,s.iteration,s.energy,s.residual])]),
  ...states.map((s,i)=>file('state-'+letter(i)+'.vasp','状態 '+letter(i)+' POSCAR',()=>poscar(s,letter(i))))
 ]
 for(const e of edges)if(e.images)e.images.forEach((image,i)=>{
  const name=letter(e.a)+'-'+letter(e.b)+'/image-'+(i+1)
  items.push(file(name+'/POSCAR','',()=>poscar(image,name)))
 })
 if(events.length)items.push(file('events.csv','KMC 時系列 CSV',()=>[['step','from','to','barrier_eV','rate_per_s','total_rate_per_s','wait_s','time_s'],
  ...events.map((e,i)=>[i+1,letter(e.from),letter(e.to),e.barrier,e.rate,e.total,e.wait,e.time])]),
  plotFile('events.png','KMC 時系列 PNG',()=>timeline.value.svg,'KMC · '+timeline.value?.title))
 if(graph.value.length)items.push(plotFile('transition.png','選択経路 PNG',()=>profile.value.$el,edgeName(edge.value)+' · CI-NEB'))
 return items
})
defineExpose({files})
</script>
<template>
 <section class="kinetic">
  <h2>状態探索と遷移</h2>
  <p>{{data.states.length}} 状態 · {{data.edges.length}} 経路 · {{data.events.length}} 回遷移</p>
  <p v-if="data.edges.some(e=>e.status!=='accepted')||data.search.some(s=>!['added','duplicate'].includes(s.reason))" class="problem">探索または経路計算で除外した候補があります。遷移時刻は採用した経路だけで計算します。</p>
  <details :open="!data.events.length">
   <summary>候補の登録・除外理由</summary>
   <p v-for="(s,i) in data.search" :key="i">{{s.source}}　{{code[s.reason]}} {{s.state==null?'':letter(s.state)}} <span v-if="s.residual!=null"> · 最大力 {{fmt(s.residual)}} eV/Å</span></p>
  </details>
  <template v-if="data.events.length">
   <KmcHistory ref="timeline" :events="data.events" :index="jump" @pick="jump=$event"/>
   <label>遷移 {{jump+1}} / {{data.events.length}}　{{letter(data.events[jump].from)}} → {{letter(data.events[jump].to)}}
    <input type="range" min="0" :max="data.events.length-1" v-model.number="jump" aria-label="表示する遷移">
   </label>
   <p>1 = A、2 = B、…　選択時刻 {{fmt(data.events[jump].time)}} s · 待ち時間 {{fmt(data.events[jump].wait)}} s</p>
   <details><summary>遷移履歴（全 {{data.events.length}} 回）</summary>
   <div class="scroll"><table>
    <thead><tr><th>回</th><th>遷移</th><th>障壁 eV</th><th>速度 s⁻¹</th><th>待ち時間 s</th></tr></thead>
    <tbody><tr v-for="(e,i) in data.events" :key="i"><td>{{i+1}}</td><td>{{letter(e.from)}} → {{letter(e.to)}}</td>
     <td>{{fmt(e.barrier)}}</td><td>{{fmt(e.rate)}}</td><td>{{fmt(e.wait)}}</td></tr></tbody>
   </table></div>
   </details>
  </template>
  <details v-if="edge" :open="!data.events.length"><summary>経路ごとの障壁と遷移速度</summary>
   <div class="scroll"><table>
    <thead><tr><th>経路</th><th>判定</th><th>順方向 eV</th><th>逆方向 eV</th></tr></thead>
    <tbody><tr v-for="(e,i) in data.edges" :key="i">
     <td><button type="button" :aria-pressed="selected===i" @click="selected=i">{{edgeName(e)}}</button></td>
     <td>{{code[e.status]}}</td><td>{{fmt(e.forward)}}</td><td>{{fmt(e.reverse)}}</td>
    </tr></tbody>
   </table></div>
   <p v-if="edge.status==='accepted'">順方向 {{fmt(rate(edge.forward))}} s⁻¹　逆方向 {{fmt(rate(edge.reverse))}} s⁻¹</p>
   <PathPlot v-if="graph.length" ref="profile" :series="graph" xlabel="Image" :ylabel="edgeName(edge)+' · ΔF (eV/cell)'"/>
  </details>
 </section>
</template>
<style scoped>
input[type=range]{width:100%}summary{padding-block:10px}
.kinetic{margin:14px 0 20px;padding-bottom:14px;border-bottom:1px solid var(--line)}
.kinetic summary,.kinetic button{cursor:pointer;color:var(--accent);font-weight:600}
.kinetic button{padding:4px 7px;border-radius:6px}
.kinetic button[aria-pressed=true]{background:var(--vp-button-brand-bg);color:var(--vp-button-brand-text)}
.scroll{max-height:230px;overflow:auto}
table{width:100%;font-size:13px;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}
td,th{padding:4px 6px;border-bottom:1px solid var(--line)}
</style>
