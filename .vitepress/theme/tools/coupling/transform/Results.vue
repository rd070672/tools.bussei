<script setup>
import {computed,ref} from 'vue'
import MapView from '../alloy/MapView.vue'
import Plot from '../front/Plot.vue'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
import {inspect,localHistory} from './transform.mjs'
import {csv} from './archive.mjs'
import Loop from './Loop.vue'
const props=defineProps({p:Object,row:Object,rows:Array,index:Number})
const emit=defineEmits(['pick'])
const read=inspect(props.p)
const maps=computed(()=>read(props.row))
const s=computed(()=>props.row.stats)
const titles={
 variant:['バリアント分布','', 'delta',1],fraction:['生成相の割合','','c'],a:['ηA','','c'],b:['ηB','','c'],
 drive:['全駆動力 A','MJ/m³','delta'],driveB:['全駆動力 B','MJ/m³','delta'],
 chemical:['化学項 A','MJ/m³','delta'],boundary:['勾配項 A','MJ/m³','delta'],
 stress:['応力項 A','MJ/m³','delta'],modulus:['剛性差の項 A','MJ/m³','delta'],
 chem:['化学自由エネルギー','MJ/m³','delta'],gradient:['勾配エネルギー','MJ/m³'],
 vm:['ミーゼス応力','MPa'],sx:['σxx','MPa','delta'],sy:['σyy','MPa','delta'],tau:['τxy','MPa','delta'],
 xx:['εxx','%','delta'],yy:['εyy','%','delta'],xy:['γxy','%','delta'],eigen:['ε*xx','%','delta'],
 energy:['弾性エネルギー密度','MJ/m³'],
 bias:['選択の偏り A − B','MJ/m³','delta'],workA:['σ : ε*A','MJ/m³','delta'],workB:['σ : ε*B','MJ/m³','delta']
}
const fields=[Object.keys(titles).slice(0,12),Object.keys(titles).slice(12)]
const selected=ref(['variant','vm']),wide=ref(-1)
const probe=ref(s.value.hot),track=ref('manual')
const at=computed(()=>track.value==='manual'?probe.value:s.value[track.value])
function pin(k){probe.value=k;track.value='manual'}
const axis=computed(()=>props.rows.map(r=>r.stats.time))
const series=k=>props.rows.map(r=>r.stats[k])
const imposed=props.p.bc==='shear'?'tau':props.p.bc==='y'?'sy':'sx'
const global=ref(props.p.bc==='relaxed'?'xx':props.p.path==='hold'?'peak':imposed)
const point=localHistory(props.p)
const local=computed(()=>props.rows.map(r=>point(r,at.value)))
const stationary=props.p.path==='hold'&&props.p.bc!=='relaxed'
const history=computed(()=>props.rows.map(r=>{
 const k=at.value,x=r.a[k],y=r.b[k]
 return (x*x*(3-2*x)-y*y*(3-2*y))
}))
const energy=ref('total')
const names={total:'全自由エネルギー',chemical:'化学自由エネルギー',gradient:'勾配エネルギー',elastic:'弾性エネルギー密度',work:'負荷による仕事',thermal:'温度変化による寄与',loss:'相変態による散逸'}
const entries=computed(()=>[
 ['相分率と荷重分担',[
  ['A / B',fmt(100*s.value.phaseA)+' / '+fmt(100*s.value.phaseB)+' %'],
  ['母相',fmt(100*(1-s.value.phase))+' %'],
  ['⟨σxx⟩ A',s.value.phaseA>1e-6?fmt(s.value.avgA)+' MPa':'—'],
  ['⟨σxx⟩ B',s.value.phaseB>1e-6?fmt(s.value.avgB)+' MPa':'—'],
  ['max σvm',fmt(s.value.peak)+' MPa']]],
 ['選択点の駆動力 A',['chemical','boundary','stress','modulus','drive'].map(k=>[titles[k][0],fmt(maps.value[k][at.value])+' MJ/m³'])],
 ['力学平衡とエネルギー収支',[
  ['節点残差',fmt(s.value.residual)+' MPa'],
  ['FEM 反復回数',s.value.iterations],
  ['PF 分割数',s.value.sub],
  ['時間刻みの縮小回数',s.value.backs],
  ['ΔF − W − Q + D',fmt(s.value.balance)+' MJ/m³']]]
])
function download(field){
 const keys=Object.keys(s.value)
 const data=field?csv(maps.value,props.p):[keys.join(',')+',probe_cell,probe_vm_MPa,probe_bias_MJ_m3',...props.rows.map((r,i)=>[...keys.map(k=>r.stats[k]),at.value,local.value[i].vm,local.value[i].bias].join(','))].join('\n')
 save('PF-FEM-'+(field?s.value.step:'history')+'.csv',data,'text/csv')
}
</script>
<template>
 <div class="row probe">
  <span>位置の追跡</span>
  <button v-for="(label,k) in {manual:'位置固定',hot:'最大応力点',fast:'最大駆動力点'}" :key="k" :aria-pressed="track===k" @click="pin(at);track=k">{{label}}</button>
  <span class="caption">両図の白丸は同じ要素です。図をクリックすると位置が固定されます。</span>
 </div>
 <div class="pairing">
  <MapView v-for="(key,i) in selected" :key="i" :class="{wide:wide===i}" :method="i?'FEM':'PF'"
   :heading="i?'応力と局所変形':'相変態と組織'"
   :values="maps[key]" :channel="titles[key][2]||'T'" :range="titles[key][3]" :scale="p.length"
   :caption="(i?'Q4   ':'PF   ')+p.n+' × '+p.n+'     X →  Y ↓     '+fmt(s.time)+' ns'"
   :title="titles[key][0]" :unit="titles[key][1]" :probe="at" :step="s.step" :prefix="'PF-FEM-'+key"
   @pick="pin" @expand="wide=wide===i?-1:i">
   <div class="selector"><select v-model="selected[i]" :aria-label="i?'FEM':'PF'">
    <option v-for="k in fields[i]" :key="k" :value="k">{{titles[k][0]}}</option>
   </select></div>
   <template #probe><p v-if="!i&&key==='variant'">橙は A、青は B、暗色は差の小さい領域です。</p>
    <p v-else-if="!i">ηA = {{fmt(maps.a[at])}} · ηB = {{fmt(maps.b[at])}}</p><p v-else>σxx = {{fmt(maps.sx[at])}} MPa · εxx = {{fmt(maps.xx[at])}} %</p></template>
  </MapView>
 </div>
 <div class="metrics">
   <section v-for="[title,items] in entries" :key="title"><h3>{{title}}</h3>
    <dl><div v-for="[key,value] in items" :key="key"><dt>{{key}}</dt><dd>{{value}}</dd></div></dl>
   </section>
 </div>
 <section class="analysis">
  <div class="bar"><h2>組織変化と力学応答</h2>
   <div class="row"><button @click="download(false)">履歴 CSV</button><button @click="download(true)">分布 CSV</button><slot/></div>
  </div>
  <div class="pairing">
   <Plot :title="'相分率 A / B'" :x="axis" :other="series('phaseA')" :y="series('phaseB')" axis="t (ns)" color="#188fcd" :selected="index" @pick="emit('pick',$event)"/>
   <Plot v-if="stationary" :title="'max σvm / ⟨'+titles[imposed][0]+'⟩'" :x="axis" :other="series('peak')" :y="series(imposed)" axis="t (ns)" unit="MPa" :selected="index" @pick="emit('pick',$event)"/>
   <Loop v-else :rows="rows" :index="index" :bc="p.bc" @pick="emit('pick',$event)"/>
   <Plot v-if="stationary" title="選択点のミーゼス応力" :x="axis" :y="local.map(v=>v.vm)" axis="t (ns)" unit="MPa" :selected="index" @pick="emit('pick',$event)"/>
   <div v-else><select v-model="global" aria-label="FEM(t)"><option v-for="k in ['sx','sy','tau','xx','yy','xy','peak']" :key="k" :value="k">{{k==='peak'?'max σvm':'⟨'+titles[k][0]+'⟩'}}</option></select>
    <Plot :title="global==='peak'?'max σvm':'⟨'+titles[global][0]+'⟩'" :x="axis" :y="series(global)" axis="t (ns)" :unit="titles[global]?.[1]||'MPa'" :selected="index" @pick="emit('pick',$event)"/></div>
   <div><select v-model="energy" aria-label="F(t)"><option v-for="(v,k) in names" :key="k" :value="k">{{v}}</option></select>
    <Plot :title="names[energy]" :x="axis" :y="series(energy)" axis="t (ns)" unit="MJ/m³" color="#0c9488" :selected="index" @pick="emit('pick',$event)"/></div>
   <Plot title="選択座標の履歴" :x="axis" :y="history" axis="t (ns)" unit="hA − hB" :selected="index" @pick="emit('pick',$event)"/>
   <Plot v-if="!p.delta" title="選択点の変態仕事差 A − B" :x="axis" :y="local.map(v=>v.bias)" axis="t (ns)" unit="MJ/m³" :selected="index" @pick="emit('pick',$event)"/>
   <Plot v-else title="温度履歴" :x="axis" :y="series('temp')" axis="t (ns)" unit="K" :selected="index" @pick="emit('pick',$event)"/>
  </div>
  <details class="trace"><summary>増分ごとの収束と相分率</summary>
   <div class="scroll"><table><thead><tr><th v-for="k in ['Step','t (ns)','A','B','F (MJ/m³)','PF','FEM','R (MPa)']" :key="k">{{k}}</th></tr></thead>
   <tbody><tr v-for="{stats:v} in rows" :key="v.step"><td v-for="k in ['step','time','phaseA','phaseB','total','sub','iterations','residual']" :key="k">{{fmt(v[k])}}</td></tr></tbody></table></div>
  </details>
 </section>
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
