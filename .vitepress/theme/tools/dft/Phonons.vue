<script setup>
import {downloadResult} from '../../measure.mjs'
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import Archive from './Archive.vue'
import {computed,ref,shallowRef,watch,onBeforeUnmount,onMounted} from 'vue'
import {datasets,units,dielectric,routes} from './phonons.mjs'
import {R,thermalAt,phononDOS} from './thermal.mjs'
import Results from './Results.vue'
import Plot from './Plot.vue'
import Structure from './Structure.vue'
import InputStructure from './InputStructure.vue'

const props=defineProps({initial:String,en:Boolean,relaxed:Object})
const material=ref(typeof window!=='undefined'&&new URLSearchParams(location.search).get('mode')==='gst'?'Ge2Sb2Te5':datasets[props.initial]?props.initial:'Si')
const gst=computed(()=>material.value==='Ge2Sb2Te5')
const large=computed(()=>!!routes[material.value])
const info={
  HfO2:{mass:[178.49,15.9994],symbols:['Hf','O'],a:5.204671,formula:4,source:'https://mdr.nims.go.jp/datasets/2a7adb0e-fbb2-4c58-9a88-1a1208d84044?locale=en'},
  Ge2Sb2Te5:{mass:[72.64,121.76,127.6],symbols:['Ge','Sb','Te'],a:6.02,formula:1,source:'https://github.com/ACEsuit/mace-foundations'}
}
const relaxedA=ref(null)
const data=computed(()=>{
 const base=info[material.value]||datasets[material.value]
 return relaxedA.value==null?base:{...base,a:relaxedA.value}
})
const reference=shallowRef(null),previewFailed=ref(false)
watch([material,relaxedA],async ([id,a],_,onCleanup)=>{
  let stale=false
  onCleanup(()=>{stale=true})
  reference.value=null;previewFailed.value=false
  try{
    const cell=id==='HfO2'?(await import('./ifc/HfO2.json')).default:
      id==='Ge2Sb2Te5'?(await import('./ifc/Ge2Sb2Te5.json')).default:datasets[id]
    if(!stale)reference.value={material:id,a:a??cell.a,structure:cell.structure}
  }catch{if(!stale)previewFailed.value=true}
},{immediate:true})
function reuse(){
 material.value=props.relaxed.material
 restore()
 relaxedA.value=props.relaxed.a
}
const count=computed(()=>gst.value?9:large.value?12:2)
const branches=computed(()=>3*count.value)
const massKeys=()=>mass.value.map((_,i)=>'m'+(i+1)+'_'+data.value.symbols[i]+'_u')
const steps=ref(32),unit=ref('THz'),nac=ref(true),mass=ref([...data.value.mass])
const result=shallowRef(null),figure=ref(),kind=ref('phonon')
const valid=computed(()=>Number.isInteger(steps.value)&&steps.value>=2&&steps.value<=100&&mass.value.every(x=>x>=1&&x<=300))
const spectrum=computed(()=>({...result.value,unit:unit.value,scale:units[unit.value]}))
const special=computed(()=>result.value.dispersion.filter(x=>x.label))
const n=ref(large.value?8:16),lo=ref(0),hi=ref(1500),step=ref(10),busy=ref(false),error=ref('')
const temperature=ref(300),basis=ref('formula'),quantity=ref('cv'),width=ref(.2)
const meshValid=computed(()=>[lo.value,hi.value,step.value].every(Number.isInteger)&&lo.value>=0&&hi.value>lo.value&&hi.value<=3000&&step.value>0&&(hi.value-lo.value)/step.value<=600)
const divisor=computed(()=>basis.value==='atom'?count.value:basis.value==='formula'?(data.value.formula||(material.value==='Si'?2:1)):1)
const readout=computed(()=>thermalAt(result.value.modes,temperature.value))
const thermalUnits={cv:'J/(mol K)',s:'J/(mol K)',f:'kJ/mol',u:'kJ/mol',zpe:'kJ/mol'}
const names={cv:'Cᵥ',f:'Fᵥᵢᵦ',s:'Sᵥᵢᵦ',u:'Uᵥᵢᵦ',zpe:'ZPE'}
const dos=computed(()=>phononDOS(result.value.modes,width.value,units[unit.value]))
const densityGraph=computed(()=>({tracks:[{points:dos.value,color:'#159985'}],xlabel:'ν ('+unit.value+')',ylabel:'DOS (1/'+unit.value+')'}))
const field=ref(10),response=computed(()=>dielectric(data.value,mass.value))
const components=[['total','P','#7850d4'],['electronic','Pₑ','#1682c4'],['ionic','Pᵢ','#d97723']]
const graph=computed(()=>graphFor(kind.value,quantity.value))
function graphFor(k,q){
  if(k==='born')return {
    xlabel:'E (MV/m)',ylabel:'P (mC/m²)',vertical:true,reference:0,
    tracks:components.map(([id,name,color])=>({name,color,dashed:id==='electronic',
      points:response.value.rows.map(x=>[x.field,1000*x[id]])}))
  }
  if(k==='phdos')return densityGraph.value
  if(k!=='thermo')return null
  const d=divisor.value
  const tracks=[{points:result.value.rows.map(row=>[row.T,row[q]/d]),color:'#3986e6'}]
  if(q==='cv')tracks.push({points:[[lo.value,branches.value*R/d],[hi.value,branches.value*R/d]],dashed:true,color:'#da8045',name:'Dulong–Petit'})
  return {tracks,xlabel:'T (K)',ylabel:names[q]+' · '+thermalUnits[q]}
}
const title=computed(()=>titleFor(kind.value,quantity.value))
function titleFor(k,q){
  if(k==='born')return material.value+' · P = ε₀ χ E · χ = '+response.value.chi.toFixed(4)
  const label=k==='phdos'?'Phonon DOS':k==='thermo'?names[q]+' · '+basis.value:(props.en?'Phonons':'フォノン分散')
  return material.value+' · '+label
}
let worker
function stop(){meter.end();
  worker?.terminate();worker=null;busy.value=false
}
function clear(){stop();result.value=null;error.value=''}
function restore(){
  relaxedA.value=null
  mass.value=[...data.value.mass];nac.value=!gst.value;field.value=10;clear()
}
function reset(){
  material.value='Si';steps.value=32;unit.value='THz';n.value=16
  lo.value=0;hi.value=1500;step.value=10;basis.value='formula';width.value=.2;quantity.value='cv'
  restore()
}
function calculate(){
  if(!valid.value||(!gst.value&&!meshValid.value)||busy.value)return
  clear();busy.value=true
  const fail=reason=>{meter.end('error');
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
      meter.end('complete');
      stop()
      temperature.value=Math.min(hi.value,Math.max(lo.value,300))
      result.value=data.result
      kind.value='phonon'
    }
    meter.start();w.postMessage({relaxedA:relaxedA.value,material:material.value,speciesMass:large.value?Object.fromEntries(data.value.symbols.map((el,i)=>[el,mass.value[i]])):null,mass:[...mass.value],nac:nac.value,steps:steps.value,n:n.value,lo:gst.value?0:lo.value,hi:gst.value?1500:hi.value,step:gst.value?10:step.value})
  }catch{fail()}
}
onMounted(()=>window.addEventListener('pagehide',stop))
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
function saveRows(name,rows){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
  a.download=material.value+'-'+name+'.csv';downloadResult(a);setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function saveThermal(density,output=saveRows){
  const head=['material','a_A',...massKeys(),'NAC','q_divisions']
  const params=[material.value,data.value.a,...mass.value,material.value!=='Si'&&nac.value,n.value]
  if(density){
    output('phonon-DOS',[[...head,'sigma_THz','frequency_'+unit.value,'DOS_per_cell_per_'+unit.value],
      ...dos.value.map(x=>[...params,width.value,...x])])
    return
  }
  output('thermodynamics',[[...head,'molar_basis','T_K','ZPE_kJ_mol','F_kJ_mol','U_kJ_mol','S_J_mol_K','Cv_J_mol_K'],
    ...result.value.rows.map(row=>[...params,basis.value,row.T,...['zpe','f','u','s','cv'].map(k=>row[k]/divisor.value)])])
}
function saveDielectric(output=saveRows){
  const d=response.value
  const head=['material','volume_A3','atom1','Z1_e','atom2','Z2_e','m1_u','m2_u','TO_THz','LO_THz','epsilon_inf','ionic_delta_epsilon','epsilon_static','chi','alpha_cell_C_m2_V','E_MV_m','P_e_C_m2','P_ion_C_m2','P_total_C_m2']
  const prefix=[material.value,d.volume,...data.value.symbols.flatMap((s,i)=>[s,data.value.charge[i]]),...mass.value,d.to,d.lo,d.high,d.ionic,d.epsilon,d.chi,d.alpha]
  output('dielectric',[head,...d.rows.map(x=>[...prefix,x.field,x.electronic,x.ionic,x.total])])
}
function csv(output=saveRows){
  const {p,dispersion}=result.value
  const header=['material','a_A',...massKeys(),'NAC','distance_2pi_a','label','q1','q2','q3',...Array.from({length:branches.value},(_,i)=>'nu'+(i+1)+'_'+unit.value)]
  output('phonon',[header,...dispersion.map(x=>[p.material,p.a,...mass.value,material.value!=='Si'&&nac.value,x.distance,x.label,...x.k,...x.frequencies.map(f=>f*units[unit.value])])])
}
async function bundle({add,figure}){
  const r=spectrum.value
  const files=[],out=(name,rows)=>files.push([name+'.csv',rows])
  csv(out);saveThermal(true,out)
  if(r.rows)saveThermal(false,out)
  if(!large.value)saveDielectric(out)
  const kinds=['phonon','phdos',...(large.value?[]:['born']),...(r.rows?Object.keys(names):[])]
  const plots=kinds.map(q=>{
    const kind=Object.hasOwn(names,q)?'thermo':q
    return {r,kind,title:titleFor(kind,q),graph:graphFor(kind,q),side:kind==='phonon'?densityGraph.value:null}
  })
  await add('conditions.json',JSON.stringify({parameters:r.p,masses_u:mass.value,unit:unit.value,
    NAC:material.value!=='Si'&&nac.value,steps:steps.value,qMesh:n.value,sigma_THz:width.value,
    temperature_K:[lo.value,hi.value,step.value],basis:basis.value},null,2))
  for(const file of files)await add(...file)
  for(const [i,item] of plots.entries())await figure(kinds[i],Plot,item)
  await figure('structure',Structure,{p:r.p})
}
defineExpose({reset})
</script>
<template>
  <div class="workbench">
    <section class="editor">
      <div class="bar"><h2>フォノン分散</h2><button class="action" @click="restore">質量と補正を戻す</button></div>
      <div v-if="relaxed&&['Si','MgO'].includes(relaxed.material)">
        <button class="action" :disabled="busy" @click="reuse">緩和構造を使う</button>
        {{relaxed.material}} · a₀ = {{relaxed.a.toFixed(6)}} Å
        <p class="hint">格子定数を構造表示・体積・長距離補正に反映します。力定数は参照値のままで、ひずみによる短距離力の変化は含みません。</p>
      </div>
      <div class="grid">
        <label>材料・結晶構造<select v-model="material" @change="n=large?8:16;restore()">
          <option value="Si">Si · diamond</option><option value="MgO">MgO · rock salt</option>
          <option value="HfO2">HfO₂ · Pca2₁</option>
          <option value="Ge2Sb2Te5">Ge₂Sb₂Te₅ · fcc / MACE</option>
        </select></label>
        <a class="action" v-if="gst" href="/tools/local-structure">結晶化過程の局所構造解析</a>
        <label>対称点間の分割数<input type="number" v-model.number="steps" min="2" max="100" @input="clear"></label>
        <label>波数格子<select v-model="n" @change="clear"><option v-for="v in (large?[4,6,8,10,12]:[8,12,16,24,32,48])" :value="v" :key="v">{{v}} × {{v}} × {{v}}</option></select></label>
        <label>周波数の単位<select v-model="unit"><option v-for="(_,u) in units" :key="u">{{u}}</option></select></label>
      </div>
      <details class="fold"><summary>原子質量と補正<small>{{data.symbols.join(' · ')}}　質量 (u)</small></summary>
       <div class="grid">
        <label v-for="(el,i) in data.symbols" :key="material+i">{{el}} {{large?'':'('+(i+1)+')'}} · u<input type="number" min="1" max="300" step="any" v-model.number="mass[i]" @input="clear"></label>
        <label v-if="material!=='Si'&&!gst">LO–TO 分裂<select v-model="nac" @change="clear"><option :value="true">ON · Wang</option><option :value="false">OFF</option></select></label>
       </div>
      <p class="hint" v-if="large">質量は元素ごとに指定します。単位は u です。</p>
      <p class="hint" v-else>基本胞の各原子の質量を u 単位で指定します。Si の同位体を比較するときは両方の値を変更してください。</p>
      </details>
      <details v-if="!gst" class="fold"><summary>熱力学物性の温度範囲<small>{{lo}} ～ {{hi}} K · {{step}} K 刻み</small></summary>
       <div class="grid">
        <template v-if="!gst"><label>開始温度 (K)<input type="number" v-model.number="lo" min="0" max="2999" @input="clear"></label>
        <label>終了温度 (K)<input type="number" v-model.number="hi" min="1" max="3000" @input="clear"></label>
        <label>温度刻み (K)<input type="number" v-model.number="step" min="1" @input="clear"></label></template>
       </div>
      </details>
      <p v-if="!valid" class="problem">分割数は 2〜100 の整数、質量は 1〜300 u で指定してください。</p>
      <p v-if="!gst&&!meshValid" class="problem">温度は 0〜3000 K の昇順、刻みは正の整数、区間数は600以下にしてください。</p>
      <p v-if="error" class="problem" role="alert">{{error}}</p>
      <button data-bs-run v-if="!busy" class="action run" :disabled="!valid||(!gst&&!meshValid)" @click="calculate">計算開始</button>
      <template v-else><span role="status">波数格子を計算中</span><button class="action run" @click="stop">停止</button></template>
    </section>
    <section class="answers">
      <p v-if="initial==='Custom'" class="hint">フォノン分散には選択した物質の参照構造と力定数を使います。読み込んだ構造は構造緩和・電子状態で使えます。</p>
      <InputStructure v-if="reference" :key="material" :p="reference" reference/>
      <p v-else-if="previewFailed" class="hint">参照構造を表示できませんでした。</p>
      <div class="bar"><h2>力定数と参照構造</h2></div>
      <template v-if="large">
        <dl>
          <div><dt>{{gst?'MACE-MP-0 · small':'PhononDB · 685097'}}</dt><dd>{{material}} · {{count}} atoms · {{branches}} modes</dd></div>
          <div><dt>{{gst?'a₀ (Å)':'a, b, c (Å)'}}</dt><dd>{{gst?'6.02':'5.20467, 4.99835, 5.02073'}}</dd></div>
          <div><dt>スーパーセル</dt><dd>{{gst?'2 × 2 × 2 · 72':'2 × 3 × 2 · 144'}}</dd></div>
          <div><dt>q</dt><dd>{{routes[material].map(x=>x[0]).join('–')}}</dd></div>
        </dl>
        <template v-if="gst">
          <p class="hint">岩塩型の陽イオンサイトに Ge 2、Sb 2、空孔 1 を規則配置し、格子を固定して内部座標を緩和しました。機械学習ポテンシャルによる一配置の例です。無秩序な fcc 相の平均を表すものではありません。</p>
          <p class="hint">緩和後の基本胞の逆格子座標で経路を指定します。</p>
          <small>2q · A (100), B (110), C (111), D (001)</small>
        </template>
        <p v-else class="hint">斜方晶の極性相です。Born 有効電荷と誘電率のテンソルを用います。Γ 点の極限は経路の始点で a 軸、終点で c 軸方向です。</p>
        <a :href="data.source" target="_blank" rel="noopener">{{gst?'MACE-MP-0':'A. Togo · NIMS · CC BY 4.0'}} ↗</a>
      </template>
      <template v-else><dl><div><dt>PhononDB · PBEsol</dt><dd>{{material}}</dd></div>
        <div><dt>格子定数 a (Å)</dt><dd>{{data.a.toFixed(5)}}</dd></div>
        <div><dt>スーパーセル</dt><dd>2 × 2 × 2 · 64</dd></div>
        <div><dt>q</dt><dd>Γ–X–W–K–Γ–L</dd></div>
      </dl>
      <p class="hint">Si・MgO の公開された変位と各原子に働く力のデータから求めた力定数を使用します。このモードでは参照構造を固定し、各波数で動力学行列を対角化します。電子状態モードの格子定数や汎関数は引き継ぎません。</p>
      <a :href="data.source" target="_blank" rel="noopener">PhononDB · {{material}} ↗</a></template>
    </section>
  </div>
  <section v-if="result" class="results">
    <div class="bar"><h2>計算結果</h2><span>{{material}} · {{result.dispersion.length}} q · {{n}}³ ({{result.irreducible}})</span></div>
    <p v-if="!result.rows" class="hint">虚振動を負の周波数で示します。この配置では調和近似の安定条件を満たさないため、熱物性の計算を省きます。</p>
    <p v-else-if="result.softPath" class="hint">分散経路上に虚振動があります。熱物性は正の振動数のみを含む別の波数格子での参考値です。安定性の判断には力定数と波数格子の収束確認が必要です。</p>
    <Results>
    <template #views><div class="choices">
      <button class="action" :aria-pressed="kind==='phonon'" @click="kind='phonon'">フォノン分散</button>
      <button class="action" :aria-pressed="kind==='phdos'" @click="kind='phdos'">フォノンDOS</button>
      <button v-if="result.rows" class="action" :aria-pressed="kind==='thermo'" @click="kind='thermo'">熱力学物性</button>
      <button v-if="!large" class="action" :aria-pressed="kind==='born'" @click="kind='born'">分極・誘電率</button>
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
      <p class="hint" v-if="material==='HfO2'">HfO₂ の基本胞は化学式単位を4個含みます。</p>
      <p class="hint" v-else>基本胞は原子2個です。Si では化学式単位と原子が同じ基準です。低温では波数格子を細かくして結果の変化を確認してください。</p>
    </template>
    <p v-if="kind==='phdos'" class="hint">DOS の面積は基本胞あたりのモード数に対応します。表示用の幅 σ は熱物性に影響しません。</p>
    <p v-if="kind==='phonon'" class="hint">青は各波数で低い順に3本、橙は残りの分枝です。負の値は虚振動数を示します。</p>
    <div v-if="kind==='phonon'" class="scroll"><table>
      <caption>ν ({{unit}})</caption>
      <thead><tr><th>q</th><th v-for="i in branches" :key="i">ν{{i}}</th></tr></thead>
      <tbody><tr v-for="x in special" :key="x.distance"><th>{{x.label}}</th><td v-for="(f,i) in x.frequencies" :key="i">{{(f*units[unit]).toFixed(3)}}</td></tr></tbody>
    </table></div>
    <template #save>
    <div class="choices">
      <Archive :name="'Phonons-'+material" :collect="bundle"/>
      <button class="action" @click="figure.save()">表示図 PNG</button>
      <button data-bs-export v-if="!large" class="action" @click="saveDielectric()">分極・誘電率 CSV</button>
      <button class="action" @click="csv()">フォノン CSV</button>
      <button data-bs-export class="action" @click="saveThermal(true)">フォノンDOS CSV</button>
      <button data-bs-export v-if="result.rows" class="action" @click="saveThermal(false)">熱物性 CSV</button>
    </div></template>
    </Results>
  </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../simulation-ui.css"></style>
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
