<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {computed,ref,shallowRef,reactive,watch,onMounted,onBeforeUnmount} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Structure from '../dft/Structure.vue'
import {materials} from '../dft/crystal.mjs'
import {readStructure,sourceCell} from '../dft/import.mjs'
import {poscar} from '../neb/images.mjs'
import {loadFavorites,storageKey} from '../crystal-ai/favorites.mjs'
import {formula,subscript} from '../crystal-ai/analysis.mjs'
import {det} from '../../../../src/public/tools/crystal/cell.mjs'
import {download} from '../path-export.mjs'
import {example,names,check,paths,suggestedPath,route,analyze,csv} from './path.mjs'
import initial from './fe.json'
import ScfHistory from '../dft/ScfHistory.vue'
import Curve from './Curve.vue'

const sources=['物質例','ファイル','手入力','お気に入り']
const methods={local:'局所 d 軌道模型',force:'平面波 DFT ＋ SOC（磁気力定理）'}
const source=ref(0),key=ref('Fe'),raw=shallowRef(example('Fe')),title=ref(names.Fe)
const text=ref(''),parameters=ref(''),favorites=shallowRef([]),favorite=ref(-1),storageIssue=ref('')
const mode=ref('force'),count=ref(initial.count),model=ref('cubic'),soc=ref(initial.soc),index=ref(0)
const options=reactive({...initial.options})
const preset=ref('auto'),live=ref([]),showHistory=ref(false)
const latest=computed(()=>live.value.at(-1))
const energyChange=computed(()=>live.value.length>1?Math.abs(latest.value.energy-live.value.at(-2).energy):null)
const error=ref(''),busy=ref(false),status=ref(''),step=shallowRef(initial.step)
const cubicAxes=computed(()=>['Fe','Ni'].includes(key.value))
const preview=computed(()=>cubicAxes.value?{material:key.value,a:materials[key.value][1]}:raw.value&&sourceCell(raw.value))
const suggested=computed(()=>raw.value?suggestedPath(raw.value.base,cubicAxes.value):'axes')
const kind=computed(()=>preset.value==='auto'?suggested.value:preset.value)
const path=computed(()=>{
  if(!raw.value)return []
  try{return route(raw.value.base,count.value,kind.value,cubicAxes.value)}catch{return []}
})
const energies=shallowRef(initial.energies)
const result=computed(()=>energies.value&&path.value.length?analyze(path.value,energies.value,raw.value.base,model.value):null)
const selected=computed(()=>path.value[index.value])
const waypoints=computed(()=>path.value.filter(p=>p.label))
const point=computed(()=>result.value?.rows[index.value])
const fmt=x=>Number(x.toPrecision(6))
const direction=i=>path.value[i].label||path.value[i].angle.toFixed(2)+'°'
const minima=computed(()=>{
  const {rows,span}=result.value
  if(span<1e-5)return '差なし'
  const labels=rows.slice(0,-1).flatMap((p,i)=>p.delta<1e-5?[direction(i)]:[])
  return labels.slice(0,2).join(' · ')+(labels.length>2?' ほか':'')
})
const issues={memory:'メモリ上限を超えます。カットオフか k 点分割を下げてください。',basis:'平面波不足です。カットオフを上げてください。',
 size:'平面波 DFT は 24 原子までです。局所模型を選択してください。',numeric:'数値計算が不安定です。条件を見直してください。',
 shape:'格子形状または原子間距離を確認してください。',occupancy:'部分占有は扱えません。',format:'構造ファイルの形式を確認してください。'}
