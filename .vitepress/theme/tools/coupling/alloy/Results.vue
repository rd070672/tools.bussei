<script setup>
import {ref,computed} from 'vue'
import {tags,blend,dos,lattice} from './electronic.mjs'
import {kb,free,chemical,curvature,domain} from './phase.mjs'
import {fmt} from '../front/labels.mjs'
import {maps as basic,metrics,densityMaps} from './labels.mjs'
import {nearest,slice} from './view.mjs'
import {output,outputs} from './output.mjs'
import MapView from './MapView.vue'
import Plot from '../front/Plot.vue'
import Structure from './Structure.vue'
import {loadNEP} from '../../nep/nep.mjs'
import {predict} from './ml.mjs'
const props=defineProps({p:Object,rows:Array,bank:Object,index:Number})
defineEmits(['pick'])
const p=props.p,ml=p.method==='nep',d=domain(p),n=p.n
const maps={...basic,boundary:['界面の寄与 μκ','eV'],
 ...(p.ell?{average:['畳み込み後の組成','']}:{}),
 ...(p.renorm?{mixing:['変位による自由エネルギー補正','eV/atom'],vibration:['変位による拡散ポテンシャル補正','eV']}: {})}
const row=computed(()=>props.rows[props.index]),s=computed(()=>row.value.stats)
const keys=computed(()=>row.value.model.keys),probe=ref((n+1)*Math.floor(n/2)),atom=ref(82*165)
const local=computed(()=>row.value.c[probe.value]),key=computed(()=>nearest(keys.value,local.value,p.parts))
const channel=ref('c'),mode=ref('contrast'),plane=ref(0),offset=ref(0),expanded=ref(0)
const selected=ref(-1),cellIndex=ref(1),width=ref(.22),distribution=ref(0),analysis=ref(0),thermo=ref(0)
const sampleKey=computed(()=>keys.value.includes(selected.value)?selected.value:key.value)
const sample=computed(()=>props.bank[sampleKey.value])
const cell=computed(()=>sample.value.cells[cellIndex.value]||sample.value.cells.find(Boolean))
const fields=computed(()=>{
 const a=d.fields(Float64Array.from(row.value.c),row.value.model)
 a.delta=a.c.map((v,i)=>v-props.rows[0].c[i])
 return a
})
const picture=computed(()=>slice(p,props.bank,row.value,props.rows[0],mode.value,plane.value,offset.value,key.value,cell.value))
const pdf=computed(()=>{
 const curve=x=>dos(blend(props.bank,x,p),width.value,distribution.value===1)
 return {...curve(s.value.rich),other:curve(s.value.poor).y,axis:'E − Eꜰ (eV)',selected:288,title:'DOS',unit:'eV⁻¹/cell'}
})
const geom=computed(()=>{
 if(analysis.value===1)return {...d.spectrum(row.value.c),axis:'1/λ (nm⁻¹)',title:'動径平均構造因子',unit:''}
 const bins=64,y=Array(bins).fill(0)
 for(const v of row.value.c)y[Math.min(bins-1,Math.floor(v*bins))]+=100/(n*n)
 return {x:y.map((_,i)=>(i+.5)/bins),y,axis:'x (Ge)',title:'格子点の組成分布',unit:'%'}
})
const flow=computed(()=>fields.value.rate[probe.value])
const therm=computed(()=>{
 const model=row.value.model,T=p.temperature*kb,kind=thermo.value
 const x=Array.from({length:199},(_,i)=>(i+1)/200)
 const mix=(c,m)=>c*(1-c)*(m.L0+m.L1*(2*c-1))
 const y=x.map(v=>1000*[mix,free,chemical,curvature][kind](v,model,T))
 const points=kind?[]:keys.value.map(k=>{
   const t=props.bank[k]
   return [t.x,1000*(t.F-props.bank[0].F*(1-t.x)-props.bank[p.parts].F*t.x+(model.thermal?.shift??0)*t.x*(1-t.x))]
 })
 return {x,y,points,title:['ΔE','ΔG','μ','G″'][kind],axis:'x (Ge)',unit:'meV/atom',selected:Math.round(p.mean*200)-1}
})
const scf=computed(()=>{
 const {history}=cell.value
 return {x:history.map((_,i)=>i+1),y:history.map(t=>Math.log10(Math.max(t[1],1e-16))),
  title:'log₁₀ |Δρ|',axis:'SCF',unit:'',selected:history.length-1}
})
const groups=[
 ['代表セル',[...(ml?['pressureLo','pressureHi']:['rhoLo','rhoHi']),'aLo','aHi','FLo','FHi','calls','L0','L1','rms']],
 ['組成と組織',['poor','rich','min','max','mean','std','drift','wave','unstable']],
 ['エネルギーと収束',['total','bulk','gradient','drop','curvature','muRange',...(p.ell||p.renorm?['maxS']:[]),'trials','sub','halves']]
]
const quantities=groups.flatMap(t=>t[1])
const curves=ref([ml?'pressureHi':'rhoHi','std'])
const metric=(s,k)=>k==='wave'&&(!s.wave||s.std<1e-14)?NaN:s[k]
function history(k){
 const y=name=>props.rows.map(r=>metric(r.stats,name))
 const other={rhoHi:'rhoLo',pressureHi:'pressureLo',rich:'poor',aHi:'aLo',FHi:'FLo'}[k]
 return {x:props.rows.map(r=>r.stats.time),y:y(k),other:other?y(other):undefined,
   axis:'PF (s)',title:metrics[k][0],unit:metrics[k][1],selected:props.index}
}
const check=ref(null),checking=ref(false),checkFailed=ref(false)
async function compare(){
 checking.value=true;checkFailed.value=false
 try{
   const nep=await loadNEP()
   const out=[]
   for(const k of keys.value){
     const t=predict(nep,p,k)
     out.push([k,t.F])
   }
   check.value=Object.fromEntries(out)
 }catch{checkFailed.value=true}
 finally{checking.value=false}
}
const benchmark=computed(()=>{
 if(!check.value||!keys.value.every(k=>k in check.value))return null
 const values=keys.value.map(k=>{
   const x=k/p.parts
   const E=1000*(props.bank[k].F-(1-x)*props.bank[0].F-x*props.bank[p.parts].F)
   const M=1000*(check.value[k]-(1-x)*check.value[0]-x*check.value[p.parts])
   return [x,E,M,M-E]
 })
 const inside=values.slice(1,-1)
 return {values,rmse:Math.sqrt(inside.reduce((s,a)=>s+a[3]**2,0)/inside.length)}
})
const kind=ref('history'),saving=ref(false),failed=ref(false)
const files=Object.entries(outputs).filter(([k])=>!ml||['history','pf','cells','archive'].includes(k))
async function download(){
 saving.value=true;failed.value=false
 try{await output(kind.value,p,props.bank,props.rows,row.value,fields.value,cell.value,kind.value==='dos'?pdf.value:null)}
 catch{failed.value=true}
 finally{saving.value=false}
}
function choose(k,j){
 selected.value=k;cellIndex.value=j
 if(!ml)mode.value='raw'
}
</script>
<template>
<div class="pairing">
 <MapView v-if="!ml" v-show="expanded!==2" :class="{wide:expanded===1}" electronic :values="picture" :channel="mode"
   :caption="plane?'(001)    X ∥ [100]     Y ∥ [010]':'(1 −1 0)    X ∥ [110]     Y ∥ [001]'" :scale="1.6" unit="e/Å³"
   :title="densityMaps[mode]" :probe="atom" :step="index" @pick="atom=$event" @expand="expanded=expanded===1?0:1">
   <div class="tools">
     <select id="density" v-model="mode"><option v-for="(v,k) in densityMaps" :key="k" :value="k">{{v}}</option></select>
     <select v-model="plane" aria-label="hkl"><option :value="0">(1 −1 0)</option><option :value="1">(001)</option></select>
   </div>
   <div class="summary">
    <template v-if="mode==='raw'">{{tags[cell.j]}} · x = {{fmt(sample.x)}} · a = {{fmt(sample.a)}} Å</template>
    <template v-else-if="mode==='local'">PF x = {{fmt(local)}} → x = {{fmt(key/p.parts)}}</template>
    <template v-else>ρ(0) · <b class="orange">{{fmt(s.rhoLo)}}</b> / <b>{{fmt(s.rhoHi)}}</b> e/Å³</template>
   </div>
   <template #probe>
    <label class="line"><span>面の位置</span> {{offset}}% <input type="range" min="-50" max="50" v-model.number="offset"><button @click="offset=0">0</button></label>
   </template>
 </MapView>
 <Structure v-else v-show="expanded!==2" :class="{wide:expanded===1}" :s="s" :p="p" :bank="bank" :keys="keys" @expand="expanded=expanded===1?0:1"/>
 <MapView v-show="expanded!==1" :class="{wide:expanded===2}" :values="fields[channel]" :channel="channel==='local'?'localMu':channel"
   :caption="'X →   Y ↓     ·    '+p.length+' × '+p.length+' nm     ·    Δx '+fmt(p.length/n)+' nm'"
   :title="maps[channel][0]" :unit="maps[channel][1]" :scale="p.length" :probe="probe" :step="index" @pick="probe=$event" @expand="expanded=expanded===2?0:2">
   <div class="tools">
    <select v-model="channel" id="field"><option v-for="([label],k) in maps" :key="k" :value="k">{{label}}</option></select>
    <small>{{p.temperature}} K · {{n}}²</small>
   </div>
   <div class="summary">x · P{{p.percent}} <b class="orange">{{fmt(s.poor)}}</b> / P{{100-p.percent}} <b>{{fmt(s.rich)}}</b> · σ {{fmt(s.std)}}</div>
   <template #probe><div class="line">x = {{fmt(local)}} · μ = {{fmt(fields.mu[probe])}} eV
    <button v-if="!ml" @click="mode='local';expanded=0">近傍組成の密度</button>
   </div></template>
 </MapView>
