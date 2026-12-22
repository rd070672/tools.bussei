<script setup>
import {ref,computed,shallowRef,watch,onBeforeUnmount,onMounted} from 'vue'
import Plot from './Plot.vue'
import Results from './Results.vue'
import {wpout,iron} from './hall.mjs'

const mode=ref('dirac'),temperature=ref(300),gap=ref(25),spacing=ref(5),size=ref(128),reverse=ref(false)
const mesh=ref(8),plane=ref(0),ef=ref(0),file=shallowRef(),fe=shallowRef([]),result=shallowRef(),column=ref(2)
const busy=ref(false),error=ref(''),progress=ref(0),plot=ref(),pick=ref(0)
const component=computed(()=>mode.value==='tb'?['xy','yz','zx'][plane.value]:'xy')
const params=computed(()=>({mode:mode.value,temperature:temperature.value,gap:gap.value,spacing:spacing.value,reverse:reverse.value,
  mesh:mode.value==='tb'?mesh.value:size.value,ef:ef.value,plane:plane.value}))
const valid=computed(()=>mode.value==='tb'?file.value&&Number.isFinite(ef.value):
 mode.value!=='dirac'||(gap.value>=1&&gap.value<=200&&spacing.value>=1&&spacing.value<=100))
const selected=computed(()=>result.value?.values[pick.value+100])
const labels=computed(()=>['σ⁰','σ (T)','α (T)',...(mode.value==='model'?['α · Mott']:[])])
const title=computed(()=>[mode.value==='tb'?file.value?.name:mode.value==='dirac'?'Dirac · Δ = '+(reverse.value?'-':'')+gap.value+' meV':'Gaussian',temperature.value+' K',component.value].join(' · '))
const graph=computed(()=>({
 tracks:[{color:'#7056d8',points:result.value.values.map(r=>[r[0],r[column.value]])}],
 xlabel:'Δμ (eV)',ylabel:labels.value[column.value-1]+(column.value<=2?' (S/cm)':' (A/m K)'),reference:0,vertical:true
}))
let worker,serial=0
function stop(){serial++;worker?.terminate();worker=null;busy.value=false}
function invalidate(){stop();result.value=null;error.value='';progress.value=0}
watch(params,invalidate)
watch(mode,()=>{column.value=2;file.value=null;fe.value=[];pick.value=0})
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
 const id=serial
 busy.value=true
 try{
  const data={...params.value}
  if(mode.value==='tb')data.text=await file.value.text()
  if(id!==serial)return
  const w=worker=new Worker(new URL('./hall.worker.mjs',import.meta.url),{type:'module'})
  w.onmessage=({data})=>{
   if(w!==worker)return
   if(data.progress){progress.value=data.progress;return}
   if(data.values)result.value=data
   else error.value=data.error||'format'
   stop()
  }
  w.onerror=()=>{if(w===worker){error.value='format';stop()}}
  w.postMessage(data)
 }catch{if(id===serial){error.value='format';stop()}}
}
function save(){
 const h=['delta_mu_eV','sigma0_S_cm','sigma_S_cm','alpha_A_mK',...(mode.value==='model'?['alpha_Mott_A_mK']:[]),'component','T_K','source','EF_eV','grid','delta_meV','spacing_A']
 const rows=result.value.values.map(r=>[...r,component.value,temperature.value,mode.value,mode.value==='tb'?ef.value:0,
 mode.value==='model'?'':params.value.mesh,mode.value==='dirac'?(reverse.value?-1:1)*gap.value:'',mode.value==='dirac'?spacing.value:''])
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([[h,...rows].map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
 a.download='AHC-'+mode.value+'-'+component.value+'.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
</script>
<template>
 <section class="hall">
  <h2>内因性異常ホール伝導率</h2>
  <p>初期設定は反交差を表す二バンド模型です。実物質の計算にはスピン軌道相互作用を含む Wannier90 データを使います。「電子状態」で選んだ結晶とは独立です。</p>
  <div class="fields">
   <label>計算対象<select v-model="mode">
    <option value="dirac">反交差の寄与（記事 §5）</option>
    <option value="tb">Wannier90 · *_tb.dat</option>
    <option value="fe">bcc Fe · Tutorial 18</option>
    <option value="model">熱電ホール応答（記事 §8）</option>
   </select></label>
   <template v-if="mode==='dirac'">
    <label>Δ (meV)<input type="number" min="1" max="200" v-model.number="gap"></label>
    <label>層間隔 (Å)<input type="number" min="1" max="100" v-model.number="spacing"></label>
    <label>面内分割<select v-model="size"><option v-for="n in [16,32,64,128,256]" :key="n" :value="n">{{n}} × {{n}}</option></select></label>
    <label>質量項<select v-model="reverse"><option :value="false">+Δ</option><option :value="true">−Δ</option></select></label>
   </template>
   <template v-if="mode==='tb'">
    <label>Eꜰ (eV)<input type="number" step=".001" v-model.number="ef"></label>
    <label>k点分割<select v-model="mesh"><option v-for="n in [4,6,8,10,12,16,20,25,32,48,64]" :value="n" :key="n">{{n}}³</option></select></label>
    <label>成分<select v-model="plane"><option v-for="(v,i) in ['xy','yz','zx']" :key="v" :value="i">{{v}}</option></select></label>
   </template>
   <label v-if="mode!=='fe'">T = {{temperature}} K<input type="range" v-model.number="temperature" min="0" max="800" step="5"></label>
  </div>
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
    <button type="button" class="action run" v-if="!busy" @click="run" :disabled="!valid">計算開始</button>
    <button type="button" class="action run" v-else @click="stop">停止</button>
    <span v-if="busy&&mode==='tb'">{{progress}} / {{mesh}}</span>
  </div>
  <p v-if="error==='cost'" class="problem">計算量が大きすぎます。k点分割を減らしてください。</p>
  <p v-else-if="error" class="problem">ファイルの形式・サイズと行列の整合性を確認してください。最大40軌道、実空間の行列要素は60万組までです。</p>
  <div class="results" v-if="result">
    <h2>計算結果</h2>
    <Results>
     <template #views><div>
       <button v-for="(v,i) in labels" :key="v" class="action" :aria-pressed="column===i+1" @click="column=i+1">{{v}}</button>
     </div></template>
     <template #save><div>
       <button class="action" @click="plot.save()">表示図 PNG</button>
       <button class="action" @click="save">AHC CSV</button>
     </div></template>
     <Plot ref="plot" kind="hall" :graph="graph" :title="title" :r="{p:{material:'AHC',xc:mode}}"/>
     <label>Δμ = {{selected[0].toFixed(4)}} eV<input type="range" min="-100" max="100" v-model.number="pick"></label>
     <div class="values">
       <strong v-for="(v,i) in labels" :key="v">{{v}} = {{Math.abs(selected[i+1])<1e-12?0:Number(selected[i+1].toPrecision(5))}} {{i<2?'S/cm':'A/(m K)'}}</strong>
     </div>
     <p v-if="result.n">{{result.n}} WF · V = {{result.volume.toFixed(3)}} Å³ · {{mesh}}³</p>
     <p class="hint">σ⁰ は零温度の値、α は熱電ホール伝導度です。横電圧の評価には縦方向の応答も必要です。</p>
    </Results>
  </div>
  <p><a href="https://notes.bussei.jp/calc/ahe-ane-calc" target="_blank" rel="noopener">Bussei Notes · AHE / ANE</a> · <a href="https://wannier90.readthedocs.io/en/stable/tutorials/tutorial_18/" target="_blank" rel="noopener">Wannier90 · Fe</a></p>
 </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.hall{border:1px solid var(--line);border-radius:14px;padding:clamp(12px,2vw,24px);line-height:1.7}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}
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