function message(code){
  return code.startsWith('element:')?'GTH 未対応元素　'+code.slice(8):issues[code]||code
}
let worker
function stop(){meter.end();
  worker?.terminate();worker=null;busy.value=false;status.value=''
}
function clear(){
  stop();error.value='';energies.value=null;step.value=null;index.value=0
  live.value=[];showHistory.value=false
}
watch([mode,count,soc,options,preset],clear,{flush:'sync'})
function use(data,name,id=''){
  clear();raw.value=null;key.value=id;preset.value='auto'
  if(!data)return
  try{
    raw.value=check(data);title.value=name
    model.value=!id?'none':['Fe','Ni','FeCo','YIG'].includes(id)?'cubic':'axial'
    options.moment=({Fe:2.2,Ni:.6,Co:3.2,FeCo:4.8,Fe3GeTe2:10,Fe3GaTe2:10,YIG:40})[id]||2
    const layered=['Fe3GeTe2','Fe3GaTe2'].includes(id)
    options.mesh=layered?1:id==='Ni'?3:2
    options.cut=layered?200:600
    options.gaQ3=id==='Fe3GaTe2'
    options.smear=id==='Ni' ? .04 : options.gaQ3 ? .10 : .15
    if(id==='YIG'&&mode.value==='force')mode.value='local'
  }catch(e){error.value=message(e.message)}
}
function choose(id){use(example(id),names[id],id)}
function switchSource(i){
  if(source.value===i)return
  if(i===2&&!text.value)text.value=poscar({base:[[2.866,0,0],[0,2.866,0],[0,0,2.866]],
    atoms:[{s:'Fe',p:[0,0,0]},{s:'Fe',p:[.5,.5,.5]}]},'Fe bcc')
  source.value=i;favorite.value=-1;parameters.value=''
  if(i===0)choose('Fe')
  else use(null)
}
function refresh(event){
  if(event&&event.key!==null&&event.key!==storageKey)return
  try{favorites.value=loadFavorites(localStorage).map(({model:m})=>({m,label:(m.name||'')+' · '+subscript(formula(m))}));storageIssue.value=''}
  catch{favorites.value=[];storageIssue.value='お気に入りを読み込めません。'}
  if(source.value===3){favorite.value=-1;use(null)}
}
function pick(){
  const f=favorites.value[favorite.value]
  if(f)use(f.m,f.label)
  else use(null)
}
function parse(data,name){
  use(null)
  try{use(readStructure(data,parameters.value),name)}
  catch(e){error.value=e.cause?.message||message(e.message)}
}
async function file(event){
  const input=event.target,f=input.files[0];input.value=''
  if(!f)return
  use(null)
  if(f.size>1e6){error.value='1 MB 以下のファイルを指定してください。';return}
  busy.value=true
  try{parse(await f.text(),f.name)}
  catch{error.value='ファイルを読み込めません。'}
  finally{busy.value=false}
}
function reset(){
  clear();source.value=0;count.value=initial.count;mode.value='force';soc.value=initial.soc;text.value='';parameters.value=''
  choose('Fe');Object.assign(options,initial.options)
  energies.value=initial.energies;step.value=initial.step
}
function run(){
  clear()
  if(!path.value.length)return
  busy.value=true;status.value='計算中…'
  worker=new Worker(new URL('./scan.worker.mjs',import.meta.url),{type:'module'})
  worker.onerror=()=>{meter.end('error');stop();error.value='計算を開始できません。再読み込みしてください。'}
  worker.onmessage=({data})=>{
    if(data.stage==='iteration'){live.value.push(data.step);status.value='SCF '+data.step.it+' / 100　残差 '+data.step.residual.toExponential(2);return}
    if(data.stage==='soc'){index.value=data.index-1;status.value='SOC '+data.index+' / '+count.value;return}
    meter.end(data.error?(data.error==='scf'?'unconverged':'error'):'complete');stop()
    if(data.error)error.value=message(data.error)
    else{index.value=0;energies.value=data.energies;step.value=data.step}
  }
  meter.start();worker.postMessage(JSON.parse(JSON.stringify({raw:raw.value,path:path.value,yig:key.value==='YIG',mode:mode.value,options,soc:soc.value})))
}
onMounted(()=>{refresh();window.addEventListener('storage',refresh)})
onBeforeUnmount(()=>{stop();window.removeEventListener('storage',refresh)})
</script>

