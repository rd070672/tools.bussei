<script setup>
import {downloadResult} from '../measure.mjs'
import { computed, ref, shallowRef, onMounted, onUnmounted, watch } from 'vue'
import { withBase } from 'vitepress'
import { models } from './multiscale.mjs'
import { studies } from './coupling/models.mjs'
import { experiments, ranges } from './experiments.mjs'
import ToolFooter from './ToolFooter.vue'
import ScaleIllustration from './ScaleIllustration.vue'

const props=defineProps({advanced:Boolean,id:{type:String,required:true}})
const id=props.id
const model=models.find(m=>m.id===id)
const advanced=props.advanced
defineEmits(['switch'])
const exp=advanced?studies[id]:experiments[id]
const [min,max,initial,increment=.01]=advanced?exp.range:ranges[id]
const defaultMaterial=advanced?exp.defaultMaterial:id==='md-pf'?0:1
const defaultSteps=advanced?exp.defaultSteps:32
const defaultLevel=advanced?exp.defaultLevel:0
const stepChoices=advanced?[...new Set([4,8,16,32,defaultSteps])].sort((a,b)=>a-b):[16,32,48]
const material=ref(defaultMaterial),shape=ref(id==='dft-md'&&advanced?1:0),drive=ref(initial),steps=ref(defaultSteps)
const seed=ref(17),level=ref(defaultLevel),phase=ref(null),code=ref('')
const residualUnit=advanced?({'md-pf':'K','md-fem':'Å','dft-md':'SCF'}[id]??''):''
const dft=id.startsWith('dft-'),atomic=id.startsWith('md-')
const n=computed(()=>!exp.maps?0:exp.grids?.[level.value]??(id==='md-pf'?32:16))
const options=()=>({id,material:material.value,shape:shape.value,drive:drive.value,steps:steps.value,
  seed:seed.value,level:exp.solverLevels?.[level.value]??level.value,n:n.value})
