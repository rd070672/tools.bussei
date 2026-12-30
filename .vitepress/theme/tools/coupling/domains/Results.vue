<script setup>
import {computed,ref} from 'vue'
import MapView from '../alloy/MapView.vue'
import Plot from '../front/Plot.vue'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
import {inspect} from './solve.mjs'
import {arrows} from './arrows.mjs'
import {csv} from './archive.mjs'
import {presets} from './settings.mjs'
import Sweep from './Sweep.vue'
const props=defineProps({p:Object,row:Object,rows:Array,index:Number,busy:Boolean})
const emit=defineEmits(['pick'])
const read=inspect(props.p)
const maps=computed(()=>read(props.row))
const s=computed(()=>props.row.stats)
const energyUnit='MJ/m³',signed=['','delta',1],mu=[energyUnit,'delta']
const phase={
 c:['局所組成','','c'],grad:['組成勾配','nm⁻¹'],co:['界面と磁壁の重なり','nm⁻²'],
 mu:['全化学ポテンシャル',...mu],chem:['化学項',...mu],inter:['勾配項',...mu],
 muMag:['磁気化学ポテンシャル',...mu],
 exMu:['∂fex / ∂c',...mu],anMu:['∂fan / ∂c',...mu],dMu:['δFd / δc',...mu],zMu:['∂fZ / ∂c',...mu]
}
const spin={
 parallel:['m∥',...signed],mx:['mₓ',...signed],my:['mᵧ',...signed],mz:['m_z','','delta'],
 wall:['磁化勾配','nm⁻¹'],torque:['|m × B|','mT'],ms:['Mₛ','kA/m'],stiff:['A','pJ/m'],ku:['K','kJ/m³'],
 bx:['μ₀Hd,x','mT','delta'],by:['μ₀Hd,y','mT','delta'],exchange:['交換エネルギー',energyUnit],anis:['異方性エネルギー',energyUnit],
 demag:['反磁界エネルギー',...mu],zeeman:['ゼーマンエネルギー',...mu],magnetic:['磁気エネルギー',...mu]
}
const titles={...phase,...spin},fields=[Object.keys(phase),Object.keys(spin)]
const selected=ref(['c','parallel']),wide=ref(-1),vectors=ref(true)
const overlay=computed(()=>vectors.value?arrows(props.row.m):null)
const probe=ref(Math.floor(props.p.n/2)*(props.p.n+1)),track=ref('manual')
const at=computed(()=>{
 if(track.value==='manual')return probe.value
 const a=maps.value[track.value]
 return a.reduce((i,v,j)=>v>a[i]?j:i,0)
})
function pin(k){probe.value=k;track.value='manual'}
const axis=computed(()=>props.rows.map(r=>r.stats.time))
const series=k=>props.rows.map(r=>r.stats[k])
const history=computed(()=>props.rows.map(r=>r.c[at.value]))
const local=computed(()=>props.rows.map(r=>{
 const i=3*at.value,a=props.p.angle*Math.PI/180
 return r.m[i]*Math.cos(a)+r.m[i+1]*Math.sin(a)
}))
const graphs={
 deviation:['組成の標準偏差',''],projection:['M∥ / Mₛ',''],overlap:['界面と磁壁の重なり',''],
 length:['組成の特性長','nm'],alignment:['磁場方向への配向度',''],muRms:['σ(μmag)',energyUnit],
 torque:['max |m × B|','mT'],total:['全自由エネルギー',energyUnit],
 chemical:['化学自由エネルギー',energyUnit],boundary:['勾配エネルギー',energyUnit],
 ...Object.fromEntries(['exchange','anis','demag','zeeman','magnetic'].map(k=>[k,spin[k]]))
}
const metrics=ref(['deviation','projection','overlap','total'])
const entries=computed(()=>[
 ['相分離と磁区',[
  ['c ('+presets[props.p.material].rich+')',fmt(s.value.min)+' – '+fmt(s.value.max)],
  [graphs.length[0],fmt(s.value.length)+' nm'],[graphs.alignment[0],fmt(s.value.alignment)],[graphs.overlap[0],fmt(s.value.overlap)],
  ['M∥ / Mₛ',fmt(s.value.projection)]]],
 ['選択点の磁気寄与',['exMu','anMu','dMu','zMu','muMag'].map(k=>[titles[k][0],fmt(maps.value[k][at.value])+' MJ/m³'])],
 ['保存性と緩和',[
  ['|Δ⟨c⟩|',fmt(Math.abs(s.value.mean-props.p.mean))],
  ['max ||m| − 1|',fmt(s.value.norm)],
  ['max |m × B|',fmt(s.value.torque)+' mT'],
  ['ΔF',fmt(s.value.total-props.rows[0].stats.total)+' MJ/m³'],
  ['PF / LLG',s.value.subs+' / '+s.value.it]]]
])
function download(field){
 const keys=Object.keys(s.value)
 const data=field?csv(maps.value,props.p):[keys.join(',')+',cell,c_local,m_parallel_local',...props.rows.map((r,i)=>[...keys.map(k=>r.stats[k]),at.value,history.value[i],local.value[i]].join(','))].join('\n')
 save('PF-LLG-'+(field?s.value.step:'history')+'.csv',data,'text/csv')
}
</script>
<template>
 <div class="row probe">
  <span>位置の追跡</span>
  <button v-for="(label,k) in {manual:'位置固定',grad:'最大組成勾配',wall:'最大磁化勾配',co:'最大重複点'}" :key="k" :aria-pressed="track===k" @click="pin(at);track=k">{{label}}</button>
  <button :aria-pressed="vectors" @click="vectors=!vectors">磁化ベクトル</button>
 </div>
 <div class="pairing">
  <MapView v-for="(key,i) in selected" :key="i" :class="{wide:wide===i}" :method="i?'LLG':'PF'" :overlay="i?overlay:null"
   :heading="i?'磁区と有効磁場':'相分離と拡散'"
   :values="maps[key]" :channel="titles[key][2]||'T'" :range="titles[key][3]" :scale="p.length"
   :caption="p.n+' × '+p.n+'     X →  Y ↓     '+(i?'LLG   '+fmt(s.spinTime)+' ps':'PF   '+fmt(s.time)+' s')"
   :title="titles[key][0]" :unit="titles[key][1]" :probe="at" :step="s.step" :prefix="'PF-LLG-'+key"
   @pick="pin" @expand="wide=wide===i?-1:i">
   <div class="selector"><select v-model="selected[i]" :aria-label="i?'LLG':'PF'">
    <option v-for="k in fields[i]" :key="k" :value="k">{{titles[k][0]}}</option>
   </select></div>
   <template #probe><p v-if="!i">c ({{presets[p.material].rich}}) = {{fmt(row.c[at])}} · μmag = {{fmt(maps.muMag[at])}} MJ/m³</p>
    <p v-else>m = ({{fmt(maps.mx[at])}}, {{fmt(maps.my[at])}}, {{fmt(maps.mz[at])}})</p></template>
  </MapView>
 </div>
 <div class="metrics">
   <section v-for="[title,items] in entries" :key="title"><h3>{{title}}</h3>
    <dl><div v-for="[key,value] in items" :key="key"><dt>{{key}}</dt><dd>{{value}}</dd></div></dl>
   </section>
 </div>
 <section class="analysis">
  <div class="bar"><h2>時効と磁気応答</h2>
   <div class="row"><button @click="download(false)">履歴 CSV</button><button @click="download(true)">分布 CSV</button><slot/></div>
  </div>
  <div class="pairing">
   <div v-for="(key,i) in metrics" :key="i">
    <select v-model="metrics[i]" :aria-label="'Plot '+(i+1)"><option v-for="(v,k) in graphs" :key="k" :value="k">{{v[0]}}</option></select>
    <Plot :title="graphs[key][0]" :x="axis" :y="series(key)" axis="PF (s)" :unit="graphs[key][1]" :color="i%2?'#0e938c':''" :selected="index" @pick="emit('pick',$event)"/>
   </div>
   <Plot title="選択座標の組成" :x="axis" :y="history" axis="PF (s)" :selected="index" @pick="emit('pick',$event)"/>
   <Plot title="選択座標の磁化" :x="axis" :y="local" axis="PF (s)" unit="m∥" color="#0e938c" :selected="index" @pick="emit('pick',$event)"/>
  </div>
 </section>
 <Sweep :row="row" :p="p" :busy="busy"/>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.probe{font-size:14px;margin:12px 0}
.probe button[aria-pressed=true]{color:white;background:var(--vp-c-brand-3)}
.wide{grid-column:1/-1;max-width:900px;width:100%;margin:auto}
.selector select{margin:0 0 10px;width:100%;appearance:auto}
.pairing>div{min-width:0}
.scroll{overflow:auto;max-height:360px}
dl>div{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
dd{font-variant-numeric:tabular-nums}
</style>
