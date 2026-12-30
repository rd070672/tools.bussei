<script setup>
import {downloadResult} from '../../measure.mjs'
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import Archive from './Archive.vue'
import {ref,computed,shallowRef,watch,onBeforeUnmount,onMounted} from 'vue'
import Plot from './Plot.vue'
import Results from './Results.vue'
import {wpout,iron} from './hall.mjs'
import {examples,validateSOC} from './soc.mjs'
import {figure6} from './figure6.mjs'

const material=ref('Co2MnGa'),grid=ref(21),input=shallowRef()
const literature=computed(()=>mode.value==='soc'&&material.value==='Fe3GeTe2'&&!input.value)
const offset=ref(0)
const grids=computed(()=>input.value?.meshes||examples[material.value].grids)
function resetSOC(){
 input.value=null
 offset.value=0
 grid.value=examples[material.value].grids.at(-1)
 invalidate()
}
async function readSOC(e){
 resetSOC()
 const f=e.target.files[0],id=serial
 e.target.value=''
 if(!f)return
 try{
  if(f.size>16000000)throw Error()
  const data=JSON.parse(await f.text())
  if(id!==serial)return
  input.value=validateSOC(data,material.value)
  grid.value=grids.value.at(-1)
 }catch{if(id===serial)error.value='soc'}
}
watch(material,resetSOC)

const mode=ref('dirac'),temperature=ref(300),gap=ref(25),spacing=ref(5),size=ref(128),reverse=ref(false)
const mesh=ref(8),plane=ref(0),ef=ref(0),file=shallowRef(),fe=shallowRef([]),result=shallowRef(),column=ref(2)
const busy=ref(false),error=ref(''),progress=ref(0),plot=ref(),pick=ref(0)
const component=computed(()=>mode.value==='tb'?['xy','yz','zx'][plane.value]:'xy')
const params=computed(()=>({mode:mode.value,temperature:temperature.value,gap:gap.value,spacing:spacing.value,reverse:reverse.value,
  mesh:mode.value==='tb'?mesh.value:mode.value==='soc'?grid.value:size.value,ef:ef.value,plane:plane.value}))
const valid=computed(()=>mode.value==='soc'?literature.value||grids.value.includes(grid.value):mode.value==='tb'?file.value&&Number.isFinite(ef.value):
 mode.value!=='dirac'||(gap.value>=1&&gap.value<=200&&spacing.value>=1&&spacing.value<=100))