<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <p class="tool-label">Tools</p>
  <h1>結晶磁気異方性の計算</h1>
  <p class="tool-desc">結晶系に応じた代表方位に沿って磁化を回転させ、全エネルギーの変化から異方性エネルギーと異方性定数を求めます。</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <ToolGuide @reset="reset"/>
  <h2 class="tool-heading">計算方法を選択</h2>
  <div class="method-options" role="group" aria-label="計算方法">
   <button v-for="(label,id) in methods" :key="id" :aria-pressed="mode===id" :disabled="busy||(id==='force'&&key==='YIG')" @click="mode=id">{{label}}</button>
  </div>
  <div class="workbench">
   <div class="editor">
    <fieldset :disabled="busy">
     <div class="bar"><h2>結晶と計算条件</h2></div>
     <div class="switch sources"><button v-for="(s,i) in sources" :key="s" :aria-pressed="source===i" @click="switchSource(i)">{{s}}</button></div>
     <i v-if="source" hidden data-private-input></i>
     <select v-if="source===0" aria-label="物質例" :value="key" @change="choose($event.target.value)">
      <option v-for="(name,id) in names" :key="id" :value="id">{{name}}</option>
     </select>
     <template v-else-if="source===3">
      <select v-model="favorite" aria-label="お気に入り" @change="pick"><option :value="-1">保存した結晶を選択</option><option v-for="(f,i) in favorites" :key="i" :value="i">{{f.label}}</option></select>
      <p v-if="!favorites.length" class="hint">{{storageIssue||'結晶構造ビューアなどで保存した構造がここに表示されます。'}}</p>
     </template>
     <template v-else>
      <label>CIF・POSCAR・XYZ（1 MB 以内）</label>
      <label class="hint">通常の XYZ 用セル a b c [α β γ]（Å, °）<input v-model="parameters" placeholder="例　3.5 3.5 3.5" @input="use(null)"></label>
      <input v-if="source===1" type="file" aria-label="構造ファイル" @change="file">
      <template v-else>
       <textarea v-model="text" aria-label="構造を手入力" rows="6" maxlength="1000000" @input="use(null)"/>
       <button class="action" @click="parse(text,'手入力')">構造を反映</button>
      </template>
     </template>
     <p v-if="raw" class="hint">{{title}}　{{raw.atoms.length}} 原子 · {{Math.abs(det(raw.base)).toFixed(3)}} Å³</p>
     <p v-if="key==='YIG'" class="hint">フェリ磁性 · Fe (16a) ↓ / Fe (24d) ↑</p>
     <p v-if="key==='FeCo'" class="hint">Fe 50 at%・Co 50 at% の B2 規則合金です。立方体の頂点に Fe、体心に Co を配置します（a = 2.86 Å）。</p>

     <select hidden data-fold-settings aria-label="計算方法" v-model="mode"><option v-for="(name,id) in methods" :key="id" :value="id" :disabled="id==='force'&&key==='YIG'">{{name}}</option></select>
     <p class="hint">スピン偏極あり · ノンコリニア · {{soc===0?'SOC なし':'SOC'}}</p>
     <p class="hint" v-if="mode==='local'">局所結晶場と交換分裂の教材用模型です。SCF は行いません。{{key==='YIG'?'YIG は 160 原子のため局所模型のみです。':''}}</p>
     <p class="hint" v-else>内蔵の平面波エンジン（JavaScript・WebAssembly）で、CP2K 配布の擬ポテンシャル（{{options.xc==='PBE'?'GTH-PBE':'GTH-PADE'}}）を使ってスピン偏極 SCF を行います。その後、固定ポテンシャルで各方向のスピノルを解きます。</p>
     <p v-if="mode==='force'&&options.gaQ3" class="hint">Fe₃GaTe₂ の例では Ga の 3d 電子を内殻に含めます（GTH q3）。</p>
     <template v-if="raw">
      <label class="field">磁化経路<select v-model="preset" aria-label="磁化経路">
       <option value="auto">自動 · {{paths[suggested].name}}</option>
       <option v-for="(p,id) in paths" :key="id" :value="id" :disabled="id==='hex'&&suggested!=='hex'">{{p.name}}</option>
      </select></label>
      <p v-if="path.length" class="route">{{waypoints.map(p=>p.label).join(' → ')}}</p>
      <p v-if="kind==='hex'" class="hint">c 軸 → 底面内の 2 方位（間隔 30°）→ c 軸</p>
     </template>
     <div class="field bar"><label for="count">経路の点数（終点を含む）</label><input id="count" v-model.number="count" type="number" min="4" max="181"></div>
     <div class="quick"><button v-for="n in [4,8,12,16]" :key="n" class="action" :aria-pressed="count===n" @click="count=n">{{n}} 点</button></div>
     <p v-if="raw&&!path.length" class="problem">点数は 4〜181 の整数で指定し、格子も確認してください。</p>
     <p class="hint">{{cubicAxes?'方向は慣用立方軸、エネルギーは原始胞基準です。':'方向は入力セルの実格子ベクトルを基準にします。'}}</p>
<details class="tool-fold settings" data-fold-settings><summary>スピン軌道相互作用と電子状態<small>SOC × {{soc}}<template v-if="mode==='force'"> · {{options.xc}} · {{options.cut}} eV · {{options.mesh}}³ k 点</template></small></summary>
     <div class="fields">
      <label>SOC 強度倍率<input v-model.number="soc" type="number" min="0" max="3" step=".1"></label>
      <label v-if="mode==='force'">初期磁化 (μB/cell)<input v-model.number="options.moment" type="number" min=".01" step=".01"></label>
      <template v-if="mode==='force'">
       <label>交換相関<select v-model="options.xc"><option>PBE</option><option>LDA</option></select></label>
       <label>カットオフ (eV)<input v-model.number="options.cut" type="number" min="150" max="4000"></label>
       <label>k 点分割 (n³)<input v-model.number="options.mesh" type="number" min="1" max="8"></label>
       <label>スメアリング (eV)<input v-model.number="options.smear" type="number" min=".005" max=".5" step=".005"></label>
      </template>
     </div>
