<script setup>
import {downloadResult} from '../../../measure.mjs'
import Reading from '../Reading.vue'
import {ref,shallowRef,computed,onMounted,onUnmounted} from 'vue'
import {withBase,useData} from 'vitepress'
import {defaults,fields,shapes,initial,plan} from './config.mjs'
import {profile,summary,csv,xyz} from './analysis.mjs'
import ToolFooter from '../../ToolFooter.vue'
import Particle from './Particle.vue'
import Plot from '../front/Plot.vue'

const form=ref({...defaults}),job=computed(()=>plan(form.value))
const active=ref(defaults),info=computed(()=>plan(active.value))
const frames=shallowRef([]),index=ref(0),frame=computed(()=>frames.value[index.value])
const busy=ref(false),paused=ref(false),example=ref(false),loading=ref(true),error=ref(false)
const playing=ref(false),width=ref(1.5),start=ref(41),advanced=ref(false)
const fmt=(v,k=2)=>Number.isFinite(v)?v.toFixed(k):'—'
const data=computed(()=>profile(frame.value,width.value))
const stats=computed(()=>summary(frames.value,start.value))
const radius=computed(()=>{
  const r=frames.value[0].r
  let max=0
  for(let j=0;j<r.length;j+=3)max=Math.max(max,Math.hypot(r[j],r[j+1],r[j+2]))
  return max
})
const history=computed(()=>Object.fromEntries(['index','surface','core','energy','temp','alpha','rate','mdCu','mcCu','du']
  .map(key=>[key,frames.value.map(f=>f[key])])))
