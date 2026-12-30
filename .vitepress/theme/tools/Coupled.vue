<script setup>
import { computed, ref, shallowRef, onMounted, onUnmounted, watch } from 'vue'
import { withBase } from 'vitepress'
import { models } from './multiscale.mjs'
import { experiments, ranges } from './experiments.mjs'
import ToolFooter from './ToolFooter.vue'
import ScaleIllustration from './ScaleIllustration.vue'

const props=defineProps({id:{type:String,required:true}})
const id=props.id
const model=models.find(m=>m.id===id)
const exp=experiments[id], [min,max,initial]=ranges[id]
const material=ref(id==='md-pf'?0:1), shape=ref(0), drive=ref(initial), steps=ref(32)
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
}
function run() {
  clear()
  running.value=true
  function fail() { stop(); failed.value=true }
  try {
    worker=new Worker(new URL('./coupled.worker.mjs',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if(data.failed) return fail()
      if(data.step) progress.value=data.step
      if(data.result) {
        output.value=data.result
        index.value=steps.value-1
        stop()
      }
    }
    worker.onerror=fail
    worker.postMessage({id,material:material.value,shape:shape.value,drive:drive.value,steps:steps.value})
  } catch { fail() }
}
watch([material,shape,drive,steps],clear,{flush:'sync'})
function reset() {
  material.value=id==='md-pf'?0:1
  shape.value=0
  drive.value=initial
  steps.value=32
  metric.value=2
  run()
}
onMounted(run)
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
  if(!el) return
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
function download() {
  const rows=[['model','preset','geometry','drive','step','t',...exp.columns,'iterations','cuts','residual']]
  output.value.frames.forEach((f,i)=>rows.push([id,exp.options[material.value],exp.shapes[shape.value],
    drive.value,i+1,f.time,...f.values,f.iterations,f.cuts,f.error]))
  const blob=new Blob(['\uFEFF'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=id+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero"><div class="tool-wrap">
      <a class="tool-label" :href="withBase('/tools/multiscale#'+id)">← <span>マルチスケール計算</span></a>
      <h1>{{model.pair}} · {{exp.title}}</h1>
      <p class="tool-desc">{{exp.description}}</p>
    </div></header>
    <main class="tool-wrap tool-body">
      <div class="workbench">
        <section class="editor">
          <div class="bar"><h2>計算条件</h2><button class="action" @click="reset">初期設定</button></div>
          <div class="field"><label for="material">{{exp.preset}}</label>
            <select id="material" v-model="material"><option v-for="(opt,i) in exp.options" :key="opt" :value="i">{{opt}}</option></select></div>
          <div class="field"><label for="shape">{{exp.shape || '初期構造'}}</label>
            <select id="shape" v-model="shape"><option v-for="(opt,i) in exp.shapes" :key="opt" :value="i">{{opt}}</option></select></div>
          <div class="field"><label for="drive">{{exp.control}} <b>{{drive}}</b></label>
            <input id="drive" type="range" v-model.number="drive" :min="min" :max="max" step="0.01"></div>
          <div class="field"><label for="steps">ステップ数</label>
            <select id="steps" v-model="steps"><option v-for="n in [16,32,48]" :key="n" :value="n">{{n}}</option></select></div>
          <button class="launch" @click="running ? clear() : run()">{{running?'停止':'連成計算を実行'}}</button>
          <progress v-if="running" :value="progress" :max="steps"></progress>
          <p class="hint"><strong>無次元の縮約モデル</strong></p>
          <p v-if="id.includes('dft')" class="limit">二サイト格子密度汎関数模型です。実物質の第一原理計算には対応していません。</p>
          <p v-else class="limit">{{exp.limit || '面外せん断の二次元模型です。実材料の定量予測には使えません。'}}</p>
          <p v-if="failed" role="alert" class="problem">計算を完了できませんでした。初期設定で再試行してください。</p>
        </section>
        <section class="answers">
          <div class="bar"><h2>連成計算の結果</h2>
            <button class="action" v-if="output" @click="download">CSV ↓</button>
          </div>
          <div class="empty" v-if="!frame">
            <div><ScaleIllustration :model="id" :method="model.left.code"/><b>{{model.pair}}</b><ScaleIllustration :model="id" :method="model.right.code"/></div>
            <p role="status">{{running?'計算中':'条件を設定し、連成計算を実行してください。'}}</p>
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
              <label for="frame">Step {{index+1}} / {{steps}}</label><input id="frame" type="range" v-model.number="index" min="0" :max="steps-1">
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
            <p class="status"><span>反復回数</span> {{frame.iterations}} · <span>反復残差</span> {{frame.error.toExponential(2)}} · <span>刻み半減</span> {{frame.cuts}}</p>
          </template>
        </section>
      </div>
      <div class="guide">
        <details>
          <summary>計算原理とスケール間の受け渡し</summary>
          <p v-if="id.includes('dft')">二電子を二サイトに分配し、占有数を 1 ± q とします。Hartree 近似の E = −2t√(1−q²) + Δq + q² を最小化します。有効準位差 Δ + 2q と電荷の自己無撞着条件を二分法で解きます。</p>
          <p>{{exp.theory}}</p><p>{{exp.feedback}}</p>
          <p v-if="id.includes('llg')">LLG の歳差運動と減衰を中点で評価し、磁化の長さを1に規格化します。減衰係数は 0.55、交換項は 0.36∇²m です。反磁場は省略しています。</p>
          <p v-if="id.includes('fem') && id!=='md-fem'">16×16 セルを一次三角形に二分し、左右端の面外変位を指定します。自由節点の力の残差ノルムが 10⁻⁸ 以下になるまで共役勾配法で解きます。表示応力は τ_xz です。</p>
          <p v-if="id==='dft-pf'||id==='pf-llg'">組成の移動度は 0.96c(1−c) です。隣り合うセルの小さい方を共有し、等量の流出入を与えます。</p>
          <p v-if="exp.options[0]==='弱'">弱・中・強の係数 s は順に 0.65、1、1.35 です。</p>
        </details>
        <details>
          <summary>結果の読み方と検証方法</summary>
          <p>{{exp.check}}</p>
          <p>各ステップで状態量の最大変化が 10⁻⁵ 以下になるまで反復します。32回で収束しない場合は刻みを半減します。残差は最後の反復差で、実験値に対する誤差や平衡への到達度を表すものではありません。</p>
          <p v-if="exp.maps">色の範囲は全ステップで共通です。スライダーで時点を選択し、分布図とグラフを照合できます。局所応答は最終反復時の値です。</p>
        </details>
        <details>
          <summary>先行研究と本モデルの位置付け</summary>
          <p>以下の研究から物理量の選び方と連成の考え方を参考にしました。計算条件と係数はこの教材用に設定しています。</p>
          <p v-if="id.includes('dft')"><a href="https://arxiv.org/abs/1502.02194">Carrascal et al. (2015)</a> · <span>二サイト模型の密度汎関数理論</span></p>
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