</details>

      <p v-if="!Number.isFinite(soc)||soc<0||soc>3" class="problem">SOC 強度倍率は 0〜3 です。</p>
      <button data-bs-run class="run" :disabled="!path.length||!Number.isFinite(soc)||soc<0||soc>3" @click="run">計算開始</button>
    </fieldset>
    <button v-if="worker&&busy" class="action" @click="stop();status='計算を中止しました。'">計算を中止</button>
    <p role="status" class="hint">{{status}}</p><p v-if="error" role="alert" class="problem">{{error}}</p>
    <a href="/tools/dft">第一原理計算（DFT）へ →</a>
   </div>
   <section class="answers">
    <div class="bar"><h2>磁化方向とエネルギー</h2><button data-bs-export v-if="result" class="action" @click="download('mae-'+mode+'.csv',csv(result))">CSV 保存</button></div>
    <template v-if="result">
     <p class="method">{{methods[mode]}} · {{title}}{{energies===initial.energies?' · 計算済みの例':''}}</p>
     <div class="summary">
      <div>経路上の最大差<strong>{{fmt(result.span)}} <small>µeV/cell</small></strong></div>
      <div>最低エネルギー点<strong>{{minima}}</strong></div>
     </div>
     <Curve :result="result" :index="index" @select="index=$event"/>
     <p class="problem" v-if="mode==='force'&&key==='Fe'">鉄の異方性は 1 µeV 前後と小さく、k 点分割を変えると最低エネルギーの方向が入れ替わります。この例は計算手順の確認用です。実験値は K₁ が約 48 kJ/m³、磁気モーメントが約 2.2 μB です。</p>
     <p class="problem" v-else-if="mode==='force'">異方性は k 点分割に敏感で、この範囲の分割では収束しないことがあります。Co の例では 2³ で 293、4³ で 41 µeV/cell となり、5³ では容易方向が逆になりました。材料の定数としては使わず、計算条件による変化を調べる目的で使ってください。</p>
     <p class="hint" v-if="mode==='force'">固定ポテンシャルでの試算です。容易方向の判定には計算条件に対する収束確認が必要です。</p>
    </template>
    <p v-else-if="!live.length" class="hint">{{busy?'計算中です。':raw?'計算後に各点のエネルギーを表示します。':'結晶構造を選択してください。'}}</p>
    <section v-if="live.length" class="history">
     <div class="bar">
      <h3>SCF 収束履歴</h3>
      <button v-if="result" class="action" :aria-expanded="showHistory" @click="showHistory=!showHistory">{{showHistory?'閉じる':'グラフを表示'}}</button>
     </div>
     <template v-if="!result||showHistory">
      <ScfHistory :history="live"/>
      <div class="bar readout">
       <b>SCF {{latest.it}} / 100</b><span>E = {{latest.energy.toFixed(6)}} eV</span>
       <span v-if="energyChange!=null">|ΔE| = {{energyChange.toExponential(3)}} eV</span>
       <span>M = {{latest.moment.toFixed(4)}} μB</span><span>密度残差 {{latest.residual.toExponential(2)}}</span>
      </div>
     </template>
    </section>
    <template v-if="selected">
     <div class="bar readout"><b>{{index+1}} / {{count}}　{{selected.label}}　{{selected.angle.toFixed(2)}}°</b><span>m = ({{selected.m.map(x=>x.toFixed(3)).join(', ')}})</span></div>
     <input class="slider" data-playback aria-label="磁化方向" type="range" min="0" :max="path.length-1" v-model.number="index">
     <div v-if="point" class="bar readout"><span>E = {{point.energy.toFixed(10)}} eV/cell</span><span>ΔE = {{fmt(point.delta)}} µeV/cell</span></div>
    </template>
    <Structure v-if="preview" :p="preview" compact :direction="selected?.m" :view-directions="waypoints.slice(0,-1)"/>
    <p v-if="preview" class="hint">赤い矢印は磁化方向です。構造のドラッグや下の方位ボタンで視点を変更できます。</p>
   </section>
  </div>
  <section v-if="result" class="details">
   <div class="bar"><h2>異方性定数の推定</h2><select data-playback aria-label="異方性の近似" v-model="model">
    <option value="cubic">立方晶 · K₁</option><option value="axial">一軸 · Kᵤ（c 軸）</option><option value="none">エネルギー差のみ</option>
   </select></div>
   <p v-if="step">SCF {{step.it}} 回で収束 · {{step.moment.toFixed(5)}} μB/cell · SOC 補正前 {{step.energy.toFixed(9)}} eV/cell</p>
   <dl>
    <div v-if="result.k!=null"><dt>{{model==='cubic'?'K₁':'Kᵤ'}}（一次項のみ）</dt><dd>{{fmt(result.k)}} <span>kJ/m³</span></dd></div>
    <div v-if="result.k!=null"><dt>フィットの RMS 残差</dt><dd>{{fmt(result.rms)}} <span>kJ/m³</span></dd></div>
    <div><dt>経路上の最大差 / 体積</dt><dd>{{fmt(result.density)}} <span>kJ/m³</span></dd></div>
    <div><dt>{{path[0].label}} の終点 − 始点</dt><dd>{{fmt(result.closure)}} <span>µeV/cell</span></dd></div>
   </dl>
   <p class="hint">最低点は計算した方向の中で選びます。定数は仮定した対称性に依存します。{{mode==='local'?'局所模型の値を実物質の定数として使用しないでください。':''}}</p>
   <details><summary>全 {{count}} 点の計算結果</summary><div class="scroll"><table>
    <thead><tr><th>点</th><th>方向</th><th>累積角 (°)</th><th>mₓ, mᵧ, m𝓏</th><th>E (eV/cell)</th><th>ΔE (µeV/cell)</th><th>E − E{{path[0].label}} (µeV/cell)</th></tr></thead>
    <tbody><tr v-for="(p,i) in result.rows" :key="i"><td>{{i+1}}</td><td>{{p.label}}</td><td>{{p.angle.toFixed(3)}}</td><td>{{p.m.map(x=>x.toFixed(4)).join(', ')}}</td><td>{{p.energy.toFixed(10)}}</td><td>{{fmt(p.delta)}}</td><td>{{fmt(p.relative)}}</td></tr></tbody>
   </table></div></details>
  </section>