const selected=computed(()=>literature.value?[offset.value/1000,figure6(offset.value/1000)]:result.value?.values[pick.value+100])
const labels=computed(()=>literature.value?['|σxy|']:['σ⁰','σ (T)','α (T)',...(mode.value==='model'?['α · Mott']:[])])
const title=computed(()=>literature.value?'Fe₃GeTe₂ · Fig. 6 · arXiv:2502.07420':[mode.value==='soc'?examples[material.value].name+' · '+grid.value+'³':mode.value==='tb'?file.value?.name:mode.value==='dirac'?'Dirac · Δ = '+(reverse.value?'-':'')+gap.value+' meV':'Gaussian',temperature.value+' K',component.value].join(' · '))
const graph=computed(()=>graphFor(literature.value?1:column.value))
function graphFor(i){return {
 tracks:[{color:'#7056d8',points:result.value.values.map(r=>[r[0],r[i]])}],
 xlabel:'Δμ (eV)',ylabel:labels.value[i-1]+(i<=2?' (S/cm)':' (A/m K)'),reference:0,vertical:true
}}
let worker,request,serial=0
function stop(){meter.end();serial++;request?.abort();request=null;worker?.terminate();worker=null;busy.value=false}
function invalidate(){stop();result.value=null;error.value='';progress.value=0}
watch(params,invalidate)
watch(mode,()=>{resetSOC();column.value=2;file.value=null;fe.value=[];pick.value=0})
onMounted(()=>window.addEventListener('pagehide',stop))
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
async function read(e){
 invalidate();fe.value=[]
 file.value=e.target.files[0];e.target.value=''
 if(!file.value)return
 if(file.value.size>80000000){file.value=null;error.value='size';return}
 if(mode.value==='fe'){
  const id=serial
  fe.value=[]
  try{
   const text=await file.value.text()
   if(id===serial)fe.value=wpout(text)
  }catch{if(id===serial)error.value='format'}
 }
}
async function run(){
 invalidate()
 if(literature.value){
  result.value={values:Array.from({length:201},(_,i)=>[(i-100)/100,figure6((i-100)/100)])}
  return
 }
 const id=serial
 busy.value=true
 try{
  const data={...params.value}
  if(mode.value==='soc'){
   if(!valid.value)throw Error()
   let source=input.value
   if(!source){
    request=new AbortController()
    const response=await fetch('/tools/dft/'+material.value+'.json',{signal:request.signal})
    if(!response.ok)throw Error()
    source=validateSOC(await response.json(),material.value)
   }
   data.weights=source.grids[data.mesh]
   if(!data.weights)throw Error()
   data.n=source.n;data.volume=source.volume;data.ef=source.ef
  }
  if(mode.value==='tb')data.text=await file.value.text()
  if(id!==serial)return
  const w=worker=new Worker(new URL('./hall.worker.mjs',import.meta.url),{type:'module'})
  w.onmessage=({data})=>{
   if(w!==worker)return
   if(data.progress){progress.value=data.progress;return}
   meter.end(data.values?'complete':'error');if(data.values)result.value=data
   else error.value=data.error||'format'
   stop()
  }
  w.onerror=()=>{if(w===worker){meter.end('error');error.value='format';stop()}}
  meter.start();w.postMessage(data)
 }catch{if(id===serial){meter.end('error');error.value=mode.value==='soc'?'soc':'format';stop()}}
}
function table(){
 const h=literature.value?['delta_mu_eV','abs_sigma_xy_S_cm','source']:['delta_mu_eV','sigma0_S_cm','sigma_S_cm','alpha_A_mK',...(mode.value==='model'?['alpha_Mott_A_mK']:[]),'component','T_K','source','EF_eV','grid','delta_meV','spacing_A']
 const rows=result.value.values.map(r=>literature.value?[...r,'arXiv:2502.07420_Fig6_interpolated']:[...r,component.value,temperature.value,mode.value==='soc'?material.value+(input.value?'_input':'_WannierTools')+'_hr':mode.value,
 mode.value==='soc'?result.value.ef:mode.value==='tb'?ef.value:0,
 mode.value==='model'?'':params.value.mesh,mode.value==='dirac'?(reverse.value?-1:1)*gap.value:'',mode.value==='dirac'?spacing.value:''])
 return [h,...rows]
}
async function bundle({add,figure}){
 const plots=labels.value.map((_,i)=>({kind:'hall',graph:graphFor(i+1),title:title.value,
  r:{p:{material:mode.value==='soc'?material.value:'AHC',xc:mode.value}}}))
 const rows=table()
 await add('conditions.json',JSON.stringify(literature.value?{source:'arXiv:2502.07420 Fig. 6'}:{
  ...params.value,component:component.value,ef:result.value.ef??ef.value,
  material:mode.value==='soc'?material.value:undefined,file:mode.value==='tb'?file.value?.name:undefined},null,2))
 await add('hall.csv',rows)
 for(const [i,plot] of plots.entries())await figure(plots.length===1?'abs-sigma':['sigma0','sigma','alpha','alpha-Mott'][i],Plot,plot)
}
function save(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([table().map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
 a.download=literature.value?'Fe3GeTe2-fig6.csv':'AHC-'+(mode.value==='soc'?material.value+'-SOC':mode.value)+'-'+component.value+'.csv'
 downloadResult(a);setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
const models={dirac:'反交差の寄与（記事 §5）',soc:'実物質 · SOC + Wannier90',tb:'Wannier90 · *_tb.dat',fe:'bcc Fe · Tutorial 18',model:'熱電ホール応答（記事 §8）'}
</script>
<template>
 <section class="hall">
  <h2>内因性異常ホール伝導率</h2>
  <p>初期設定は反交差を表す二バンド模型です。実物質の計算にはスピン軌道相互作用を含む Wannier90 データを使います。「電子状態」で選んだ結晶とは独立です。</p>
  <div class="mode-row" role="group" aria-label="計算対象">
   <button type="button" v-for="(name,key) in models" :key="key" :aria-pressed="mode===key" @click="mode=key">{{name}}</button>
  </div>
  <div class="fields">
   <template v-if="mode==='dirac'">
    <label>Δ (meV)<input type="number" min="1" max="200" v-model.number="gap"></label>
    <label>層間隔 (Å)<input type="number" min="1" max="100" v-model.number="spacing"></label>
    <label>面内分割<select v-model="size"><option v-for="n in [16,32,64,128,256]" :key="n" :value="n">{{n}} × {{n}}</option></select></label>
    <label>質量項<select v-model="reverse"><option :value="false">+Δ</option><option :value="true">−Δ</option></select></label>
   </template>
   <template v-if="mode==='soc'">
    <label>物質<select v-model="material"><option v-for="(v,key) in examples" :key="key" :value="key">{{v.name}}</option></select></label>
    <label v-if="grids.length">k点分割<select v-model="grid"><option v-for="n in grids" :key="n" :value="n">{{n}}³</option></select></label>
   </template>
   <template v-if="mode==='tb'">
    <label>Eꜰ (eV)<input type="number" step=".001" v-model.number="ef"></label>
    <label>k点分割<select v-model="mesh"><option v-for="n in [4,6,8,10,12,16,20,25,32,48,64]" :value="n" :key="n">{{n}}³</option></select></label>
    <label>成分<select v-model="plane"><option v-for="(v,i) in ['xy','yz','zx']" :key="v" :value="i">{{v}}</option></select></label>
   </template>
   <label v-if="mode!=='fe'&&!literature">T = {{temperature}} K<input type="range" v-model.number="temperature" min="0" max="800" step="5"></label>
  </div>
  <template v-if="mode==='soc'">
   <p v-if="!input&&material!=='Fe3GeTe2'" class="hint">SOC を含む公開ハミルトニアンから事前に求めたベリー曲率の重みを使い、温度と化学ポテンシャルに対する応答を計算します。
    <a :href="'https://github.com/quanshengwu/wannier_tools/tree/362171ce35450118828c6960a882e3a6d08c73f5/examples/'+material" target="_blank" rel="noopener">WannierTools · {{material}} ↗</a>
   </p>
   <p v-if="literature" class="hint">
    <a href="https://arxiv.org/pdf/2502.07420#page=7" target="_blank" rel="noopener">García-Díez et al. · Fig. 6 ↗</a>
    <br>論文の黒線から読み取った絶対値を線形補間します。符号と熱電応答は復元できません。独自の計算には下の読込欄を使います。
   </p>
   <p v-else class="hint">位置行列を省略した xy 成分の近似です。磁化方向は元の計算に依存します。格子分割を変えて数値の変動を確認してください。</p>
   <details :key="material">
    <summary>手元の SOC データを読み込む</summary>
    <p class="hint">Python と NumPy を使います。EF は元のフェルミ準位（eV）、a1x から a3z は元の格子ベクトル3本の成分（Å）に置き換えます。変換した JSON を選択してください。</p>
    <a href="/tools/dft/soc.py" download>soc.py ↓</a>
    <p><a href="https://notes.bussei.jp/sys/tools-python#soc" target="_blank" rel="noopener">Notes｜変換コマンドと格子ベクトルの入力順 ↗</a></p>
    <label>{{material}}.json · ≤ 16 MB<input type="file" accept=".json" :key="material" @change="readSOC"></label>
    <button v-if="input" class="action" @click="resetSOC">読込データを解除</button>
   </details>
   <p v-if="input">{{material}} · {{input.n}} WF · Eꜰ = {{input.ef}} eV</p>
  </template>
  <p class="hint" v-if="mode==='dirac'">二バンドの局所モデルです。係数 a を 2 eV Å とし、各軸 ±0.25 Å⁻¹ の正方形を積分して層間隔で体積換算します。実物質の全バンドの値ではありません。</p>
  <p class="hint" v-if="mode==='model'">幅 50 meV、最大 500 S/cm のガウス関数で有限温度積分とモット近似を比較します。</p>
  <p class="hint" v-if="mode==='tb'">write_tb を有効にして出力した位置行列付きのファイルを選択し、同じ計算のフェルミ準位を入力します。別ファイルの wsvec 補正には未対応です。等間隔格子での試算です。格子分割による変化を確認してください。</p>
  <div v-if="mode==='fe'">
   <p>磁化が [001] の bcc Fe では出力の z 成分が σxy です。下表は公式例の報告値です。Fe.wpout を読み込むと、ファイルの計算結果を比較できます。</p>
   <table><thead><tr><th>k</th><th>細分化</th><th>σxy (S/cm)</th></tr></thead>
    <tbody><tr v-for="[n,f,v] in iron" :key="n+'-'+f"><td>{{n}}³</td><td>{{f===1?'—':f+'³'}}</td><td>{{v.toFixed(4)}}</td></tr></tbody>
   </table>
   <a href="https://wannier90.readthedocs.io/en/stable/tutorial_solutions/tutorial_solution_18/" target="_blank" rel="noopener">Wannier90 · Tutorial 18</a>
   <p class="hint">自分で積分する場合は上の選択欄で Wannier90 を選び、Fe_tb.dat を読み込んでください。</p>
  </div>
  <label v-if="mode==='tb'||mode==='fe'" :key="mode">{{mode==='fe'?'Fe.wpout':'*_tb.dat'}} · ≤ 80 MB
   <input type="file" @change="read">{{file?.name}}
  </label>
  <p v-for="(v,i) in fe" :key="i">#{{i+1}} · (σyz, σzx, σxy) = ({{v.join(', ')}}) S/cm</p>
  <div v-if="mode!=='fe'" class="actions">
    <button v-if="literature" type="button" class="action run" @click="run">論文の曲線を表示</button>
    <button data-bs-run type="button" class="action run" v-else-if="!busy" @click="run" :disabled="!valid">計算開始</button>
    <button type="button" class="action run" v-else @click="stop">停止</button>
    <span v-if="busy&&mode==='tb'">{{progress}} / {{mesh}}</span>
  </div>
  <p v-if="error==='soc'" class="problem">SOC データを読み込めません。物質名と変換後の JSON を確認してください。</p>
  <p v-else-if="error==='cost'" class="problem">計算量が大きすぎます。k点分割を減らしてください。</p>
  <p v-else-if="error" class="problem">ファイルの形式・サイズと行列の整合性を確認してください。最大40軌道、実空間の行列要素は60万組までです。</p>
  <div class="results" v-if="result">
    <h2>計算結果</h2>
    <Results>
     <template #views><div v-if="literature">Fe₃GeTe₂ · |σxy|</div><div v-else>
       <button v-for="(v,i) in labels" :key="v" class="action" :aria-pressed="column===i+1" @click="column=i+1">{{v}}</button>
     </div></template>
     <template #save><div>
       <Archive :collect="bundle" :name="'AHC-'+mode"/>
       <button class="action" @click="plot.save()">表示図 PNG</button>
       <button data-bs-export class="action" @click="save">AHC CSV</button>
     </div></template>
     <Plot ref="plot" kind="hall" :graph="graph" :title="title" :r="{p:{material:mode==='soc'?material:'AHC',xc:mode}}"/>
     <label v-if="literature">Δμ = {{selected[0].toFixed(3)}} eV<input type="range" min="-1000" max="1000" step="5" v-model.number="offset"></label>
     <label v-else>Δμ = {{selected[0].toFixed(4)}} eV<input type="range" min="-100" max="100" v-model.number="pick"></label>
     <div class="values">
       <strong v-for="(v,i) in labels" :key="v">{{v}} = {{Math.abs(selected[i+1])<1e-12?0:Number(selected[i+1].toPrecision(5))}} {{i<2?'S/cm':'A/(m K)'}}</strong>
     </div>
     <p v-if="result.n">{{result.n}} WF · V = {{result.volume.toFixed(3)}} Å³ · {{params.mesh}}³ <span v-if="mode==='soc'">· Eꜰ = {{result.ef}} eV</span></p>
     <p v-if="!literature" class="hint">σ⁰ は零温度の値、α は熱電ホール伝導度です。横電圧の評価には縦方向の応答も必要です。</p>
    </Results>
  </div>
  <p><a href="https://notes.bussei.jp/calc/ahe-ane-calc" target="_blank" rel="noopener">Bussei Notes · AHE / ANE</a> · <a href="https://wannier90.readthedocs.io/en/stable/tutorials/tutorial_18/" target="_blank" rel="noopener">Wannier90 · Fe</a></p>
 </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../simulation-ui.css"></style>
<style scoped>
.mode-row{margin:16px 0;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr))}
</style>
<style scoped>
.hall{border:1px solid var(--line);border-radius:14px;padding:clamp(12px,2vw,24px);line-height:1.7}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}
details{margin:12px 0}
summary{cursor:pointer;font-weight:600}
pre{max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;padding:12px;background:var(--vp-c-bg-soft)}
.hall p,.actions{margin:12px 0}
.hall input{max-width:100%;display:block}
input[type=range]{padding:0;accent-color:var(--accent)}
.values{display:flex;flex-wrap:wrap;gap:8px 20px;color:var(--accent)}
.actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
.actions .run{display:inline-flex;align-items:center;justify-content:center;min-width:9rem;min-height:44px;padding:10px 20px;border-radius:10px;font-size:15px;line-height:1.5}
@media(max-width:520px){.actions .run{width:100%}}
.run,[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
.results{margin-top:18px;padding-top:18px;border-top:1px solid var(--line)}
a{color:var(--accent)}
td,th{padding:6px 14px;border-bottom:1px solid var(--line);text-align:right}
</style>
