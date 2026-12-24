<script setup>
import {computed,ref,reactive,shallowRef,watch,onBeforeUnmount} from 'vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile,canvasPng} from '../simulation-files.mjs'
import {examples} from './examples.mjs'
import {interpolate,poscar} from './images.mjs'
import {defaults,setup} from './band.mjs'
import {sourceCell} from '../dft/import.mjs'
import {referenceEV} from '../dft/scf.mjs'
import {cart,norm,sub} from '../../../../src/public/tools/crystal/cell.mjs'
import Structure from '../dft/Structure.vue'
import Plot from '../dft/Plot.vue'
import PathPlot from '../PathPlot.vue'
import {download} from '../path-export.mjs'

const emit=defineEmits(['busy'])
const sample=ref(0),texts=ref([...examples[0].texts]),count=ref(8),mode=ref('linear')
const options=reactive({...defaults}),index=ref(0),metric=ref('energy'),kind=ref('total')
const running=ref(false),reason=ref(''),error=ref(''),active=ref(0),progress=ref(null)
const current=shallowRef(null),rows=ref([]),histories=ref([]),round=ref(0),curve=ref([])
const format=x=>Number.isFinite(x)?x.toFixed(6):'—'
const messages={
  format:'CIF または元素名付き POSCAR の形式を確認してください。',
  species:'POSCAR に元素名の行を追加してください。',occupancy:'部分占有は扱えません。規則配置を入力してください。',
  size:'1 ファイル 1 MB、対称操作で展開後 24 原子までです。',
  shape:'格子形状・体積または原子間距離を確認してください。0.65 Å 未満の原子対は扱えません。',
  pair:'両端の元素と元素ごとの原子数をそろえてください。',identical:'両端が周期境界を考慮すると同一です。',
  hand:'両端の軸の対応と右手系・左手系をそろえてください。',count:'点数は 3 ～ 31 の整数です。',
  variable:'NEB では格子を初状態または終状態に固定してください。',
  settings:'DFT または経路緩和の条件が範囲外です。',moment:'初期磁気モーメントの絶対値は価電子数未満にしてください。',
  memory:'推定メモリが 300 MB を超えるか FFT 格子が上限を超えます。カットオフや k 点分割を下げてください。',
  basis:'平面波が不足しています。カットオフを上げてください。',numeric:'SCF が不安定です。混合率などを調整してください。',
  unstable:'経路の接線または力を計算できません。原子の対応を確認してください。',
  wasm:'DFT の計算エンジンを読み込めませんでした。',file:'ファイルを読み込めませんでした。'
}
const message=code=>code.startsWith('element:')?'擬ポテンシャルがない元素　'+code.slice(8):messages[code]||code
const statuses={scan:'全点で SCF 収束',converged:'経路収束',limit:'経路未収束 · 反復上限',scf:'SCF 未収束 · 条件を見直してください。',stop:'計算を中止しました。'}
const path=computed(()=>{
  try{return interpolate(texts.value,count.value,mode.value)}
  catch(e){return {error:message(e.message)}}
})
const budget=computed(()=>{
  if(path.value.error)return {}
  try{return setup(path.value.images,options)}
  catch(e){return {error:message(e.message)}}
})
const images=computed(()=>current.value||path.value.images||[])
const image=computed(()=>images.value[index.value])
const preview=computed(()=>image.value&&{...sourceCell(image.value),xc:options.xc})
const displacements=computed(()=>{
  const origin=images.value[0],to=image.value
  return to.atoms.map(({s,p},i)=>{
    const dr=sub(cart(to.base,p),cart(origin.base,origin.atoms[i].p))
    return [s+(i+1),...dr,norm(dr)]
  })
})
const recommended=computed(()=>preview.value&&referenceEV(preview.value))
const history=computed(()=>histories.value[running.value?active.value:index.value]||[])
const last=computed(()=>history.value.at(-1))
const complete=computed(()=>rows.value.length>0&&rows.value.every(r=>r?.converged))
const values=computed(()=>rows.value.map(r=>r?.converged?r.step[metric.value]:null))
const initial=shallowRef(null)
const legend=[{color:'#cf8835',label:'直線補間'},{color:'#12858e',label:'現在の経路'}]
const profile=computed(()=>{
  const series=[]
  if(values.value[0]==null)return series
  if(initial.value)series.push({...legend[0],data:initial.value.map((r,i)=>[i+1,r[metric.value]-values.value[0]])})
  values.value.forEach((v,i)=>{
    if(v==null)return
    if(!i||values.value[i-1]==null)series.push({...legend[1],data:[],dots:true})
    series.at(-1).data.push([i+1,v-values.value[0]])
  })
  return series
})
const maximum=computed(()=>Math.max(...values.value))
const peak=computed(()=>values.value.indexOf(maximum.value))
const moving=computed(()=>options.method!=='scan')
const limit=computed(()=>curve.value.at(-1))
let worker
function clear(){
  initial.value=null;current.value=null;reason.value='';error.value='';round.value=0
  progress.value=null;rows.value=[];histories.value=[];curve.value=[]
}
watch([texts,count,mode],()=>{index.value=0;clear()},{deep:true,flush:'sync'})
watch(options,clear,{flush:'sync'})
watch(moving,on=>{metric.value=on?'free':'energy'})
function choose(i){
  sample.value=i
  texts.value=i<0?['','']:[...examples[i].texts]
  mode.value='linear'
  options.method='scan'
}
async function read(e,i){
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>1000000)throw Error('size')
    const text=await file.text()
    if(!running.value){sample.value=-1;texts.value[i]=text}
  }catch(e){error.value=message(e.message==='size'?'size':'file')}
}
function stop(status='stop'){
  worker?.terminate();worker=null;running.value=false;emit('busy',false);reason.value=status
}
onBeforeUnmount(()=>worker?.terminate())
function fail(code){stop('');error.value=message(code)}
function start(){
  if(running.value||path.value.error||budget.value.error)return
  clear();running.value=true;emit('busy',true)
  active.value=0;index.value=0
  try{
    const w=new Worker(new URL('./band.worker.mjs',import.meta.url),{type:'module'})
    worker=w
    w.onerror=()=>{if(worker===w)fail('wasm')}
    w.onmessage=({data:d})=>{
      if(worker!==w)return
      if(d.stage==='round'){
        if(d.iter===1)initial.value=rows.value.map(r=>r.step)
        current.value=d.images;round.value=d.iter;rows.value=d.rows
        histories.value=d.rows.map((r,j)=>r?histories.value[j]:[])
      }else if(d.stage==='start'){
        active.value=index.value=d.i;progress.value=null
      }else if(d.stage==='scf')progress.value=d
      else if(d.stage==='iteration')histories.value[active.value].push(d.step)
      else if(d.stage==='row')rows.value[d.i]=d.row
      else if(d.stage==='residual')curve.value.push(d)
      else if(d.stage==='error')fail(d.code)
      else if(d.stage==='end'){
        stop(d.reason)
        if(complete.value)index.value=peak.value
        else index.value=rows.value.findIndex(r=>!r?.converged)
      }
    }
    w.postMessage({images:path.value.images,options:{...options}})
  }catch{fail('wasm')}
}
const label=i=>'image-'+String(i+1).padStart(2,'0')
function pathTable(){
  const diff=(r,key)=>r?.converged&&rows.value[0]?.converged?r.step[key]-rows.value[0].step[key]:''
  return [['image','round','status','E_eV','F_eV','deltaE_eV','deltaF_eV','SCF','residual','linear_E_eV','linear_F_eV'],
    ...rows.value.map((r,i)=>[i+1,round.value,r?(r.converged?'converged':'unconverged'):'pending',
      r?.step.energy,r?.step.free,diff(r,'energy'),diff(r,'free'),r?.step.it,r?.step.residual,
      initial.value?.[i].energy,initial.value?.[i].free])]
}
const structure=ref(null),pathPlot=ref(null),relaxPlot=ref(null)
const files=computed(()=>{
  const items=images.value.map((x,i)=>file(label(i)+'/POSCAR','',()=>poscar(x,label(i))))
  items.push(jsonFile('path.json','条件・履歴 JSON',()=>({mode:mode.value,options,round:round.value,
    status:running.value?'running':reason.value||'input',image:index.value+1,metric:metric.value,
    rows:rows.value,linear:initial.value,scf:histories.value,relaxation:curve.value})),
    file(label(index.value)+'.png','選択構造 PNG',()=>canvasPng(structure.value.$el.querySelector('canvas'))))
  if(rows.value.length)items.push(file('path.csv','各点のエネルギー CSV',pathTable))
  if(histories.value.some(h=>h?.length))items.push(file('scf.csv','SCF 履歴 CSV',()=>[
    ['image','iteration','E_eV','F_eV','delta_eV','residual'],
    ...histories.value.flatMap((h,i)=>(h||[]).map(s=>[i+1,s.it,s.energy,s.free,s.delta,s.residual]))]))
  if(profile.value.length)items.push(plotFile('path.png','経路 PNG',()=>pathPlot.value.$el,
    metric.value==='energy'?'全エネルギー差':'自由エネルギー差',initial.value?legend:[]))
  if(curve.value.length)items.push(file('relaxation.csv','経路緩和 CSV',()=>[
    ['iteration','max_force_eV_A','climbing'],...curve.value.map(s=>[s.iter,s.residual,s.climb])]))
  if(curve.value.length>1)items.push(plotFile('relaxation.png','経路緩和 PNG',()=>relaxPlot.value.$el,'最大力の推移'))
  return items
})
</script>
<template>
 <div class="lab crystal-path">
  <div class="workbench">
   <section class="editor">
    <fieldset :disabled="running">
     <h2>1　初状態と終状態</h2>
     <label>例題・手入力
      <select :value="sample" @change="choose(Number($event.target.value))">
       <option v-for="(ex,i) in examples" :key="i" :value="i">{{ex.name}}</option>
       <option value="-1">手入力 · CIF / POSCAR</option>
      </select>
     </label>
     <p v-if="sample>=0">{{examples[sample].note}}</p>
     <details :open="sample===-1">
      <summary>構造を入力・編集 · CIF / POSCAR</summary>
      <p class="minor">対称操作で展開後、同じ元素の出現順に対応付けます。セルの原点・軸と原子順を合わせてください。最大 24 原子、部分占有不可。</p>
      <div v-for="(name,i) in ['初状態','終状態']" :key="i">
       <label>{{name}}<input type="file" @change="read($event,i)"></label>
       <textarea v-model="texts[i]" :aria-label="name+' CIF / POSCAR'" spellcheck="false" rows="6" placeholder="CIF / POSCAR" @input="sample=-1"/>
      </div>
     </details>
     <div class="controls">
      <label>点数（両端含む）<input v-model.number="count" type="number" min="3" max="31"></label>
      <label>格子<select v-model="mode"><option value="linear">線形補間</option><option value="initial">初状態に固定</option><option value="final">終状態に固定</option></select></label>
     </div>
     <p v-if="path.images&&!path.same" class="minor">{{path.variable?'格子ベクトルと分率座標を補間します。':'共通の格子に両端の分率座標を移します。入力した一方のセルが変わります。'}}</p>
     <h2>2　計算方法</h2>
     <label>経路の扱い<select v-model="options.method">
      <option value="scan">各点の全エネルギー · DFT</option>
      <option value="neb">NEB · 固定セル</option>
      <option value="ci">CI-NEB · 固定セル</option>
     </select></label>
     <div v-if="moving" class="controls">
      <label>ばね (eV/Å²)<input type="number" v-model.number="options.spring" min=".01" max="20" step=".1"></label>
      <label>最大力 (eV/Å)<input type="number" v-model.number="options.tol" min=".001" max="1" step=".01"></label>
      <label>最大更新回数<input type="number" v-model.number="options.steps" :min="options.method==='ci'?2:1" max="200"></label>
     </div>
     <p v-if="moving" class="minor">両端を固定し、全内部原子を緩和します。力と経路の最高点には自由エネルギー F を使います。</p>
     <div class="controls">
      <label>交換相関<select v-model="options.xc"><option>PBE</option><option>LDA</option></select></label>
      <label>k 点分割<select v-model="options.mesh"><option v-for="i in 8" :key="i" :value="i">{{i}} × {{i}} × {{i}}</option></select></label>
      <label>カットオフ (eV)<input type="number" v-model.number="options.ev" min="108.846" max="4000" step="any"></label>
      <label>SCF 最大反復数<input type="number" v-model.number="options.iterations" min="2" max="120"></label>
     </div>
     <details><summary>SCF 収束条件・スピン</summary>
      <div class="controls">
       <label>収束しきい値<select v-model="options.tolerance"><option v-for="i in [3,4,5,6]" :key="i" :value="10**(-i)">1e−{{i}}</option></select></label>
       <label>密度混合率<input type="number" v-model.number="options.mix" min=".05" max=".9" step=".01"></label>
       <label>占有幅 (eV)<input type="number" v-model.number="options.smear" min=".005" max="1" step=".005"></label>
       <label>空バンド数<input type="number" v-model.number="options.bands" min="2" max="12"></label>
       <label>スピン分極<select v-model="options.spin"><option :value="false">なし</option><option :value="true">あり</option></select></label>
       <label v-if="options.spin">初期値 (μB)<input type="number" v-model.number="options.moment" step=".1"></label>
      </div>
     </details>
    </fieldset>
    <p v-if="image&&options.ev<recommended" class="minor">試算用の低いカットオフです。DFT ページの目安は {{recommended}} eV です。k 点と併せて収束性を確認してください。</p>
    <p v-if="budget.limit" class="minor">最大 {{budget.limit}} 回の SCF · 推定 {{budget.memory}} MB / 点</p>
    <button v-if="!running" class="action run" :disabled="!!(path.error||budget.error)" @click="start">計算開始</button>
    <button v-else class="action" @click="stop()">計算中止</button>
    <p v-if="error||path.error||budget.error" class="problem" role="alert">{{error||path.error||budget.error}}</p>
   </section>
   <section class="answers">
    <template v-if="image">
     <div class="bar">
      <h2>{{running?'計算中':current?'計算結果':'生成した経路'}}</h2>
     </div>
     <div v-if="running||reason" class="strip" role="status">
      <b>{{running?'計算中':statuses[reason]}}</b>
      <span v-if="moving"> · 更新 {{round}} / {{options.steps}}</span>
      <span v-if="running"> · {{active+1}} / {{count}} 点</span>
      <div v-if="running&&progress">SCF {{progress.it}} / {{options.iterations}} · k{{options.spin?' × spin':''}} {{progress.index}} / {{progress.count}}</div>
      <div v-if="limit">{{limit.climb?'CI-NEB':'NEB'}} · {{limit.iter}} · 最大力 {{limit.residual.toExponential(3)}} eV/Å</div>
     </div>
     <div class="rail">
      <button v-for="(_,i) in images" :key="i" :aria-pressed="index===i" :class="{ok:rows[i]?.converged,bad:rows[i]&&!rows[i].converged}" @click="index=i">{{i+1}}</button>
     </div>
     <div class="row">
      <b>{{index===0?'初状態':index===count-1?'終状態':'中間構造'}}　{{index+1}} / {{count}}</b>
      <input type="range" v-model.number="index" min="0" :max="count-1" aria-label="構造を選択">
      <button class="action" @click="download(label(index)+'.vasp',poscar(image,label(index)))">POSCAR ↓</button>
     </div>
     <div v-if="running&&last" class="live">
      <div class="row"><b>点 {{active+1}} · SCF {{last.it}}</b><button class="action" @click="kind=kind==='total'?'residual':'total'">{{kind==='total'?'密度残差':'全エネルギー'}}</button></div>
      <Plot :kind="kind" :history="history" :title="kind==='total'?'全エネルギー':'密度残差'"/>
      <p>E = {{format(last.energy)}} eV · |ΔF| = {{last.delta?.toExponential(2)??'—'}} eV · R = {{last.residual.toExponential(2)}}</p>
     </div>
     <template v-if="rows.length">
      <div class="row"><button v-for="(name,k) in {energy:'全エネルギー E',free:'自由エネルギー F'}" :key="k" class="action" :aria-pressed="metric===k" @click="metric=k">{{name}}</button></div>
      <PathPlot ref="pathPlot" v-if="profile.length" :series="profile" :cursor="index+1" selectable xlabel="Image" :ylabel="metric==='energy'?'ΔE (eV/cell)':'ΔF (eV/cell)'" @pick="index=Math.min(count,Math.max(1,$event))-1"/>
      <div v-if="initial" class="row key"><span v-for="line in legend" :key="line.label"><i :style="{background:line.color}"/>{{line.label}}</span></div>
      <div v-if="complete" class="strip">
       最高点 {{peak+1}} · 始点から {{format(maximum-values[0])}} eV · 終点から {{format(maximum-values.at(-1))}} eV
       <div v-if="!peak||peak===count-1">最高点が端点です。内部の鞍点は確認できません。</div>
       <div v-else-if="reason!=='converged'">経路上の標本点での差です。鞍点は未確認です。</div>
      </div>
      <div class="scroll">
       <table><thead><tr><th>点</th><th>E (eV)</th><th>F (eV)</th><th>SCF</th></tr></thead>
        <tbody><tr v-for="(r,i) in rows" :key="i" :class="{chosen:index===i}"><td><button @click="index=i">{{i+1}}</button></td>
         <td>{{format(r?.step.energy)}}</td><td>{{format(r?.step.free)}}</td><td>{{r?(r.converged?r.step.it:'未収束'):'—'}}</td></tr></tbody>
       </table>
      </div>
     </template>
     <Structure ref="structure" compact :p="preview"/>
     <p class="minor">{{image.atoms.length}} 原子 · a, b, c = {{image.base.map(v=>norm(v).toFixed(4)).join(', ')}} Å</p>
     <details><summary>初状態からの原子変位（Å）</summary>
      <p v-if="path.variable" class="minor">格子の変形による変位も含みます。</p>
      <div class="scroll"><table>
       <thead><tr><th>原子</th><th>Δx</th><th>Δy</th><th>Δz</th><th>|Δr|</th></tr></thead>
       <tbody><tr v-for="[atom,...v] in displacements" :key="atom"><td>{{atom}}</td><td v-for="(x,i) in v" :key="i">{{x.toFixed(4)}}</td></tr></tbody>
      </table></div>
     </details>
     <details><summary>選択した構造の分率座標</summary><pre>{{poscar(image,label(index))}}</pre></details>
     <details v-if="!running&&last"><summary>点 {{index+1}} の SCF 履歴 · R = {{last.residual.toExponential(2)}}</summary>
      <Plot kind="total" :history="history" title="全エネルギー"/>
      <Plot kind="residual" :history="history" title="密度残差"/>
     </details>
     <details v-if="curve.length>1"><summary>経路緩和の履歴</summary>
      <PathPlot ref="relaxPlot" :series="[{color:'#12858e',dots:true,data:curve.map(r=>[r.iter,r.residual])}]" xlabel="Iteration" ylabel="Max force (eV/Å)"/>
     </details>
     <p class="minor">一括保存には各点の POSCAR と計算済みの履歴を含みます。</p>
     <SimulationFiles name="path" :items="files"/>
    </template>
    <p v-else>両端の構造を入力すると、中間構造を自動生成します。</p>
   </section>
  </div>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>
fieldset{border:0;padding:0;margin:0;min-width:0}
input[type=file]{padding:6px;font-size:13px}
textarea,pre{width:100%;border:1px solid var(--line);border-radius:8px;padding:8px;font:13px/1.6 monospace;overflow:auto;white-space:pre;background:var(--vp-c-bg)}
textarea{resize:vertical}
.lab .controls{margin:10px 0}
.controls label{min-width:0}
label input,label select{margin-top:4px}
.rail{display:grid;grid-template-columns:repeat(auto-fit,minmax(35px,1fr));gap:5px}
.rail button{font-size:14px;border-radius:7px;padding:6px 0;background:var(--vp-c-bg);border:1px solid var(--line);border-bottom-width:3px}
.rail .ok{border-bottom-color:#17997a}
.rail .bad{border-bottom-color:#df6543}
.live,.scroll{margin:12px 0}
.key{justify-content:center;font-size:13px}
.key i{display:inline-block;width:20px;height:3px;margin:0 6px 4px}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:13px}
td,th{padding:3px 6px;border-bottom:1px solid var(--line)}
td button{padding:2px 10px;color:var(--accent);font-weight:650}
.chosen{background:var(--vp-c-brand-soft)}
.run{font-size:16px;padding:9px 24px}
</style>