const english=ref(false)
let worker,timer,waiting=false
function select(i){
  clearInterval(timer)
  playing.value=false
  index.value=i
}
function play(){
  if(playing.value)return select(index.value)
  if(index.value===frames.value.length-1)index.value=0
  playing.value=true
  timer=setInterval(()=>{
    if(index.value>=frames.value.length-1)select(index.value)
    else index.value++
  },110)
}
function stop(){
  worker?.terminate()
  worker=null
  busy.value=paused.value=waiting=false
}
function pause(){
  paused.value=!paused.value
  if(!paused.value&&waiting){waiting=false;worker.postMessage(null)}
}
function fail(e){
  console.warn(e)
  error.value=true
  stop()
}
function run(){
  if(busy.value||loading.value||!job.value||job.value.tooLarge)return
  select(0)
  error.value=example.value=false
  active.value={...form.value}
  frames.value=[]
  start.value=Math.floor(active.value.blocks/2)+1
  busy.value=true
  try{
    worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
    const current=worker
    worker.onerror=e=>{if(worker===current)fail(e)}
    worker.onmessage=({data})=>{
      if(worker!==current)return
      if(data.error)return fail(data.error)
      frames.value=[...frames.value,data.frame]
      index.value=data.frame.index
      if(index.value===active.value.blocks)return stop()
      if(paused.value)waiting=true
      else worker.postMessage(null)
    }
    worker.postMessage({...active.value})
  }catch(e){fail(e)}
}
onMounted(async()=>{
  english.value=document.documentElement.lang.startsWith('en')||location.pathname.startsWith('/en/')
  try{
    const response=await fetch(withBase('/tools/md-mc.bin'))
    if(!response.ok)throw Error('archive')
    const saved=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
    if(JSON.stringify(saved.p)!==JSON.stringify(defaults)||saved.frames.length!==defaults.blocks+1)throw Error('settings')
    for(const f of saved.frames)for(const k of ['r','u','types','preTypes','cn'])
      f[k]=new (k==='r'||k==='u'?Float32Array:Uint8Array)(f[k])
    frames.value=saved.frames
    index.value=defaults.blocks
    example.value=true
  }catch(e){fail(e)}finally{loading.value=false}
})
onUnmounted(()=>{stop();clearInterval(timer)})
function save(ext){
  const content=ext==='csv'?csv(frames.value):ext==='xyz'?xyz(frames.value):JSON.stringify(active.value,null,2)
  const a=document.createElement('a')
  a.download='CuNi-'+active.value.seed+'.'+ext
  a.href=URL.createObjectURL(new Blob(Array.isArray(content)?content:[content],{type:'text/plain'}))
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
const {frontmatter}=useData()
</script>
<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <a class="tool-label" :href="withBase('/tools/multiscale#md-mc')">← <span>マルチスケール計算</span></a>
    <h1>{{frontmatter.title}}</h1>
    <p class="tool-desc">自由なナノ粒子の熱振動と原子種交換を交互に計算し、表面と内部の Cu 濃度を追跡します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
  <Reading id="md-mc"/>
    <form class="setup" @submit.prevent="run">
      <fieldset :disabled="busy">
        <div class="quick">
          <label>粒子形状<select v-model="form.shape"><option v-for="(v,k) in shapes" :key="k" :value="k">{{v}}</option></select></label>
          <label>初期配置<select v-model="form.initial"><option v-for="(v,k) in initial" :key="k" :value="k">{{v}}</option></select></label>
          <label v-for="k in ['cu','T','size','blocks','steps','trials']" :key="k">
            <span>{{fields[k][0]}} {{fields[k][4]}}</span>
            <input type="number" v-model.number="form[k]" :min="fields[k][1]" :max="fields[k][2]" :step="fields[k][3]" required>
          </label>
        </div>
        <details class="config" :open="advanced" @toggle="advanced=$event.target.open">
          <summary>格子・熱浴・表面判定・乱数</summary>
          <div class="inputs">
            <label v-for="k in ['a','dt','tau','cut','maxCN','seed']" :key="k">
              <span>{{fields[k][0]}} {{fields[k][4]}}</span>
              <input type="number" v-model.number="form[k]" :min="fields[k][1]" :max="fields[k][2]" :step="fields[k][3]" required>
            </label>
          </div>
          <p class="caption">サイズ指数 m は立方八面体の殻数です。正八面体の頂点は中心から ma、球の切り出し半径は ma/√2 です。初期格子定数 a は全形状で共通です。</p>
        </details>
      </fieldset>
      <div class="runline">
        <div class="plan" v-if="job"><b>N = {{job.n}}</b><span>Cu {{job.cu}} · Ni {{job.n-job.cu}}</span><span>MD {{fmt(job.ps,3)}} ps</span><span>MC × {{job.trials*form.blocks}}</span></div>
        <div class="row">
          <template v-if="busy">
            <button type="button" @click="pause">{{paused?'再開':'一時停止'}}</button>
            <button type="button" @click="stop">停止</button>
          </template>
          <template v-else>
            <button type="button" @click="form={...defaults}">初期設定</button>
            <button class="launch" type="submit" :disabled="loading||!job||job.tooLarge">連成計算を実行</button>
          </template>
        </div>
      </div>
      <p v-if="!job" role="alert">入力範囲と刻み幅を確認してください。</p>
      <p v-else-if="job.tooLarge" role="alert">保存する原子数の合計が150万を超えます。サイズかブロック数を減らしてください。</p>
      <div class="progress" v-if="busy"><progress :value="index" :max="active.blocks"/>{{index}} / {{active.blocks}}</div>
      <p v-if="loading">計算例を読み込み中</p>
      <p v-if="error" role="alert">読み込みまたは計算に失敗しました。通信と設定を確認し、再実行してください。</p>
    </form>
    <template v-if="frame">
      <section class="analysis">
        <div class="runline">
          <b v-if="example">計算例</b><b v-else-if="busy">計算中</b><b v-else-if="frames.length<=active.blocks">途中結果</b><b v-else>計算結果</b>
          <span>{{shapes[active.shape]}} · {{initial[active.initial]}} · N {{info.n}} · Cu {{fmt(100*info.cu/info.n)}} at.% · {{active.T}} K · Seed {{active.seed}}</span>
          <div class="row"><button @click="save('csv')">CSV</button><button @click="save('xyz')">XYZ</button><button @click="save('json')">JSON</button></div>
        </div>
        <div class="timeline">
          <button :disabled="busy" @click="select(0)">|◀</button>
          <button :disabled="busy" @click="play">{{playing?'停止':'再生'}}</button>
          <input type="range" min="0" :max="frames.length-1" :value="index" :disabled="busy" @input="select(+$event.target.value)" aria-label="連成ブロック">
          <button :disabled="busy" @click="select(frames.length-1)">▶|</button>
          <strong>Block {{index}} / {{frames.length-1}}</strong><span>MD {{fmt(frame.ps,3)}} ps · MC × {{index*info.trials}}</span>
        </div>
        <div class="pairing">
          <Particle :frame="frame" :p="active" :radius="radius"/>
          <div class="profiles">
            <div class="numbers">
              <div>表面 Cu<b>{{fmt(frame.surface)}} %</b><small>CN ≤ {{active.maxCN}} · {{frame.cs}} / {{frame.ns}}</small></div>
              <div>内部 Cu<b>{{fmt(frame.core)}} %</b><small>CN &gt; {{active.maxCN}} · {{info.cu-frame.cs}} / {{info.n-frame.ns}}</small></div>
              <div>表面濃縮率<b>{{fmt(frame.surface===null?null:frame.surface*info.n/(100*info.cu))}} ×</b><small>r &lt; {{active.cut}} Å</small></div>
            </div>
            <div v-if="frame.ns" class="caption capacity">
              <span>{{english?'Surface Cu limit from atom counts':'原子数から決まる表面 Cu 濃度の上限'}}</span>
              <b>{{fmt(Math.min(100,100*info.cu/frame.ns))}} at.%</b>
              <span> · min(1, {{info.cu}} / {{frame.ns}})</span>
            </div>
            <Plot :x="history.index" :y="history.core" :other="history.surface" :selected="index" title="Cu 濃度 · 表面（破線）／内部" axis="Block" unit="at.%" :bounds="[0,100]" @pick="!busy&&select($event)"/>
            <div class="row"><span>球殻の幅</span><select v-model.number="width" aria-label="球殻の幅"><option v-for="w in [.5,1,1.5,2,2.5,3]" :value="w">{{w}} Å</option></select></div>
            <Plot :x="data.shells.map(b=>(b.k+.5)*width)" :y="data.shells.map(b=>b.x)" :selected="data.shells.length-1" :title="english?'Radial Cu fraction':'球殻別の組成分布'" axis="r (Å)" unit="at.%" :bounds="[0,100]" color="#d3792d"/>
          </div>
        </div>
        <p class="caption">表面は配位数で定義します。球殻は幾何中心からの距離で分け、空の区間は省きます。グラフでブロックを選択できます。</p>
        <p role="alert" v-if="frame.isolated||!frame.ns||frame.ns===info.n">孤立原子があるか、表面と内部を分離できません。構造と判定距離を確認してください。</p>
        <details class="trace"><summary>球殻別・配位数別の原子数と組成</summary>
          <div class="pairing">
            <div v-for="s in ['shells','byCN']" class="scroll"><table>
              <thead><tr><th>{{s==='shells'?'r (Å)':'CN'}}</th><th>N</th><th>Cu</th><th>Ni</th><th>Cu at.%</th></tr></thead>
              <tbody><tr v-for="b in data[s]" :key="b.k"><td>{{s==='shells'?b.k*width+' – '+(b.k+1)*width:b.k}}</td><td>{{b.n}}</td><td>{{b.cu}}</td><td>{{b.n-b.cu}}</td><td>{{fmt(b.x)}}</td></tr></tbody>
            </table></div>
          </div>
        </details>
      </section>
      <section class="analysis">
        <h2>偏析の進行とエネルギー収支</h2>
        <div class="pairing">
          <Plot v-for="[key,label,unit] in [['mcCu','表面 Cu の変化 · MD（破線）／MC','pt'],['alpha','短範囲規則度 α₁',''],['temp','瞬間温度','K'],['energy','ポテンシャルエネルギー','eV/atom'],['rate','交換受理率','%'],['du','交換による全エネルギー差','eV']]" :key="key" :x="history.index" :y="history[key]" :other="key==='mcCu'?history.mdCu:undefined" :title="label" :unit="unit" :selected="index" axis="Block" @pick="!busy&&select($event)"/>
        </div>
        <p class="caption">MD では配位数による表面の再分類、MC では座標を固定した交換の寄与を示します。両者の和が各ブロックの表面濃度変化です。</p>
        <div class="plan">
          <span>Block {{index}} · <span>受理数</span> {{frame.accepted}} / {{index?info.trials:0}}</span>
          <span>ΔU &gt; 0 · {{frame.uphill}}</span>
          <span>max |ΔU − ΣδU| = {{stats.residual.toExponential(2)}} eV</span>
        </div>
        <div class="row average">
          <label>平均開始ブロック<input type="number" min="1" :max="active.blocks" step="1" v-model.number="start"></label>
          <template v-if="Number.isInteger(start)&&start>0&&stats.n">
            <span>Block {{start}} – {{frames.length-1}}</span>
            <span><span>表面 Cu</span> {{fmt(stats.surface)}} %</span>
            <span><span>内部 Cu</span> {{fmt(stats.core)}} %</span>
            <span>{{fmt(stats.temp,1)}} K</span>
            <span v-if="stats.n>1"><span>表面 Cu の前半／後半平均</span> {{fmt(stats.first)}} / {{fmt(stats.last)}} %</span>
          </template>
          <span v-else>平均区間が未確定です。</span>
        </div>
        <p class="caption">平均は保存済みブロックの算術平均です。前後半の差に加え、初期配置・乱数・計算長を変えて結果の安定性を確認してください。</p>
      </section>
    </template>
    <section class="analysis theory">
      <h2>計算原理と適用範囲</h2>
      <p>交換は平衡配置の探索を加速します。MD の積算時間から偏析速度や拡散係数を推定することはできません。</p>
      <details><summary>多体ポテンシャルと熱振動</summary>
        <p class="formula">U = Σᵢ Fₛᵢ(Σⱼ≠ᵢ ρₛⱼ(rᵢⱼ)) + Σᵢ&lt;ⱼ φₛᵢₛⱼ(rᵢⱼ)</p>
        <p>自由境界の三次元 FCC 粒子を Onat–Durukanoğlu の Cu–Ni EAM で計算します。近傍原子からの電子密度に依存する埋め込み項と対相互作用を用い、負の勾配から力を求めます。</p>
        <p>初速度は Maxwell 分布から生成します。Langevin 熱浴を BAOAB 分割で積分し、並進運動量を除いた 3N−3 自由度で温度を算出します。配位判定距離は解析専用で、力の計算には EAM の遮断距離 6.394 Å を使います。</p>
      </details>
      <details><summary>組成保存型 Metropolis 交換</summary>
        <p class="formula">P = min(1, exp(−δU / kᵦT))</p>
        <p>Cu と Ni を各一個ずつ一様に選びます。交換する二原子とその近傍の電子密度・埋め込み項、関連する全対のエネルギー差を求めます。受理時は速度も元素とともに交換し、運動エネルギーと運動量を保存します。</p>
        <p>各ブロック末に全系のエネルギーと力を再計算し、受理した差分の総和との誤差が 10⁻⁶ eV 以上なら停止します。交換後の力を次の MD に渡します。</p>
      </details>
      <details><summary>表面濃縮率と短範囲規則度</summary>
        <p class="formula">S = x(Cu | surface) / x(Cu)　·　α₁ = 1 − P(Ni | Cu) / x(Ni)</p>
        <p>濃縮率が 1 を超えると表面が全体より Cu に富みます。Warren–Cowley 指標には Cu を中心とする近接結合中の Ni の割合を用います。正の値は異種結合の不足を示し、粒子内の組成勾配にも影響されます。</p>
        <p>低配位の欠陥や孤立原子も表面に含まれます。融解や大きな再構成がある場合は、断面と半径分布を併せて確認してください。酸化・吸着・基板・明示的な磁性は扱いません。</p>
        <p>CSV は各ブロックの統計量、XYZ は交換後の全軌跡と交換前の元素、JSON は実行時の設定です。位置番号は原子種交換をまたいだ元素の追跡には使えません。</p>
      </details>
      <details><summary>先行研究とポテンシャル</summary>
        <p>Cu/Ni 粒子の MD・Metropolis 連成を参考にしています。ポテンシャルと計算条件を独自に選んでおり、論文の数値を再現する設定ではありません。</p>
        <p><a href="https://doi.org/10.1103/PhysRevB.91.245401">Hennes et al., Phys. Rev. B 91, 245401 (2015)</a></p>
        <p><a href="https://doi.org/10.1088/0953-8984/26/3/035404">Onat &amp; Durukanoğlu, J. Phys. Condens. Matter 26, 035404 (2014)</a> · <a :href="withBase('/tools/eam/CuNi.eam.alloy')">CuNi.eam.alloy</a></p>
      </details>
    </section>
    <ToolFooter/>
  </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
summary{cursor:pointer;font-weight:600}
details,.average{margin-top:16px;border-top:1px solid var(--line);padding:14px 0}
.theory p{font-size:14px;line-height:1.85;margin:12px 0}
.formula{background:var(--vp-c-bg-soft);padding:12px;border-radius:8px;overflow:auto}
.theory a{color:var(--accent);text-decoration:underline}
h2{font-size:20px;margin-bottom:18px}
.analysis .runline{border:0;padding:0;font-size:14px}
.analysis .runline b,.numbers b{color:var(--accent)}
.profiles{display:grid;align-content:space-between;gap:10px;min-width:0}
.numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.numbers>div{border-radius:10px;background:var(--vp-c-bg-soft);padding:10px;font-size:13px}
.numbers b{display:block;font-size:clamp(16px,2vw,23px);margin:5px 0}
.average{font-size:14px;gap:16px}
.average input{width:80px;margin-left:8px}
[role=alert]{color:var(--vp-c-danger-1)}
.scroll{overflow:auto}
table{min-width:310px}
.pairing>*{min-width:0}
.caption{margin:14px 0}
.caption.capacity{margin:0}
.capacity b{color:var(--vp-c-text-1);margin-left:6px}
@media(max-width:740px){.numbers>div{padding:6px;font-size:12px}.numbers small{font-size:11px}}
</style>