</div>
<p class="caption">橙の破線は Ge 低濃度側、実線は高濃度側です。代表値は濃度の百分位で選び、面内の同じ点を追跡するものではありません。</p>
<section class="analysis">
 <div class="bar"><h2>選択点の相分離駆動力</h2>
 <span>x = {{fmt(local)}} · {{fields.curve[probe]<0?'負曲率域':'非負曲率域'}} · <span v-if="Math.sign(flow)===1">Ge 流入</span><span v-else-if="flow">Ge 流出</span><span v-else>流入出なし</span></span></div>
 <p>μ = {{fmt(1000*(fields.local[probe]-fields.vibration[probe]))}} <span>静的混合と配置項</span>
  + ({{fmt(1000*fields.vibration[probe])}}) <span>変位項</span> + ({{fmt(1000*fields.boundary[probe])}}) <span>界面項</span> = <b>{{fmt(1000*fields.mu[probe])}} meV</b> · ∂x/∂t = {{fmt(fields.rate[probe])}} s⁻¹</p>
 <p class="caption">負の曲率は長波長の組成揺らぎが増幅しうる条件です。選択点の Ge 濃度が増えるか減るかは、周辺との μ の差から求めた流束の収支で決まります。</p>
 <details v-if="p.renorm" class="trace" open>
  <summary>原子変位と混合自由エネルギー · δ = {{p.displace}} Å · ΔL₀ = {{fmt(1000*row.model.thermal.shift)}} meV · ΔG″ = {{fmt(-2000*row.model.thermal.shift)}} meV</summary>
  <div style="overflow:auto"><table><thead><tr><th>{{ml?'NEP89':'DFT'}}</th><th>ΔE(−δ) / meV</th><th>ΔE(+δ) / meV</th><th>P(|δ|)</th><th>ΔF / meV atom⁻¹</th></tr></thead>
  <tbody><tr v-for="(r,j) in row.model.thermal.sites" :key="j"><th>{{tags[j]}}</th><td>{{fmt(1000*r.minus)}}</td><td>{{fmt(1000*r.plus)}}</td><td>{{fmt(r.probability)}}</td><td>{{fmt(1000*r.F)}}</td></tr></tbody></table></div>
  <p>ΔE は無変位を基準にした 2 原子セルの値です。負の値だけで格子不安定性は判定できません。格子定数、変位幅、DFT の k 点・カットオフ依存性を確認してください。</p>
 </details>
 <div class="bar"><h2>連成履歴と解析</h2>
  <div class="row"><select v-model="kind" aria-label="CSV"><option v-for="[k,v] in files" :key="k" :value="k">{{v}}</option></select>
    <button class="save" :disabled="saving" @click="download"><span>保存</span> ↓</button></div>
 </div>
 <p v-if="failed" class="problem">保存に失敗しました。</p>
 <div class="pairing">
   <div v-for="(k,i) in curves" :key="i">
    <select v-model="curves[i]" :aria-label="metrics[k][0]"><option v-for="v in quantities" :key="v" :value="v">{{metrics[v][0]}}</option></select>
    <Plot v-bind="history(k)" :color="i?'#0f9996':''" @pick="$emit('pick',$event)"/>
   </div>
   <div>
    <select v-model="thermo" aria-label="ΔG"><option :value="0">混合エネルギーと計算点</option>
     <option :value="1">混合自由エネルギー</option><option :value="2">μ</option><option :value="3">G″</option></select>
    <Plot v-bind="therm"/>
   </div>
   <div>
    <select v-model="analysis" aria-label="S(k)"><option :value="0">組成ヒストグラム</option><option :value="1">構造因子</option></select>
    <Plot v-bind="geom" color="#0f9996"/>
   </div>
 </div>
 <div v-if="!ml" class="pairing extra">
   <div>
     <div class="tools"><select v-model="distribution" aria-label="DOS"><option :value="0">全状態密度</option><option :value="1">占有状態密度</option></select>
     <label>σ (eV) <select v-model="width"><option v-for="w in [.05,.1,.22,.35,.5]" :key="w" :value="w">{{w}}</option></select></label></div>
     <Plot v-bind="pdf"/>
   </div>
   <div>
     <div class="tools">
      <select v-model="selected" aria-label="Ge">
       <option :value="-1">PF 選択点の近傍</option>
       <option v-for="k in keys" :value="k" :key="k">x = {{fmt(k/p.parts)}}</option>
      </select>
      <select :value="cell.j" aria-label="SCF" @change="cellIndex=+$event.target.value">
        <option v-for="c in sample.cells.filter(Boolean)" :key="c.j" :value="c.j">{{tags[c.j]}}</option>
      </select>
      <button @click="mode='raw'">密度図に反映</button>
     </div>
     <Plot v-bind="scf"/>
     <small>{{tags[cell.j]}} · x = {{fmt(sample.x)}} · ΔE₅₋₄ = {{fmt(cell.gap)}} eV · Nₑ = {{fmt(cell.ne)}}</small>
   </div>
 </div>
 <div class="metrics">
   <section v-for="[title,items] in groups" :key="title"><h3>{{title}}</h3>
    <dl><div v-for="k in items" :key="k"><dt>{{metrics[k][0]}}</dt><dd>{{fmt(metric(s,k))}} <small>{{metrics[k][1]}}</small></dd></div></dl>
   </section>
 </div>
 <details v-if="!ml" class="trace validation">
  <summary>同一格子での DFT と NEP89 の混合エネルギー差</summary>
  <p class="caption">表示時点までに計算した組成で、純物質を基準とした混合エネルギーを比較します。RMSE は純物質を除いた値です。組織発展の結果には影響しません。</p>
  <button v-if="!benchmark" :disabled="checking" @click="compare">NEP89 を同じ組成で評価</button>
  <small v-if="checkFailed">NEP89 を読み込めません。</small>
  <template v-if="benchmark">
   <b>RMSE {{fmt(benchmark.rmse)}} meV/atom</b>
   <table><thead><tr><th>x</th><th>DFT (meV/atom)</th><th>NEP89 (meV/atom)</th><th>Δ (meV/atom)</th></tr></thead>
    <tbody><tr v-for="a in benchmark.values" :key="a[0]"><td v-for="(v,i) in a" :key="i">{{fmt(v)}}</td></tr></tbody>
   </table>
  </template>
 </details>
 <details class="trace samples">
  <summary>代表組成ごとの計算内訳</summary>
  <p class="caption" v-if="!ml">セル名を選ぶと電子密度図と SCF 履歴を切り替えます。</p>
  <table><thead><tr><th>x</th><th>a (Å)</th><th>Cell</th><th>E (eV/atom)</th>
   <template v-if="ml"><th>P (GPa)</th><th>max |Fᵢα| (eV/Å)</th></template>
   <template v-else><th>k</th><th>Iter.</th><th>Δρ</th><th>ΔE₅₋₄ (eV)</th></template>
   </tr></thead><tbody>
   <template v-for="k in keys" :key="k"><tr v-for="v in bank[k].cells.filter(Boolean)" :key="v.j">
     <td>{{fmt(k/p.parts)}}</td><td>{{fmt(bank[k].a)}}</td>
     <td><span v-if="ml">{{tags[v.j]}}</span><button v-else @click="choose(k,v.j)">{{tags[v.j]}}</button></td><td>{{v.F.toFixed(7)}}</td>
     <template v-if="ml"><td>{{fmt(v.pressure)}}</td><td>{{fmt(v.maxForce)}}</td></template>
     <template v-else><td>{{v.nk}}</td><td>{{v.it}}</td><td>{{fmt(v.residual)}}</td><td>{{fmt(v.gap)}}</td></template>
   </tr></template></tbody>
  </table>
 </details>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.wide{grid-column:1/-1;width:100%;max-width:900px;margin:auto}
.tools,.line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;min-height:38px;margin:0}
.tools select{flex:1;min-width:90px;max-width:100%;margin:0;appearance:auto}
.tools label{margin:0}
.tools label select{width:86px}
.tools button,.line button,.trace button{font-weight:600;color:var(--accent);background:var(--vp-c-bg-soft);padding:5px 9px;border-radius:6px}
.summary{font-size:14px;margin:9px 0;font-variant-numeric:tabular-nums}
.summary b{color:var(--accent)}
.summary b.orange{color:#c5731a}
.caption,.extra{margin-top:14px}
.line input{flex:1;min-width:50px}
.line span{color:var(--muted)}
.extra .tools{margin-bottom:12px}
.pairing>div{min-width:0}
@media(max-width:740px){.summary{font-size:13px}.tools select{font-size:13px;padding:5px}}
</style>
