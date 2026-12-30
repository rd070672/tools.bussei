<script setup>
import {computed,ref} from 'vue'
import MapView from '../alloy/MapView.vue'
import Plot from '../front/Plot.vue'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
import {section,dos} from './spectra.mjs'
import {evaluate} from './anis.mjs'
import {inspect,axis as direction,conversion} from './solve.mjs'
import {arrows} from '../domains/arrows.mjs'
import {csv} from './archive.mjs'
import {crossing} from '../domains/solve.mjs'
import MagLoop from '../domains/MagLoop.vue'
const props=defineProps({p:Object,bank:Object,row:Object,rows:Array,index:Number,busy:Boolean})
const emit=defineEmits(['pick'])
const read=inspect(props.p,props.bank)
const maps=computed(()=>read(props.row))
const s=computed(()=>props.row.stats)
const energyUnit='MJ/m³',signed=['','delta',1],mu=[energyUnit,'delta']
const phase={spin:['ρ↑ − ρ↓','μB/Å³','delta'],total:['ρ↑ + ρ↓','e/Å³'],up:['ρ↑','e/Å³'],down:['ρ↓','e/Å³']}
const z=ref(0),point=ref(64*129),width=ref(.18)
const b=props.bank,p=props.p
const plane=computed(()=>section(b,p,z.value))
const spectrum=computed(()=>dos(b,width.value))
const unit=b.volume/.1602176634
const az=direction(p)
const lens=conversion(p,b)
function downloadQ(){
 const n=p.mesh
 const lines=b.jq.map((v,i)=>[Math.floor(i/n/n)/n,Math.floor(i/n)%n/n,i%n/n,v,b.jq[0]-v].join(','))
 save('Jq.csv',['q1_frac,q2_frac,q3_frac,Jq_meV_including_onsite,J0_minus_Jq_meV',...lines].join('\n'),'text/csv')
}
const scf=b.history.map((_,i)=>i+1)
const values=computed(()=>b.check.map(t=>[t.value*unit,evaluate(props.row.k,...t.m)*unit]))
const limits=computed(()=>[Math.min(...values.value.flat(),0)-.000001,Math.max(...values.value.flat(),0)+.000001])
const theta=Array.from({length:181},(_,i)=>i)
const curve=computed(()=>theta.map(a=>unit*evaluate(props.row.k,Math.cos(a*Math.PI/180),0,Math.sin(a*Math.PI/180))))
const picked=computed(()=>props.rows.slice(0,props.index+1).flatMap(r=>r.sample?[r.sample]:[]))
const samples=computed(()=>b.train.filter(t=>Math.abs(t.m[1])<1e-7).map(t=>[Math.atan2(t.m[2],t.m[0])*180/Math.PI,unit*t.value]))
const spin={
 parallel:['m∥',...signed],mx:['mₓ',...signed],my:['mᵧ',...signed],mz:['m_z','','delta'],
 wall:['磁化勾配','nm⁻¹'],torque:['|m × B|','mT'],effective:['Bₑff','mT'],
 bx:['μ₀Hd,x','mT','delta'],by:['μ₀Hd,y','mT','delta'],exchange:['交換エネルギー',energyUnit],anis:['異方性エネルギー',energyUnit],
 demag:['反磁界エネルギー',...mu],zeeman:['ゼーマンエネルギー',...mu],magnetic:['磁気エネルギー',...mu]
}
const titles={...phase,...spin},fields=[Object.keys(phase),Object.keys(spin)]
const selected=ref(['spin','parallel']),wide=ref(-1),vectors=ref(true)
const overlay=computed(()=>vectors.value?arrows(props.row.m):null)
const probe=ref(Math.floor(props.p.n/2)*(props.p.n+1)),track=ref('manual')
const at=computed(()=>{
 if(track.value==='manual')return probe.value
 const a=maps.value[track.value]
 return a.reduce((i,v,j)=>v>a[i]?j:i,0)
})
function pin(k){probe.value=k;track.value='manual'}
const axis=computed(()=>props.rows.map(r=>r.stats.spinTime))
const series=k=>props.rows.map(r=>r.stats[k])
const local=computed(()=>props.rows.map(r=>az.reduce((sum,v,j)=>sum+v*r.m[3*at.value+j],0)))
const graphs={
 projection:['M∥ / Mₛ',''],field:['μ₀H','mT'],rmse:['SOC RMSE','μeV'],mx:spin.mx,my:spin.my,mz:spin.mz,
 torque:['max |m × B|','mT'],...Object.fromEntries(['exchange','anis','demag','zeeman','magnetic'].map(k=>[k,spin[k]]))
}
const branches=computed(()=>{
 const rows=props.rows.map(r=>r.stats),turn=p.steps/2
 return [crossing(rows.slice(0,turn+1)),crossing(rows.slice(turn))]
})
const metrics=ref(['projection','magnetic','torque'])
const entries=computed(()=>[
 ['電子状態と交換長',[
  ['m',fmt(b.step.moment)+' μB'],['Mₛ',fmt(s.value.Ms)+' kA/m'],
  ['ℓₑₓ (X / Y)',[lens.ax,lens.ay].map(a=>fmt(Math.sqrt(2*a/1.256637062)/b.ms)).join(' / ')+' nm'],
  ['Δx',fmt(p.length/p.n)+' nm'],['SCF',b.step.it+' · '+fmt(b.step.residual)]]],
 ['方位エネルギーと再計算',[
  ['[001] − [100]',fmt(unit*evaluate(props.row.k,0,0,1))+' μeV'],
  ['[110] − [100]',fmt(unit*evaluate(props.row.k,Math.SQRT1_2,Math.SQRT1_2,0))+' μeV'],
  ['SOC RMSE',fmt(s.value.rmse)+' μeV'],['SOC 再計算 / 再適合',picked.value.length+' / '+s.value.refits],
  ['直近の補間誤差',picked.value.length?fmt(picked.value.at(-1).residual)+' μeV':'—']]],
 ['薄膜の磁化と緩和',[
  ['M∥ / Mₛ',fmt(s.value.projection)],['μ₀H',fmt(s.value.field)+' mT'],
  ['max ||m| − 1|',fmt(s.value.norm)],['max |m × B|',fmt(s.value.torque)+' mT'],
  ['LLG / Δt↓',s.value.it+' / '+s.value.cuts]]]
])
function download(field){
 const keys=Object.keys(s.value)
 const data=field?csv(maps.value,p):[keys.join(',')+',cell,m_parallel_local,K1,K2,K3,K4,K5,soc_cell,soc_residual_ueV',...props.rows.map((r,i)=>[...keys.map(k=>r.stats[k]),at.value,local.value[i],...r.k,r.sample?.index,r.sample?.residual].join(','))].join('\n')
 save('DFT-LLG-'+(field?s.value.step:'history')+'.csv',data,'text/csv')
}
</script>
<template>
 <div class="row probe">
  <span>観測点</span>
  <button v-for="(label,k) in {manual:'位置固定',wall:'最大磁化勾配',torque:'最大トルク'}" :key="k" :aria-pressed="track===k" @click="pin(at);track=k">{{label}}</button>
  <button :aria-pressed="vectors" @click="vectors=!vectors">磁化ベクトル</button>
 </div>
 <div class="pairing">
  <MapView v-for="(key,i) in selected" :key="i" :class="{wide:wide===i}" :method="i?'LLG':'DFT'" :overlay="i?overlay:null" :electronic="!i" auto-scale
   :heading="i?'磁区と有効磁場':'電子密度とスピン密度'"
   :values="i?maps[key]:plane[key]" :channel="titles[key][2]||'T'" :range="titles[key][3]" :scale="i?p.length:2"
   :caption="i?p.n+' × '+p.n+'   LLG   '+fmt(s.spinTime)+' ps':p.material+' (001)   z/c = '+fmt(z)+'   a = '+fmt(p.a)+' Å'"
   :title="titles[key][0]" :unit="titles[key][1]" :probe="i?at:point" :step="i?s.step:0" :prefix="'DFT-LLG-'+key"
   @pick="i?pin($event):point=$event" @expand="wide=wide===i?-1:i">
   <div class="selector"><select v-model="selected[i]" :aria-label="i?'LLG':'DFT'">
    <option v-for="k in fields[i]" :key="k" :value="k">{{titles[k][0]}}</option>
   </select></div>
   <template #probe>
    <label v-if="!i">z/c = {{fmt(z)}} <input type="range" min="0" max="1" step=".01" v-model.number="z"></label>
    <p v-else>m = ({{fmt(maps.mx[at])}}, {{fmt(maps.my[at])}}, {{fmt(maps.mz[at])}})</p>
   </template>
  </MapView>
 </div>
 <div class="metrics">
   <section v-for="[title,items] in entries" :key="title"><h3>{{title}}</h3>
    <dl><div v-for="[key,value] in items" :key="key"><dt>{{key}}</dt><dd>{{value}}</dd></div></dl>
   </section>
 </div>
 <section class="analysis">
  <div class="bar"><h2>磁化の時間発展</h2>
   <div class="row"><button @click="downloadQ">DFT · J(q) CSV</button><button @click="download(false)">履歴 CSV</button><button @click="download(true)">分布 CSV</button><slot/></div>
  </div>
  <div class="pairing">
   <div v-for="(key,i) in metrics" :key="i">
    <select v-model="metrics[i]" :aria-label="'Plot '+(i+1)"><option v-for="(v,k) in graphs" :key="k" :value="k">{{v[0]}}</option></select>
    <Plot :title="graphs[key][0]" :x="axis" :y="series(key)" axis="t (ps)" :unit="graphs[key][1]" :color="i%2?'#0e938c':''" :selected="index" @pick="emit('pick',$event)"/>
   </div>
   <Plot title="選択座標の磁化" :x="axis" :y="local" axis="t (ps)" unit="m∥" color="#0e938c" :selected="index" @pick="emit('pick',$event)"/>
  </div>
 </section>
 <section class="analysis" v-if="p.path==='loop'">
  <h2>磁化ゼロ交差磁場（往路・復路）</h2>
  <p>{{branches.map(v=>v===null?'—':fmt(v)).join(' / ')}} mT</p>
  <p>有限時間の動的応答です。磁化がゼロを横切らない枝は横線で示します。残留トルクと掃引速度への依存性を確認してください。</p>
  <MagLoop :rows="rows.map(r=>r.stats)" :index="index" @pick="emit('pick',$event)"/>
 </section>
 <section class="analysis">
  <div class="bar"><h2>電子状態と磁気異方性</h2>
   <label>σ (eV) {{width}} <input type="range" v-model.number="width" min=".05" max=".5" step=".01"></label>
  </div>
  <div class="pairing">
   <Plot title="DOS · ↑ (+) / ↓ (−)" :x="spectrum.x" :y="spectrum.up" :other="spectrum.down" unit="eV⁻¹" axis="E − Eꜰ (eV)" :selected="240"/>
   <Plot title="SCF · log₁₀ R" :x="scf" :y="b.history.map(h=>Math.log10(Math.max(1e-16,h[1])))" axis="SCF" :selected="scf.length-1"/>
   <Plot title="[100] → [001] → [−100]" :x="theta" :y="curve" :points="samples" unit="μeV" axis="θ (°)" :selected="90"/>
   <Plot title="未使用の4方位での検証" :x="limits" :y="limits" :points="values" unit="Fit (μeV)" axis="SOC (μeV)"/>
  </div>
  <p>左の方位曲線は異方性の近似式、点は SOC の直接計算です。検証図では対角線に近いほど両者が一致します。密度分布は初期の SCF で固定しています。</p>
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