<details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
  <div class="vp-doc"><slot/></div>
</details><ToolFooter/>
 </main>
</div>
</template>

<style scoped src="../tools.css"></style>
<style scoped>
fieldset{min-width:0;padding:0;margin:0;border:none}
.field{margin:18px 0 6px}.field input,.field select,.fields input,.fields select{margin-top:6px}
.fields,.summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;margin-top:14px}
#count{width:86px}.sources button{font-size:13px}.quick{display:flex;gap:6px;flex-wrap:wrap}
.quick button{flex:1;white-space:nowrap;padding:7px 9px}
button[aria-pressed=true],.run{color:var(--vp-c-bg);background:var(--accent)}
.run{width:100%;font-weight:650;margin:14px 0 8px;padding:12px;border-radius:9px}
textarea{width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;font:14px monospace}
.hint{margin:8px 0;overflow-wrap:anywhere}.editor a,summary{color:var(--accent);font-size:14px;cursor:pointer}
.route{font-weight:650;color:var(--accent);font-size:15px;line-height:1.7;margin:8px 0}
.history{background:var(--vp-c-bg);border-radius:12px;padding:14px;margin:12px 0}
.history .bar{margin:0}.history h3{font-weight:650}.history .readout{justify-content:flex-start;gap:6px 16px}
.method{font-size:14px;color:var(--muted);overflow-wrap:anywhere}
.summary div{font-size:13px;color:var(--muted)}
.summary strong{display:block;font-size:clamp(19px,2vw,26px);line-height:1.5;color:var(--accent);overflow-wrap:anywhere}
.summary small{font-size:14px}
.readout{font-size:14px;margin:8px 0;font-variant-numeric:tabular-nums}
.slider{accent-color:var(--accent);height:24px;padding:0;cursor:pointer}
.details{margin-top:22px;border-radius:14px;border:1px solid var(--line);padding:22px}
.details select{width:auto;max-width:100%}.scroll{overflow:auto}table{white-space:nowrap;font-size:14px;text-align:right;font-variant-numeric:tabular-nums}
th,td{padding:6px 12px;border-bottom:1px solid var(--line)}
input[type=file]{height:auto;padding:10px;font-size:13px}
@media(max-width:520px){.summary{grid-template-columns:1.2fr 1fr}.summary small{display:block}.sources button{font-size:12px}.details{padding:16px}.readout{font-size:13px}}
</style>
