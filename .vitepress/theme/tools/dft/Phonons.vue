<script setup>
import {computed,ref,shallowRef,onBeforeUnmount,onMounted} from 'vue'
import {datasets,units,dielectric} from './phonons.mjs'
import {R,thermalAt,phononDOS} from './thermal.mjs'
import Results from './Results.vue'
import Plot from './Plot.vue'
import Structure from './Structure.vue'

const props=defineProps({initial:String,en:Boolean})
const material=ref(datasets[props.initial]?props.initial:'Si')
const data=computed(()=>datasets[material.value])
const steps=ref(32),unit=ref('THz'),nac=ref(true),mass=ref([...data.value.mass])
const result=shallowRef(null),figure=ref(),kind=ref('phonon')
const valid=computed(()=>Number.isInteger(steps.value)&&steps.value>=2&&steps.value<=100&&mass.value.every(x=>x>=1&&x<=300))
const spectrum=computed(()=>({...result.value,unit:unit.value,scale:units[unit.value]}))
const special=computed(()=>result.value.dispersion.filter(x=>x.label))
const n=ref(16),lo=ref(0),hi=ref(1500),step=ref(10),busy=ref(false),error=ref('')
const temperature=ref(300),basis=ref('formula'),quantity=ref('cv'),width=ref(.2)
const meshValid=computed(()=>[lo.value,hi.value,step.value].every(Number.isInteger)&&lo.value>=0&&hi.value>lo.value&&hi.value<=3000&&step.value>0&&(hi.value-lo.value)/step.value<=600)
const divisor=computed(()=>basis.value==='atom'||(basis.value==='formula'&&material.value==='Si')?2:1)
const readout=computed(()=>thermalAt(result.value.modes,temperature.value))
const thermalUnits={cv:'J/(mol K)',s:'J/(mol K)',f:'kJ/mol',u:'kJ/mol',zpe:'kJ/mol'}
const names={cv:'Cᵥ',f:'Fᵥᵢᵦ',s:'Sᵥᵢᵦ',u:'Uᵥᵢᵦ',zpe:'ZPE'}
const dos=computed(()=>phononDOS(result.value.modes,width.value,units[unit.value]))
const densityGraph=computed(()=>({tracks:[{points:dos.value,color:'#159985'}],xlabel:'ν ('+unit.value+')',ylabel:'DOS (1/'+unit.value+')'}))
const field=ref(10),response=computed(()=>dielectric(data.value,mass.value))
const components=[['total','P','#7850d4'],['electronic','Pₑ','#1682c4'],['ionic','Pᵢ','#d97723']]
const graph=computed(()=>{
  if(kind.value==='born')return {
    xlabel:'E (MV/m)',ylabel:'P (mC/m²)',vertical:true,reference:0,
    tracks:components.map(([id,name,color])=>({name,color,dashed:id==='electronic',
      points:response.value.rows.map(x=>[x.field,1000*x[id]])}))
  }
  if(kind.value==='phdos')return densityGraph.value
  if(kind.value!=='thermo')return null
  const q=quantity.value,d=divisor.value
  const tracks=[{points:result.value.rows.map(row=>[row.T,row[q]/d]),color:'#3986e6'}]
  if(q==='cv')tracks.push({points:[[lo.value,6*R/d],[hi.value,6*R/d]],dashed:true,color:'#da8045',name:'Dulong–Petit'})
  return {tracks,xlabel:'T (K)',ylabel:names[q]+' · '+thermalUnits[q]}
})
const title=computed(()=>{
  if(kind.value==='born')return material.value+' · P = ε₀ χ E · χ = '+response.value.chi.toFixed(4)
  const label=kind.value==='phdos'?'Phonon DOS':kind.value==='thermo'?names[quantity.value]+' · '+basis.value:(props.en?'Phonons':'フォノン分散')
  return material.value+' · '+label
})
let worker
function stop(){
  worker?.terminate();worker=null;busy.value=false
}
function clear(){stop();result.value=null;error.value=''}
function restore(){
  mass.value=[...data.value.mass];nac.value=true;field.value=10;clear()
}
function reset(){
  material.value='Si';steps.value=32;unit.value='THz';n.value=16
  lo.value=0;hi.value=1500;step.value=10;basis.value='formula';width.value=.2;quantity.value='cv'
  restore()
}
function calculate(){
  if(!valid.value||!meshValid.value||busy.value)return
  clear();busy.value=true
  const fail=reason=>{
    stop()
    error.value=reason==='unstable'?'虚振動数を含むため熱物性を計算できません。':'フォノン計算に失敗しました。設定を確認してください。'
  }
  try{
    const w=new Worker(new URL('./thermal.worker.mjs',import.meta.url),{type:'module'})
    worker=w
    w.onerror=()=>{if(worker===w)fail()}
    w.onmessage=({data})=>{
      if(w!==worker)return
      if(data.error)return fail(data.error)
      stop()
      temperature.value=Math.min(hi.value,Math.max(lo.value,300))
      result.value=data.result
      kind.value='phonon'
    }
    w.postMessage({material:material.value,mass:[...mass.value],nac:nac.value,steps:steps.value,n:n.value,lo:lo.value,hi:hi.value,step:step.value})
  }catch{fail()}
}
onMounted(()=>window.addEventListener('pagehide',stop))
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
function saveRows(name,rows){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
  a.download=material.value+'-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function saveThermal(density){
  const head=['material','a_A','m1_u','m2_u','NAC','q_divisions']
  const params=[material.value,data.value.a,...mass.value,material.value!=='Si'&&nac.value,n.value]
  if(density){
    saveRows('phonon-DOS',[[...head,'sigma_THz','frequency_'+unit.value,'DOS_per_cell_per_'+unit.value],
      ...dos.value.map(x=>[...params,width.value,...x])])
    return
  }
  saveRows('thermodynamics',[[...head,'molar_basis','T_K','ZPE_kJ_mol','F_kJ_mol','U_kJ_mol','S_J_mol_K','Cv_J_mol_K'],
    ...result.value.rows.map(row=>[...params,basis.value,row.T,...['zpe','f','u','s','cv'].map(k=>row[k]/divisor.value)])])
}
function saveDielectric(){
  const d=response.value
  const head=['material','volume_A3','atom1','Z1_e','atom2','Z2_e','m1_u','m2_u','TO_THz','LO_THz','epsilon_inf','ionic_delta_epsilon','epsilon_static','chi','alpha_cell_C_m2_V','E_MV_m','P_e_C_m2','P_ion_C_m2','P_total_C_m2']
  const prefix=[material.value,d.volume,...data.value.symbols.flatMap((s,i)=>[s,data.value.charge[i]]),...mass.value,d.to,d.lo,d.high,d.ionic,d.epsilon,d.chi,d.alpha]
  saveRows('dielectric',[head,...d.rows.map(x=>[...prefix,x.field,x.electronic,x.ionic,x.total])])
}
function csv(){
  const {p,dispersion}=result.value
  const header=['material','a_A','m1_u','m2_u','NAC','distance_2pi_a','label','q1','q2','q3',...Array.from({length:6},(_,i)=>'nu'+(i+1)+'_'+unit.value)]
  saveRows('phonon',[header,...dispersion.map(x=>[p.material,p.a,...mass.value,material.value!=='Si'&&nac.value,x.distance,x.label,...x.k,...x.frequencies.map(f=>f*units[unit.value])])])
}
defineExpose({reset})
</script>
<template>
  <div class="workbench">
    <section class="editor">
      <div class="bar"><h2>フォノン分散</h2><button class="action" @click="restore">質量と補正を戻す</button></div>
      <div class="grid">
        <label>材料・結晶構造<select v-model="material" @change="restore">
          <option value="Si">Si · diamond</option><option value="MgO">MgO · rock salt</option>
        </select></label>
        <label>対称点間の分割数<input type="number" v-model.number="steps" min="2" max="100" @input="clear"></label>
        <label v-for="(el,i) in data.symbols" :key="material+i">{{el}} ({{i+1}}) · u<input type="number" min="1" max="300" step="any" v-model.number="mass[i]" @input="clear"></label>
        <label>波数格子<select v-model="n" @change="clear"><option v-for="v in [8,12,16,24,32,48]" :value="v" :key="v">{{v}} × {{v}} × {{v}}</option></select></label>
        <label>開始温度 (K)<input type="number" v-model.number="lo" min="0" max="2999" @input="clear"></label>
        <label>終了温度 (K)<input type="number" v-model.number="hi" min="1" max="3000" @input="clear"></label>
        <label>温度刻み (K)<input type="number" v-model.number="step" min="1" @input="clear"></label>
        <label v-if="material!=='Si'">LO–TO 分裂<select v-model="nac" @change="clear"><option :value="true">ON · Wang</option><option :value="false">OFF</option></select></label>
        <label>周波数の単位<select v-model="unit"><option v-for="(_,u) in units" :key="u">{{u}}</option></select></label>
      </div>
      <p class="hint">基本胞の各原子の質量を u 単位で指定します。Si の同位体を比較するときは両方の値を変更してください。</p>
      <p v-if="!valid" class="problem">分割数は 2〜100 の整数、質量は 1〜300 u で指定してください。</p>
      <p v-if="!meshValid" class="problem">温度は 0〜3000 K の昇順、刻みは正の整数、区間数は600以下にしてください。</p>
      <p v-if="error" class="problem" role="alert">{{error}}</p>
      <button v-if="!busy" class="action run" :disabled="!valid||!meshValid" @click="calculate">計算開始</button>
      <template v-else><span role="status">波数格子を計算中</span><button class="action run" @click="stop">停止</button></template>
    </section>
    <section class="answers">
      <div class="bar"><h2>力定数と参照構造</h2></div>
      <dl><div><dt>PhononDB · PBEsol</dt><dd>{{material}}</dd></div>
        <div><dt>格子定数 a (Å)</dt><dd>{{data.a.toFixed(5)}}</dd></div>
        <div><dt>スーパーセル</dt><dd>2 × 2 × 2 · 64</dd></div>
        <div><dt>q</dt><dd>Γ–X–W–K–Γ–L</dd></div>
      </dl>
      <p class="hint">Si・MgO の公開された変位と各原子に働く力のデータから求めた力定数を使用します。このモードでは参照構造を固定し、各波数で動力学行列を対角化します。電子状態モードの格子定数や汎関数は引き継ぎません。</p>
      <a :href="data.source" target="_blank" rel="noopener">PhononDB · {{material}} ↗</a>
    </section>
  </div>
  <section v-if="result" class="results">
    <div class="bar"><h2>計算結果</h2><span>{{material}} · {{5*steps+1}} q · {{n}}³ ({{result.irreducible}})</span></div>
    <Results>
    <template #views><div class="choices">
      <button class="action" :aria-pressed="kind==='phonon'" @click="kind='phonon'">フォノン分散</button>
      <button class="action" :aria-pressed="kind==='phdos'" @click="kind='phdos'">フォノンDOS</button>
      <button class="action" :aria-pressed="kind==='thermo'" @click="kind='thermo'">熱力学物性</button>
      <button class="action" :aria-pressed="kind==='born'" @click="kind='born'">分極・誘電率</button>
      <button class="action" :aria-pressed="kind==='structure'" @click="kind='structure'">原子構造</button>
    </div></template>
    <div v-if="kind==='phdos'||kind==='phonon'" class="choices">
      <label>DOS σ (THz)<select v-model="width"><option v-for="v in [.05,.1,.2,.3,.5,1]" :key="v" :value="v">{{v}}</option></select></label>
      <label>周波数の単位<select v-model="unit"><option v-for="(_,u) in units" :key="u">{{u}}</option></select></label>
    </div>
    <div v-if="kind==='thermo'">
      <div class="grid">
        <label>表示量<select v-model="quantity">
          <option value="cv">定積比熱 Cᵥ</option><option value="f">振動自由エネルギー F</option>
          <option value="s">振動エントロピー S</option><option value="u">振動内部エネルギー U</option>
        </select></label>
        <label>モルの基準<select v-model="basis">
          <option value="formula">化学式単位</option><option value="atom">原子</option><option value="cell">基本胞</option>
        </select></label>
      </div>
      <p class="hint" v-if="quantity==='cv'">橙の破線は高温極限です。</p>
      <p class="hint" v-else>F と U は零点振動エネルギーを含みます。</p>
    </div>
    <template v-if="kind==='born'">
      <p class="hint">収録した Born 有効電荷と高周波比誘電率から、静電場に対する線形応答を求めます。分散図の設定にかかわらず、LO 振動数には長距離補正を含めます。</p>
      <div class="values">
        <div v-for="(s,i) in data.symbols" :key="i"><b>Z* · {{s}} ({{i+1}})</b><strong>{{data.charge[i].toFixed(4)}}</strong><small>e</small></div>
        <div v-for="k in ['to','lo']" :key="k"><b>Γ · {{k.toUpperCase()}}</b><strong>{{response[k].toFixed(3)}}</strong><small>THz</small></div>
        <div v-for="[k,s] in [['high','ε∞'],['ionic','Δεᵢ'],['epsilon','εᵣ(0)'],['chi','χ']]" :key="k"><b>{{s}}</b><strong>{{response[k].toFixed(4)}}</strong></div>
      </div>
      <p>α = {{response.alpha.toExponential(4)}} C·m²/V <span>（基本胞あたり・巨視的電場基準）</span></p>
      <p v-if="material==='Si'" class="hint">Si は Born 有効電荷がゼロです。格子の寄与がなく、全分極と電子分極が重なります。</p>
    </template>
    <Plot v-if="kind!=='structure'" ref="figure" :kind="kind" :r="spectrum" :title="title" :graph="graph" :side="kind==='phonon'?densityGraph:null"/>
    <Structure v-else ref="figure" :p="result.p"/>
    <template v-if="kind==='born'">
      <label class="temperature">E = {{field}} MV/m<input type="range" v-model.number="field" min="-100" max="100"></label>
      <div class="values">
        <div v-for="[k,s,color] in components" :key="k">
          <b :style="{color}">{{s}}</b>
          <strong>{{(1000*response.rows[field+100][k]).toFixed(4)}}</strong><small>mC/m²</small>
        </div>
      </div>
      <p class="hint">P は全分極、Pₑ は電子分極、Pᵢ はイオン分極です。χ は電気感受率、Δεᵢ は比誘電率の格子寄与です。</p>
    </template>
    <template v-if="kind==='thermo'">
      <label class="temperature">T = {{temperature}} K<input type="range" v-model.number="temperature" :min="lo" :max="hi" step="1"></label>
      <div class="values">
        <div v-for="k in ['cv','f','s','u','zpe']" :key="k">
          <b>{{names[k]}}</b>
          <strong>{{(readout[k]/divisor).toFixed(3)}}</strong>
          <small>{{thermalUnits[k]}}</small>
        </div>
      </div>
      <p class="hint">基本胞は原子2個です。Si では化学式単位と原子が同じ基準です。低温では波数格子を細かくして結果の変化を確認してください。</p>
    </template>
    <p v-if="kind==='phdos'" class="hint">DOS の面積は基本胞あたりのモード数に対応します。表示用の幅 σ は熱物性に影響しません。</p>
    <p v-if="kind==='phonon'" class="hint">各波数で低い順に6本を表示します。青は下位3本、橙は上位3本です。負の値は虚振動数を示します。</p>
    <div v-if="kind==='phonon'" class="scroll"><table>
      <caption>ν ({{unit}})</caption>
      <thead><tr><th>q</th><th v-for="i in 6" :key="i">ν{{i}}</th></tr></thead>
      <tbody><tr v-for="x in special" :key="x.distance"><th>{{x.label}}</th><td v-for="(f,i) in x.frequencies" :key="i">{{(f*units[unit]).toFixed(3)}}</td></tr></tbody>
    </table></div>
    <template #save>
    <div class="choices">
      <button class="action" @click="figure.save()">表示図 PNG</button>
      <button class="action" @click="saveDielectric">分極・誘電率 CSV</button>
      <button class="action" @click="csv">フォノン CSV</button>
      <button class="action" @click="saveThermal(true)">フォノンDOS CSV</button>
      <button class="action" @click="saveThermal(false)">熱物性 CSV</button>
    </div></template>
    </Results>
  </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
label select,label input{margin-top:4px}
.run,.choices{margin:16px 0}
.run{width:100%;padding:10px;font-size:15px}
.run,.action[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
a{display:inline-block;margin-top:10px;color:var(--accent)}
.results{margin-top:20px;border:1px solid var(--line);border-radius:14px;padding:clamp(10px,2vw,24px)}
.choices{display:flex;gap:8px;flex-wrap:wrap}
.scroll{overflow:auto}
.values{display:grid;grid-template-columns:repeat(auto-fit,minmax(124px,1fr));gap:8px}
.values div{display:grid;padding:10px;border-radius:10px;background:var(--vp-c-bg-soft);font-variant-numeric:tabular-nums}
.values strong{font-size:20px;color:var(--accent)}
.values small{color:var(--muted)}
.temperature{display:flex;align-items:center;gap:16px;white-space:nowrap}
.temperature input{min-width:0;accent-color:var(--accent);padding:0}
table{width:100%;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:14px}
caption{text-align:left;font-weight:600}
td,th{padding:8px;border-bottom:1px solid var(--line)}
@media(max-width:560px){
 table{font-size:clamp(10px,3.05vw,13px);letter-spacing:-.02em}
 td,th{padding:6px 2px}
}
</style>
