<script setup>
import Reading from '../Reading.vue'
import AutoProperties from '../AutoProperties.vue'
import Milestones from '../Milestones.vue'
import {ref,computed,watch,shallowRef,onMounted,onUnmounted,toRaw} from 'vue'
import {withBase,useData} from 'vitepress'
import ToolFooter from '../../ToolFooter.vue'
import {fields,groups,shapes,sizes,integers,defaults,preset,enabled,issue,errors,clean} from './settings.mjs'
import {restore} from './archive.mjs'
import {initial} from './phase.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import {tags} from './electronic.mjs'
import Results from './Results.vue'
import Guide from './Guide.vue'
import MapView from './MapView.vue'
const p=ref(defaults()),busy=ref(false),paused=ref(false),loading=ref(false),config=ref(-1)
const rows=shallowRef([]),bank=shallowRef({}),index=ref(0),playing=ref(false),error=ref(''),origin=ref('')
const elapsed=ref(0),progress=shallowRef(null),previewProbe=ref(0)
const cache=shallowRef(null),reuse=ref(true),used=ref(0)
const signature=q=>JSON.stringify([q.parts,q.xc,...groups[1][1].map(([k])=>q[k])])
const compatible=computed(()=>p.value.method==='dft'&&cache.value?.signature===signature(p.value))
const ml=computed(()=>p.value.method==='nep')
const problem=computed(()=>{
 const e=issue(p.value)
 if(e)return e
 try{initial(p.value)}catch{return 'bounds'}
 return ''
})
const badField=computed(()=>fields.find(a=>a[0]===problem.value))
const preview=computed(()=>problem.value?null:initial(p.value))
const row=computed(()=>rows.value[index.value])
const setups=['スピノーダル分解','非対称組成','高温での均一化','濃化した島']
let timer,worker,token=0,started=0,follow=true
function end(){clearInterval(timer);playing.value=false}
function stop(){
 worker?.terminate()
 worker=null;end();busy.value=paused.value=false
 progress.value=null
}
function reset(){
 token++;stop()
 rows.value=[];bank.value={};index.value=0;elapsed.value=0;origin.value=error.value=''
 previewProbe.value=Math.floor(p.value.n/2)*(p.value.n+1)
 loading.value=false;follow=true
}
watch(p,reset,{deep:true,flush:'sync'})
function set(i,method=p.value.method){
 const q=preset(i)
 if(method==='nep')Object.assign(q,{method,temperature:[835,810,1660,880][i],interval:i===2?.15:.6,stabilizer:.42})
 p.value=q
}
function selectMethod(method){
 const old=p.value
 const q={...old,method}
 // Only translate untouched defaults, keeping custom settings for comparisons.
 if(method==='nep'&&old.temperature===405&&old.interval===1.6&&old.stabilizer===.16)
   Object.assign(q,{temperature:835,interval:.6,stabilizer:.42})
 if(method==='dft'&&old.temperature===835&&old.interval===.6&&old.stabilizer===.42)
   Object.assign(q,{temperature:405,interval:1.6,stabilizer:.16})
 p.value=q
}
function pick(i){end();index.value=i;follow=i===rows.value.length-1}
function play(){
 if(playing.value)return end()
 if(index.value===rows.value.length-1)index.value=0
 playing.value=true;follow=false
 timer=setInterval(()=>{if(index.value===rows.value.length-1)end();else index.value++},290)
}
function run(){
 if(problem.value)return
 reset()
 const now=token,prior=reuse.value&&compatible.value?cache.value.bank:null
 used.value=0
 started=performance.now();busy.value=true
 function fail(e){
   if(now!==token)return
   stop();error.value=errors[e]||errors.numeric
 }
 try{
   worker=new Worker(new URL('./alloy.worker.mjs',import.meta.url),{type:'module'})
   worker.onerror=()=>fail('numeric')
   worker.onmessage=({data})=>{
     if(now!==token)return
     elapsed.value=(performance.now()-started)/1000
     if(data.error)return fail(data.error)
     if(data.progress)progress.value=data.progress
     if(data.row){
       const next={...bank.value}
       for(const item of data.samples){
         next[item.key]=item
         if(prior?.[item.key])used.value+=item.cells.filter(Boolean).length
       }
       bank.value=next
       rows.value=rows.value.concat(data.row)
       if(follow)index.value=rows.value.length-1
     }
     if(data.paused)paused.value=true
     if(data.done){
       if(!ml.value)cache.value={signature:signature(p.value),bank:{...(prior||{}),...bank.value}}
       stop();origin.value='done'
     }
   }
   worker.postMessage({p:toRaw(p.value),cache:prior})
 }catch{fail('numeric')}
}
async function open(file){
 reset()
 const now=token
 loading.value=true
 try{
   if(file?.name.endsWith('.json')){
     const q=clean(JSON.parse(await file.text()))
     if(now===token)p.value=q
     return
   }
   const blob=file||await (await fetch(withBase('/tools/dft-pf-sige.bin'))).blob()
   const data=await restore(blob)
   if(now!==token)return
   p.value=data.p;bank.value=data.bank;rows.value=data.rows;index.value=data.rows.length-1
   if(!file)cache.value={signature:signature(data.p),bank:data.bank}
   origin.value=file?'file':'sample'
 }catch{if(now===token)error.value=file?errors.input:errors.example}
 finally{if(now===token)loading.value=false}
}
onMounted(()=>open())
onUnmounted(()=>{token++;stop()})
const {frontmatter}=useData()
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
   <a class="tool-label" :href="withBase('/tools/multiscale#dft-pf')">← <span>マルチスケール計算</span></a>
   <h1>{{frontmatter.title}}</h1>
   <p class="tool-desc">組成分布から代表セルを選び、混合エネルギーを更新して相分離と均一化を追跡します。</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading id="dft-pf"/>
  <section class="setup">
   <div class="bar">
     <h2>計算条件</h2>
     <div class="row">
      <button :disabled="busy||loading" @click="open()">Si–Ge 計算例</button>
      <button :disabled="busy" @click="p=defaults()">初期設定</button>
      <button :disabled="!!problem" @click="save('sige.json',JSON.stringify(p,null,2),'application/json')">条件保存</button>
      <label v-if="!busy" class="btn">条件・結果読込<input type="file" accept=".json,.dpf" @change="e=>{if(e.target.files[0])open(e.target.files[0]);e.target.value=''}"></label>
     </div>
   </div>
   <fieldset :disabled="busy">
    <div class="quick">
     <label>セルの計算方式<select id="method" :value="p.method" @change="selectMethod($event.target.value)">
       <option value="dft">DFT · SCF</option><option value="nep">NEP89 · ML</option>
     </select></label>
     <label>初期構造<select id="shape" v-model="p.shape"><option v-for="(v,i) in shapes" :key="i" :value="i">{{v}}</option></select></label>
     <label>平均 Ge 原子分率<input id="mean" type="number" v-model.number="p.mean" step=".01"></label>
     <label>組織温度 (K)<input id="temperature" type="number" v-model.number="p.temperature"></label>
    </div>
    <div class="inputs">
     <label>自由エネルギーの構成<select id="renorm" v-model="p.renorm">
       <option :value="false">静的格子と配置エントロピー</option>
       <option :value="true">原子変位の繰り込み</option>
     </select></label>
     <label v-if="p.renorm">相対変位 δ (Å)<input type="number" min=".005" max=".2" step=".005" v-model.number="p.displace"></label>
     <label>畳み込み長 ℓ (nm)・0 で局所型<input id="ell" type="number" min="0" :max="p.length/4" step="any" v-model.number="p.ell"></label>
    </div>
    <p class="note" v-if="p.renorm">3 種のセルで変位の重みを求め、混合自由エネルギーとその曲率を更新します。PF 面上の点を選ぶと、その場所の拡散駆動力を分解できます。</p>
    <p v-if="ml" class="note">NEP89 はエネルギーと力を予測します。表示は格子・圧力・エネルギーに切り替わります。標準条件の切替時は温度・連成間隔・安定化係数も変更します。</p>
    <AutoProperties kind="alloy" :p="p" :s="row?.stats" @change="p=$event"/>
    <div class="row tabs">
     <button v-for="([name],i) in groups" :key="i" :aria-expanded="config===i" @click="config=config===i?-1:i">
      <span>{{ml&&i===1?'格子とポテンシャル':name}}</span> {{config===i?'−':'＋'}}
     </button>
     <button :aria-expanded="config===3" @click="config=config===3?-1:3"><span>条件セット</span> {{config===3?'−':'＋'}}</button>
     <label v-if="compatible" class="reuse"><input type="checkbox" id="reuse" v-model="reuse"><span>同じ電子計算条件の DFT 結果を再利用</span></label>
    </div>
    <div v-if="config>=0" class="config">
     <div v-if="config===3" class="row">
       <button v-for="(t,i) in setups" :key="i" @click="set(i)">{{t}}</button>
     </div>
     <div v-else class="inputs">
       <label v-if="config===1&&!ml">交換相関汎関数<select v-model="p.xc"><option>PBE</option><option>LDA</option></select></label>
       <label v-if="config===2">PF 一辺の格子数<select id="n" v-model="p.n"><option v-for="v in sizes" :key="v" :value="v">{{v}}</option></select></label>
       <template v-for="([key,title,unit,min,max,,kind],i) in groups[config][1]" :key="key">
        <label v-if="key!=='mean'&&key!=='temperature'&&!(key==='kappa'&&p.autoGradient)&&enabled(p,kind)&&!(ml&&config===1&&i>=3)">
         <span>{{title}}</span> <small>{{unit}}</small><input type="number" v-model.number="p[key]" :id="key" :min="min" :max="max" :step="integers.has(key)?1:'any'" :aria-invalid="problem===key">
        </label>
       </template>
     </div>
    </div>
   </fieldset>
   <p v-if="problem" class="problem" role="alert"><template v-if="badField">{{badField[1]}} · {{badField[3]}} – {{badField[4]}} {{badField[2]}}</template><template v-else>{{errors[problem]}}</template></p>
   <div class="runline">
    <div v-if="!problem" class="plan"><b>{{ml?'NEP89':p.xc+' · '+p.cut+' Ry · '+p.mesh+'³ k'}}</b>
     <span>PF {{p.n}} × {{p.n}} · {{p.length}} nm</span><span>{{p.steps}} × {{p.interval}} s = {{fmt(p.interval*p.steps)}} s</span>
    </div>
    <div class="row">
     <button v-if="busy" @click="worker.postMessage(paused?'resume':'pause');paused=false">{{paused?'再開':'一時停止'}}</button>
     <button class="launch" :disabled="!!problem" @click="busy?stop():run()">{{busy?'停止':'連成計算を実行'}}</button>
    </div>
   </div>
   <div v-if="busy" class="progress" role="status">
    <span v-if="paused">停止中</span>
    <span v-else-if="progress?.it">SCF · x = {{fmt(progress.key/p.parts)}} · {{tags[progress.j]}} <span v-if="progress.q!=null">δ = {{progress.q}} Å</span> · Iter. {{progress.it}} · Δρ {{fmt(progress.residual)}}</span>
    <span v-else-if="progress">PF · Step {{progress.index}} · Iter. {{progress.trial}}</span>
    <progress :max="p.steps" :value="rows.at(-1)?.stats.index??0"></progress>
    <small>{{elapsed.toFixed(1)}} s</small>
   </div>
   <p class="problem" role="alert" v-if="error">{{error}}</p>
  </section>
  <template v-if="row">
   <section class="timeline">
    <strong>{{origin==='sample'?'保存済みの DFT 計算例':origin==='done'?'計算完了':origin==='file'?'読込結果':'確定済みの結果'}}</strong>
    <small v-if="origin==='done'">{{elapsed.toFixed(2)}} s <span v-if="used">· <span>再利用セル数</span> {{used}}</span></small>
    <button :disabled="rows.length<2" @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
    <input type="range" min="0" :max="rows.length-1" :value="index" @input="pick(+$event.target.value)" aria-label="Step">
    <span>Step {{index}} / {{p.steps}} · PF {{fmt(row.stats.time)}} s</span>
   </section>
   <Milestones id="dft-pf" :rows="rows" :index="index" :p="p" @pick="pick"/>
   <Results :p="p" :bank="bank" :rows="rows" :index="index" @pick="pick"/>
  </template>
  <div v-else-if="!problem" class="before">
    <div>
      <h2>{{loading?'計算例の読込中':'計算前の初期構造'}}</h2>
      <p>{{busy?'代表セルの計算後、確定した組成分布を順に表示します。':'条件変更後は実行ボタンで再計算してください。'}}</p>
      <p>青は Si 側、黄は Ge 側です。標準例では小さな初期揺らぎが一度弱まり、相分離が進むと二つの濃度域に分かれます。</p>
    </div>
    <MapView :values="preview" channel="c" caption="X →  Y ↓" :scale="p.length" unit="" title="Ge" :probe="previewProbe" :step="0" @pick="previewProbe=$event"/>
  </div>
  <details class="method-note trace">
   <summary>大野かおる先生らの第一原理フェーズフィールド法と畳み込み</summary>
   <p>大野かおる先生らの FPPF 法では、空孔を含むクラスター展開と原子の短距離変位に対するポテンシャルの繰り込みから局所自由エネルギーを求め、有限差分で化学ポテンシャルを評価します。</p>
   <p>本ツールは原法のうち、変位を統計的に平均する発想を取り入れています。各代表組成の格子定数で副格子を一様に相対変位させ、中心と四面体の等価な 4 方向の正負を計 9 状態とします。個別原子の独立変位、空孔、配置相関、全フォノンは扱いません。</p>
   <p>ΔFⱼ = −(kᵦT/2) ln[(1 + 4 exp(−ΔE₋/kᵦT) + 4 exp(−ΔE₊/kᵦT))/9]<br>ΔL₀ = 2ΔF(SiGe) − ΔF(Si₂) − ΔF(Ge₂) · ΔG = x(1−x) ΔL₀ · Δμ = (1−2x) ΔL₀</p>
   <p>組成で変わる静的混合項にこの補正を加えます。初めに変位の重みを組織温度で決め、同一温度の計算中は固定します。NEP89 を選ぶと変位エネルギーも機械学習による推定です。</p>
   <p>空間畳み込みは別に選べる拡張です。ℓ が正なら周期格子上の熱核で組成を平滑化し、界面項にだけ用います。FFT はこの演算と時間積分を効率化します。ℓ = 0 では通常の勾配項を使います。</p>
   <p>拡張時は組成範囲やエネルギー条件に違反した場合、陰的な安定化係数を増やして再試行し、必要に応じて時間刻みを半減します。最大係数を確認し、速度の定量評価では時間刻みと格子幅への依存性を検証してください。</p>
   <p>x̄ = Kℓ ∗ x · K̂ℓ = exp(−ℓ²qₕ²/2) · μκ = 2κ(x − x̄)/ℓ² → −κ∇ₕ²x</p>
   <a href="https://pf.tombo.page/">Ohno Group · FPPF / CPF</a> · <a href="https://doi.org/10.1038/s41467-019-11248-z">Bhattacharyya, Sahara &amp; Ohno, Nature Communications 10, 3451 (2019), Eq. 4</a>
  </details>
  <Guide/><ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.reuse{display:flex;align-items:center;gap:6px;margin:0 0 0 auto}.reuse input{height:16px;width:16px;padding:0;appearance:auto}
.note{color:var(--muted);font-size:13px;margin-top:10px}
.method-note{margin-top:24px}.method-note p{margin:12px 0;line-height:1.85;overflow-wrap:anywhere}.method-note a{color:var(--accent);text-decoration:underline}
.before{display:grid;grid-template-columns:1fr min(50%,520px);margin:20px auto;gap:24px}
.before p{max-width:60ch;margin-top:12px}
.before h2{font-size:20px;font-weight:600}
@media(max-width:740px){.before{grid-template-columns:1fr}}
</style>