const running=ref(false), failed=ref(false), progress=ref(0), output=shallowRef(null)
const index=ref(0), metric=ref(2), frame=computed(()=>output.value?.frames[index.value])
const labels=[...exp.metrics,'反復残差']
const plots=computed(()=>exp.maps ? [metric.value] : [metric.value,metric.value===0?1:0])
let worker
function stop() {
  worker?.terminate()
  worker=null
  running.value=false
}
function clear() {
  stop()
  output.value=null
  failed.value=false
  progress.value=0
  phase.value=null
  code.value=""
}
function run() {
  clear()
  running.value=true
  function fail() { stop(); failed.value=true }
  try {
    worker=advanced?new Worker(new URL('./coupling/study.worker.mjs',import.meta.url),{type:'module'}):new Worker(new URL('./coupled.worker.mjs',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if(data.failed) {
        code.value=/^[a-zA-Z]+$/.test(data.code)?data.code:''
        return fail()
      }
      if(data.phase) phase.value=data
      if(data.step) phase.value=null
      if(data.step) progress.value=data.step
      if(data.result) {
        output.value=data.result
        index.value=steps.value-1
        stop()
      }
    }
    worker.onerror=fail
    worker.postMessage(options())
  } catch { fail() }
}
watch([material,shape,drive,steps,level,seed],clear,{flush:'sync'})
function reset() {
  material.value=defaultMaterial
  shape.value=advanced&&id==='dft-md'?1:0
  seed.value=17
  level.value=defaultLevel
  drive.value=initial
  steps.value=defaultSteps
  metric.value=2
  if(advanced) clear()
  else run()
}
onMounted(()=>{if(!advanced)run()})
onUnmounted(stop)
const fmt=x=>Math.abs(x)<1e-12 ? '0' : Math.abs(x)<.001 ? x.toExponential(2) : Number(x.toPrecision(4)).toString()
const value=(f,k)=>k===3 ? f.error : f.values[k]
function extent(a) {
  const low=Math.min(...a),high=Math.max(...a)
  const margin=Math.abs(high-low)<1e-9 ? Math.max(.001,Math.abs(low)*.01) : 0
  return [low-margin,high+margin]
}
const charts=computed(()=>plots.value.map(k=>{
  const data=output.value.frames.map(f=>value(f,k))
  const [lo,hi]=extent(data)
  const points=data.map((v,i)=>[101+395*i/(data.length-1),12+91*(hi-v)/(hi-lo)])
  return {k,lo,hi,points,line:points.map(p=>p.join(',')).join(' ')}
}))
const colors=[[35,37,97],[45,105,157],[22,166,162],[158,213,118],[255,227,112]]
const bounds=computed(()=>exp.maps.map((_,k)=>{
  let lo=Infinity,hi=-Infinity
  for(const f of output.value.frames) for(const x of f.fields[k]) if(x!=null){
    lo=Math.min(lo,x)
    hi=Math.max(hi,x)
  }
  return extent([lo,hi])
}))
// Fixed color range for every frame, including when scrubbing backwards.
function paint(el,k) {
  if(!el || !output.value) return
  const ctx=el.getContext('2d'), n=output.value.n, pixels=ctx.createImageData(n,n)
  const [lo,hi]=bounds.value[k]
  frame.value.fields[k].forEach((x,i)=>{
    if(x===null) return
    const f=4*(x-lo)/(hi-lo), j=Math.min(3,Math.floor(f))
    for(let c=0;c<3;c++) pixels.data[4*i+c]=colors[j][c]+(colors[j+1][c]-colors[j][c])*(f-j)
    pixels.data[4*i+3]=255
  })
  ctx.putImageData(pixels,0,0)
}
function download(mode='history') {
  const {frames,samples}=output.value
  const base=['model','preset','geometry','drive']
  const params=[id,exp.options[material.value],exp.shapes[shape.value],drive.value]
  if(advanced) {
    base.push('resolution','grid','seed','total_steps')
    params.push(exp.resolution[level.value],n.value,atomic?seed.value:'',steps.value)
  }
  const rows=[]
  if(mode==='fields'){
    rows.push([...base,'step','i','j',...exp.maps])
    frames.forEach((f,k)=>f.fields[0].forEach((v,i)=>{
      if(v!=null) rows.push([...params,k+1,i%n.value,Math.floor(i/n.value),v,f.fields[1][i]])
    }))
  }else if(mode==='electronic'){
    rows.push([...base,...(id==='dft-llg'?['mx','my','mz','E_ueV','Bx_T','By_T','Bz_T','moment_muB','scf_residual']:
      ['sample','lattice_A','cut_Ry','k_mesh','free_eV','iterations','scf_residual'])])
    for(const a of samples) rows.push([...params,...a])
  }else{
    rows.push([...base,'step',advanced?'t_'+exp.unit:'t',...exp.columns,'iterations','cuts','residual',...(exp.meta??[])])
    frames.forEach((f,i)=>rows.push([...params,i+1,f.time,...f.values,f.iterations,f.cuts,f.error,...(f.audit??[])]))
  }
  const blob=new Blob(['\uFEFF'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=id+(mode==='history'?'':'-'+mode)+'.csv'
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero"><div class="tool-wrap">
      <a class="tool-label" :href="withBase('/tools/multiscale#'+id)">← <span>マルチスケール計算</span></a>
      <h1><span>{{model.name}}</span> · {{exp.title}}</h1>
      <p class="tool-desc">{{exp.description}}</p>
    </div></header>
    <main class="tool-wrap tool-body">
      <div class="workbench">
        <section class="editor">
          <div class="switch">
            <button type="button" :aria-pressed="advanced" @click="$emit('switch',true)">物理モデル</button>
            <button type="button" :aria-pressed="!advanced" @click="$emit('switch',false)">軽量モデル</button>
          </div>
          <div class="bar"><h2>計算条件</h2><button class="action" @click="reset">初期設定</button></div>
          <div class="field"><label for="material">{{exp.preset}}</label>
            <select id="material" v-model="material"><option v-for="(opt,i) in exp.options" :key="opt" :value="i">{{opt}}</option></select></div>
          <div class="field"><label for="shape">{{exp.shape || '初期構造'}}</label>
            <select id="shape" v-model="shape"><option v-for="(opt,i) in exp.shapes" :key="opt" :value="i">{{opt}}</option></select></div>
          <div class="field"><label for="drive">{{exp.control}} <b>{{drive}}</b></label>
            <input id="drive" type="range" v-model.number="drive" :min="min" :max="max" :step="increment"></div>
          <div class="field"><label for="steps">ステップ数</label>
            <select id="steps" v-model="steps"><option v-for="n in stepChoices" :key="n" :value="n">{{n}}</option></select></div>
          <div v-if="advanced" class="field"><label for="level">数値計算条件</label>
            <select id="level" v-model="level"><option v-for="(x,i) in exp.resolution" :key="x" :value="i">{{x}}</option></select>
          </div>
          <div v-if="advanced&&atomic" class="field"><label for="seed">乱数シード</label>
            <select id="seed" v-model="seed"><option v-for="x in [17,59,131,257,523]" :key="x" :value="x">{{x}}</option></select>
          </div>
          <button class="launch"  @click="running ? clear() : run()">{{running?'停止':'連成計算を実行'}}</button>
          <progress v-if="running" :value="progress" :max="steps"></progress>
          <template v-if="advanced">
            <p v-if="dft" class="hint">平面波 DFT は数分以上かかる場合があります。まず少ないステップ数で収束を確認してください。</p>
            <p class="hint">{{exp.limit}}</p>
          </template>
          <template v-else><p class="hint"><strong>無次元の縮約モデル</strong></p>
          <p v-if="id.includes('dft')" class="limit">二サイト格子密度汎関数模型です。実物質の第一原理計算には対応していません。</p>
          <p v-else class="limit">{{exp.limit || '面外せん断の二次元模型です。実材料の定量予測には使えません。'}}</p>
          </template>
          <p v-if="failed" role="alert" class="problem">計算を完了できませんでした。初期設定で再試行してください。</p>
          <code v-if="code">{{code}}</code>
        </section>
        <section class="answers">
          <div class="bar"><h2>連成計算の結果</h2>
            <div class="files" v-if="output">
              <button class="action" @click="download()">CSV ↓</button>
              <button v-if="advanced && exp.maps" class="action" @click="download('fields')">分布 CSV ↓</button>
              <button v-if="output.samples" class="action" @click="download('electronic')">電子状態 CSV ↓</button>
            </div>
          </div>
          <div class="empty" v-if="!frame">
            <div><ScaleIllustration :model="id" :method="model.left.code"/><b>{{model.pair}}</b><ScaleIllustration :model="id" :method="model.right.code"/></div>
            <p role="status">{{running?'計算中':'条件を設定し、連成計算を実行してください。'}}</p>
            <p v-if="advanced&&running">Step {{progress}} / {{steps}}
              <span v-if="phase"> · {{phase.phase.toUpperCase()}} {{phase.count}} <template v-if="phase.it"> / Iter. {{phase.it}}</template></span>
            </p>
            <div v-if="advanced&&!running" class="flow"><span>{{exp.exchange[0]}}</span> →<br>← <span>{{exp.exchange[1]}}</span></div>
          </div>
          <template v-else>
            <div class="maps" v-if="exp.maps">
              <figure v-for="(label,k) in exp.maps" :key="k">
                <figcaption>{{label}}</figcaption>
                <canvas :ref="el=>paint(el,k)" :width="output.n" :height="output.n" role="img" :aria-label="label"></canvas>
                <div class="scale">{{fmt(bounds[k][0])}}<i></i>{{fmt(bounds[k][1])}}</div>
              </figure>
            </div>
            <div class="timeline">
              <label for="frame">Step {{index+1}} / {{steps}} <span v-if="advanced && exp.unit!=='step'"> · {{fmt(frame.time)}} {{exp.unit}}</span></label><input id="frame" type="range" v-model.number="index" min="0" :max="steps-1">
            </div>
            <select v-model="metric" aria-label="履歴の表示項目">
              <option v-for="(label,i) in labels" :key="label" :value="i">{{label}}</option>
            </select>
            <figure v-for="chart in charts" :key="chart.k" class="plot">
              <figcaption>{{labels[chart.k]}} <b>{{fmt(value(frame,chart.k))}}</b></figcaption>
              <svg viewBox="0 0 516 130" role="img" :aria-label="labels[chart.k]">
                <path d="M101 12 H496 M101 58 H496 M101 103 H496" stroke="var(--line)" fill="none"/>
                <text x="93" y="18" text-anchor="end">{{fmt(chart.hi)}}</text>
                <text x="93" y="106" text-anchor="end">{{fmt(chart.lo)}}</text>
                <text x="101" y="126">1</text><text x="270" y="126">Step</text><text x="496" y="126" text-anchor="end">{{steps}}</text>
                <polyline :points="chart.line" stroke="var(--accent)" stroke-width="2.4" fill="none"/>
                <line :x1="chart.points[index][0]" :x2="chart.points[index][0]" y1="8" y2="105" stroke="currentColor" stroke-dasharray="3 4"/>
                <circle :cx="chart.points[index][0]" :cy="chart.points[index][1]" r="5" fill="var(--accent)"/>
              </svg>
            </figure>
            <div class="stats"><span v-for="(v,i) in frame.values" :key="i">{{labels[i]}} <b>{{fmt(v)}}</b></span></div>
            <p class="status"><span>反復回数</span> {{frame.iterations}} · <span>反復残差</span> {{frame.error.toExponential(2)}} {{residualUnit}} · <span>刻み半減</span> {{frame.cuts}}</p>
            <dl v-if="advanced" class="audit"><div v-for="(label,i) in exp.audit" :key="i">
              <dt>{{label}}</dt><dd>{{Number(frame.audit[i].toPrecision(6))}}</dd>
            </div></dl>
          </template>
        </section>
      </div>
      <div class="guide">
        <details>
          <summary>計算原理とスケール間の受け渡し</summary>
          <template v-if="advanced">
            <p>{{exp.theory}}</p><p>{{exp.feedback}}</p>
            <p v-if="dft">平面波基底・GTH 擬ポテンシャル・PBE 汎関数を使います。電子状態 CSV で SCF 残差と電子計算の試行点を確認できます。</p>
            <p v-if="atomic">原子間力を EAM で求め、速度 Verlet 法で積分します。10 fs ごとに温度を調整し、反復中は同じ初期配置と速度を使用します。</p>
            <p v-if="id.includes('llg')">64 nm 角、厚さ 3 nm の薄膜で交換・異方性・外場・反磁場を合成します。反磁場は直方体セルのテンソルをゼロ埋め FFT で畳み込みます。減衰係数は 0.25 です。</p>
            <p v-if="id.includes('fem') && !atomic">平面応力の一次三角形要素を使います。左右端の横変位と左下の一点の縦変位を指定します。力の残差は自由節点の不釣り合いを要素寸法と板厚で割った最大値です。</p>
          </template>
          <template v-else>
          <p v-if="id.includes('dft')">二電子を二サイトに分配し、占有数を 1 ± q とします。Hartree 近似の E = −2t√(1−q²) + Δq + q² を最小化します。有効準位差 Δ + 2q と電荷の自己無撞着条件を二分法で解きます。</p>
          <p>{{exp.theory}}</p><p>{{exp.feedback}}</p>
          <p v-if="id.includes('llg')">LLG の歳差運動と減衰を中点で評価し、磁化の長さを1に規格化します。減衰係数は 0.55、交換項は 0.36∇²m です。反磁場は省略しています。</p>
          <p v-if="id.includes('fem') && id!=='md-fem'">16×16 セルを一次三角形に二分し、左右端の面外変位を指定します。自由節点の力の残差ノルムが 10⁻⁸ 以下になるまで共役勾配法で解きます。表示応力は τ_xz です。</p>
          <p v-if="id==='dft-pf'||id==='pf-llg'">組成の移動度は 0.96c(1−c) です。隣り合うセルの小さい方を共有し、等量の流出入を与えます。</p>
          <p v-if="exp.options[0]==='弱'">弱・中・強の係数 s は順に 0.65、1、1.35 です。</p>
          </template>
        </details>
        <details>
          <summary>結果の読み方と検証方法</summary>
          <p>{{exp.check}}</p>
          <p v-if="advanced">反復残差は最終反復の状態差です。原子系では界面温度または開口変位、第一原理分子動力学では SCF 残差を表示します。実験値との差は別途検証が必要です。</p>
          <p v-else>各ステップで状態量の最大変化が 10⁻⁵ 以下になるまで反復します。32回で収束しない場合は刻みを半減します。残差は最後の反復差で、実験値に対する誤差や平衡への到達度を表すものではありません。</p>
          <p v-if="exp.maps">色の範囲は全ステップで共通です。スライダーで時点を選択し、分布図とグラフを照合できます。局所応答は最終反復時の値です。</p>
        </details>
        <details>
          <summary>先行研究と本モデルの位置付け</summary>
          <p>以下の研究から物理量の選び方と連成の考え方を参考にしました。計算条件と係数はこの教材用に設定しています。</p>
          <p v-if="advanced && dft"><a href="https://github.com/cp2k/cp2k/blob/3204c26a83ab3e7c466e478049d53a63bf2e7866/data/GTH_POTENTIALS">CP2K · GTH_POTENTIALS</a></p>
          <p v-if="advanced && atomic"><a :href="withBase('/tools/eam/README.txt')">EAM · CuNi.eam.alloy / Al_jnp.eam</a></p>
          <p v-if="advanced && id.includes('llg')"><a href="https://math.nist.gov/oommf/oommf_tutorial/oommf_tutorial-20200526.pdf">NIST · OOMMF</a></p>
          <p v-if="!advanced && dft"><a href="https://arxiv.org/abs/1502.02194">Carrascal et al. (2015)</a> · <span>二サイト模型の密度汎関数理論</span></p>
          <p v-for="[title,href,note] in exp.papers" :key="href"><a :href="href">{{title}}</a> · {{note}}</p>
          <p><a href="https://doi.org/10.1103/PhysRevB.67.092101">E, Engquist &amp; Huang (2003)</a> · <span>局所計算によるマクロモデルの補完</span></p>
        </details>
      </div>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.workbench{grid-template-columns:minmax(290px,34%) minmax(0,1fr)}
.tool-label:hover,.guide a{text-decoration:underline}
.launch{margin-top:22px;width:100%;border-radius:9px;padding:12px;background:var(--vp-c-brand-3);color:white;font-weight:650}
progress{width:100%}
.files{display:flex;flex-wrap:wrap;gap:6px}
.audit{margin:10px 0 0}
.audit div{padding:6px 0}
.audit dt,.audit dd{font-size:13px}
.empty .flow{display:block;margin:22px auto;color:var(--accent);font-size:14px}
.timeline{flex-wrap:wrap}
.timeline input{flex:1 0 90px}
.limit,.status,.scale,.stats{font-size:13px;color:var(--muted);line-height:1.65}
.limit{margin-top:4px}
.maps,.stats{display:grid;grid-template-columns:1fr 1fr;gap:18px}
figure{margin:0;min-width:0}
figcaption{font-size:14px;font-weight:600;margin-bottom:6px}
canvas{width:100%;max-width:248px;aspect-ratio:1;display:block;margin:auto;image-rendering:pixelated;border-radius:6px}
.maps figure{text-align:center}
.scale,.timeline,.empty div{display:flex;align-items:center;gap:10px;justify-content:center}
.scale{margin:4px auto 0;max-width:248px;font-size:12px}
.scale i{flex:1;height:6px;background:linear-gradient(to right,#232561,#2d699d,#16a6a2,#9ed576,#ffe370)}
.timeline label{flex:none;margin:0}
input[type=range]{padding:0;border:0;cursor:pointer}
.timeline{margin:6px 0}
.plot{margin:14px auto}
.plot svg{width:100%;max-height:156px;fill:currentColor;font-size:15px}
.stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.stats b{display:block;font-size:16px;color:var(--vp-c-text-1)}
.status{margin-top:10px;border-top:1px solid var(--line);padding-top:10px}
figcaption b,label b{float:right;color:var(--accent)}
.empty{padding:12% 0;text-align:center;color:var(--muted)}
.empty svg{width:28%}
.guide{margin:28px auto 38px}
details{border-bottom:1px solid var(--line);padding:16px 4px}
summary{font-weight:650;cursor:pointer}
.guide p{margin:12px 0;font-size:15px;line-height:1.85}
.guide a{color:var(--accent)}
@media(max-width:767px){
  .workbench{grid-template-columns:1fr}
  .maps{gap:10px}
  .stats,.status{font-size:12px}
  .stats b{font-size:14px}
  .maps figcaption{font-size:13px}
  .plot svg{font-size:17px}
}
</style>
