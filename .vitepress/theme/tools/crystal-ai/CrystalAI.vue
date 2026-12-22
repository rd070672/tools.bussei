<script setup>
import {ref,shallowRef,computed,onMounted,onBeforeUnmount,watch} from 'vue'
import {useData} from 'vitepress'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import {destinations,openStructure} from '../structure-transfer.mjs'
import {Viewer} from '../../../../src/public/tools/crystal/render.mjs'
import {parameters,supercell} from '../../../../src/public/tools/crystal/cell.mjs'
import {exportCIF,exportPOSCAR} from '../../../../src/public/tools/crystal/export.mjs'
import {candidate,decoded,build,metrics,reference,formula,subscript,diffraction} from './analysis.mjs'
import examples from './examples.json'
import demo from './demo.json'
import gth from '../dft/gth.json'

const {frontmatter,isDark}=useData()
const mode=ref('live'), material=ref('Fe3GeTe2'), count=ref(2), n=ref(6), seed=ref(43)
const index=ref(1), frame=ref(10), playing=ref(false), repeat=ref(true), compare=ref(0)
const canvas=ref(), colors=ref([]), busy=ref(false), progress=ref(0), message=ref(''), error=ref('')
const live=shallowRef(demo.map((f,i)=>candidate(f,42+i))), initial=live.value
const stored=computed(()=>examples[material.value].map((info,i)=>{
  const model=build(info)
  model.credit='Chemeleon-DNG CSP Alex-MP-20 '+material.value+' #'+(i+1)+' seed '+(info.seed??20261204)+' | unrelaxed'
  return {model,stats:metrics(model),info}
}))
const rows=computed(()=>mode.value==='live'?live.value:stored.value)
const selected=computed(()=>rows.value[index.value]??rows.value[0])
const known=computed(()=>mode.value==='examples'?reference(material.value):null)
const last=computed(()=>(selected.value.frames?.length??1)-1)
const pending=computed(()=>last.value!==frame.value)
const shown=computed(()=>{
  if(!pending.value)return selected.value.model
  try{return decoded(selected.value.frames[frame.value])}catch{return null}
})
const params=computed(()=>parameters(selected.value.model.base))
const unavailable=computed(()=>[...new Set(selected.value.model.atoms.filter(a=>!Object.hasOwn(gth.PBE,a.s)).map(a=>a.s))])
const fixed=(x,p=2)=>Number.isFinite(x)?x.toFixed(p):'—'
const title=r=>subscript(r.info?material.value:formula(r.model))
const spectra=computed(()=>{
  const second=compare.value===-1?known.value:rows.value[compare.value]?.model
  return [selected.value.model,second].map(model=>{
    if(!model)return null
    try{return diffraction(model)}catch{return null}
  })
})
let view, worker, timer
function redraw(){
  if(!view)return
  if(!shown.value){colors.value=[];return}
  const current=repeat.value?supercell(shown.value,[2,2,2]):shown.value
  const scene=view.set(current,{dark:isDark.value,edges:true,bonds:true,boundary:false,size:1.42,labels:false})
  colors.value=Array.from(scene.colors)
}
onMounted(()=>{view=new Viewer(canvas.value);redraw()})
watch([shown,repeat,isDark],redraw,{flush:'post'})
function stopPlay(){clearInterval(timer);playing.value=false}
function play(){
  if(playing.value){stopPlay();return}
  if(!pending.value)frame.value=0
  playing.value=true
  timer=setInterval(()=>{if(++frame.value>=last.value)stopPlay()},450)
}
function choose(i){
  stopPlay()
  index.value=i
  frame.value=last.value
  compare.value=known.value?-1:rows.value.length===1?null:i===0?1:0
  error.value=''
  view?.reset()
}
function switchMode(key){
  mode.value=key
  choose(0)
}
function terminate(){
  worker?.terminate()
  worker=null
  busy.value=false
}
function reset(){
  terminate()
  live.value=initial
  count.value=2;n.value=6;seed.value=43;repeat.value=true
  material.value='Fe3GeTe2';mode.value='live';message.value=''
  choose(1)
}
onBeforeUnmount(()=>{terminate();stopPlay()})
function run(){
  if(busy.value)return
  if(!Number.isInteger(n.value)||n.value<1||n.value>20||!Number.isInteger(seed.value)||seed.value<0||seed.value>4294967295-count.value+1){
    error.value='原子数は 1～20、シードは生成数を含めて 0～4294967295 の整数で指定してください。'
    return
  }
  stopPlay();frame.value=last.value
  busy.value=true;progress.value=0;error.value=''
  message.value=worker?'生成を開始します':'モデルを読み込んでいます'
  let valid=0,failed=0
  const fail=()=>{
    terminate()
    message.value=''
    error.value='モデルを実行できませんでした。通信環境と WebAssembly SIMD 対応を確認してください。収録例はそのまま使えます。'
  }
  try{
    worker??=new Worker('/chemeleon2/generate.worker.mjs',{type:'module'})
    worker.onerror=fail
    worker.onmessage=({data})=>{
      if(data.error){fail();return}
      if(data.fraction!=null){
        progress.value=0.2*data.fraction
        message.value='モデルの読み込み '+Math.round(100*data.fraction)+'%'
      }else if(data.step){
        progress.value=.2+.8*(data.i+data.step/50)/count.value
        message.value='生成中 '+(data.i+1)+' / '+count.value+'　DDIM '+data.step+' / 50'
      }else if(data.frames){
        try{
          const row=candidate(data.frames,data.seed)
          live.value=valid?[...live.value,row]:[row]
          if(valid===0)choose(0)
          valid++
          if(valid===2)compare.value=1
        }catch{failed++}
      }else if(data.done){
        busy.value=false
        message.value='生成完了　'+valid+' 件'+(failed?'　格子・座標の異常で除外 '+failed+' 件':'')
        if(!valid)error.value='表示できる候補がありません。前回の結果を保持しています。シードを変えてください。'
      }
    }
    worker.postMessage({n:n.value,seed:seed.value,count:count.value})
  }catch{fail()}
}
function transfer(target){
  try{
    openStructure(target,exportPOSCAR(selected.value.model),'crystal-ai')
    error.value=''
  }catch{error.value='別タブを開けません。ポップアップを許可して再度お試しください。'}
}
function save(type){
  const {model,seed:id}=selected.value
  const link=document.createElement('a')
  const csv=['id,cell_formula,seed,density_g_cm3,volume_A3_per_atom,min_distance_A,energy_eV_per_atom,mean_abs_moment_muB,max_force_eV_A',
    ...rows.value.map(({model,seed,stats,info},i)=>[i+1,formula(model),seed??info?.seed??20261204,stats.density,stats.v,stats.distance,info?.energy,info?.moment,info?.force].join(','))].join('\n')
  const data=type==='csv'?csv:type==='cif'?exportCIF(model):exportPOSCAR(model)
  link.download=type==='csv'?'candidates.csv':formula(model)+'-'+(id??index.value+1)+'.'+type
  link.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
</script>
<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <p class="tool-label">Tools</p>
    <h1>{{frontmatter.title}}</h1><p class="tool-desc">{{frontmatter.description}}</p>
  </div></header>
  <main class="tool-wrap tool-body">
    <ToolGuide @reset="reset"/>
    <div class="workbench">
      <section class="editor">
        <div class="switch">
          <button :aria-pressed="mode==='live'" :disabled="busy" @click="switchMode('live')">新規生成</button>
          <button :aria-pressed="mode==='examples'" :disabled="busy" @click="switchMode('examples')">組成別の例</button>
        </div>
        <template v-if="mode==='live'">
          <div class="bar"><h2>Chemeleon2</h2><span class="unit">LDM + VAE</span></div>
          <p class="hint">原子数を指定すると、AI が元素、格子、原子位置をまとめて生成します。</p>
          <fieldset :disabled="busy">
            <div class="fields">
              <label>原子数（1～20）<input v-model.number="n" type="number" min="1" max="20" step="1"></label>
              <label>生成数<select v-model="count"><option v-for="k in [1,2,4,8]" :key="k" :value="k">{{k}}</option></select></label>
            </div>
            <label for="aiSeed">乱数シード</label>
            <div class="seed"><input id="aiSeed" aria-label="乱数シード" type="number" v-model.number="seed" min="0" max="4294967295">
              <button class="minor" @click="seed=Math.floor(Math.random()*1e9)">変更</button>
            </div>
          </fieldset>
          <button v-if="!busy" class="go" @click="run">結晶構造を生成</button>
          <button v-else class="go" @click="terminate();message='生成を中止しました'">生成を中止</button>
          <progress v-if="busy" :value="progress" max="1" aria-label="進捗"></progress>
          <p role="status" class="status">{{message}}</p>
          <p v-if="error" class="problem">{{error}}</p>
          <p class="hint">初回生成時に約 123 MB のモデルを読み込みます。計算はこの端末内で行います。</p>
        </template>
        <template v-else>
          <div class="bar"><h2>Chemeleon-DNG</h2><span class="unit">CSP</span></div>
          <label>化学式<select v-model="material" @change="choose(0)">
            <option v-for="f in Object.keys(examples)" :key="f" :value="f">{{subscript(f)}}</option>
          </select></label>
          <p class="hint">組成を固定して事前に生成した候補です。収録済みの組成を選んで比較できます。</p>
        </template>
        <div class="bar result"><h2>{{mode==='live'&&live===initial?'生成例':'候補一覧'}}</h2>
          <button class="action" @click="save('csv')">CSV 保存</button>
        </div>
        <div class="picks">
          <button v-for="(r,i) in rows" :key="i" :aria-pressed="index===i" @click="choose(i)">
            <small>{{i+1}}</small> {{title(r)}} <span>{{r.info?.dim??('Seed '+r.seed)}}</span>
          </button>
        </div>
      </section>
      <section class="answers">
        <div class="bar">
          <h2>候補 {{index+1}}　{{title(selected)}}</h2>
          <div class="buttons"><button class="action" @click="repeat=!repeat" :aria-pressed="repeat">{{repeat?'1 × 1 × 1 に戻す':'2 × 2 × 2 で表示'}}</button>
          <button class="action" @click="view?.reset()">視点を戻す</button></div>
        </div>
        <div class="stage">
          <canvas ref="canvas" v-show="shown" aria-label="結晶構造の3D表示。ドラッグで回転、ホイールで拡大縮小"></canvas>
          <p v-if="!shown">この段階の格子を表示できません。</p>
          <div class="legend"><span v-for="[s,c] in colors" :key="s"><i :style="{background:c}"></i>{{s}}</span></div>
        </div>
        <div v-if="selected.frames" class="player">
          <button class="minor" @click="play">{{playing?'停止':'▶ 再生'}}</button>
          <input type="range" aria-label="生成ステップ" min="0" :max="last" step="1" v-model.number="frame" @input="stopPlay">
          <span>{{selected.frames[frame]?.step}} / 50</span>
          <button class="minor" @click="stopPlay();frame=last">最終</button>
        </div>
        <p v-if="pending" class="hint">途中の復元像です。物性値と回折図は最終構造の値です。保存・転送には「最終」を押してください。</p>
        <div class="facts">
          <div><span>密度（g/cm³）</span><b>{{fixed(selected.stats.density)}}</b></div>
          <div><span>体積（Å³/atom）</span><b>{{fixed(selected.stats.v)}}</b></div>
          <div><span>最短距離（Å）</span><b>{{fixed(selected.stats.distance,3)}}</b></div>
        </div>
        <p class="hint">a, b, c = {{params.slice(0,3).map(v=>fixed(v,3)).join(' / ')}} Å<br>α, β, γ = {{params.slice(3).map(v=>fixed(v)).join(' / ')}} °</p>
        <p v-if="selected.stats.distance<1" class="problem">原子間距離が 1 Å 未満です。原子の重なりを確認してください。</p>
        <p v-if="selected.info?.group" class="hint">{{subscript(formula(selected.model))}}　｜　<span>推定空間群</span>　{{selected.info.group}}　｜　{{selected.info.dim}}</p>
        <div class="buttons files"><strong><span>未緩和</span>・{{selected.model.atoms.length}} <span>原子</span></strong>
          <button class="minor" :disabled="pending" @click="save('cif')">CIF 保存</button>
          <button class="minor" :disabled="pending" @click="save('vasp')">POSCAR 保存</button>
        </div>
      </section>
    </div>
    <section class="box">
      <div class="bar"><h2>選択した構造を開く</h2><span class="unit">候補 {{index+1}}　{{title(selected)}}　・　1 × 1 × 1</span></div>
      <div class="links">
        <button v-for="(name,key) in destinations" :key="key" :data-tool="key" class="minor"
          :disabled="pending||(key==='dft'&&unavailable.length>0)" @click="transfer(key)">{{name}} ↗</button>
      </div>
      <p v-if="unavailable.length" class="hint"><span>DFT の未対応元素</span>　{{unavailable.join('、')}}</p>
      <p class="hint">別タブで開きます。MD は対応する単元素の直交セルで運動を計算し、その他の構造では原子配置を解析します。</p>
    </section>
    <p v-if="mode==='examples'" role="alert" class="problem">{{error}}</p>
    <section class="box">
      <div class="bar">
        <h2>粉末X線回折の比較</h2>
        <select aria-label="比較対象" v-model="compare">
          <option :value="null">比較なし</option>
          <option v-if="known" :value="-1">既知構造　{{known.name}}</option>
          <template v-for="(r,i) in rows" :key="i"><option v-if="index!==i" :value="i">候補 {{i+1}}　{{title(r)}}</option></template>
        </select>
      </div>
      <div class="symbols">
        <span v-if="spectra[0]"><b>候補</b> {{index+1}}　<b>最強ピーク</b> {{fixed(spectra[0].max)}}°</span>
        <span v-if="spectra[1]">{{compare===-1?'既知構造':'候補 '+(compare+1)}}　<b>最強ピーク</b> {{fixed(spectra[1].max)}}°</span>
      </div>
      <svg v-if="spectra[0]" viewBox="0 0 800 108" preserveAspectRatio="none" role="img" aria-label="粉末X線回折の比較">
        <path d="M0 54H800 M0 104H800" stroke="var(--line)" fill="none"/>
        <template v-for="(s,i) in spectra" :key="i">
          <polyline v-if="s" :points="s.points" transform="translate(0,4)" fill="none" :stroke="i?'var(--secondary)':'var(--accent)'" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
        </template>
      </svg>
      <p v-else>この構造の回折図は計算できません。</p>
      <div class="ticks"><span v-for="i in 9" :key="i">{{10*i}}</span></div>
      <p class="axis">2θ（°）</p>
      <p class="hint">Cu Kα₁　1.54056 Å　半値全幅 0.15°　各曲線の最大強度を 100 としています。</p>
      <div v-if="mode==='examples'" class="table">
        <table><thead><tr><th>候補</th><th>空間群</th><th>エネルギー<br>eV/atom</th><th>平均 |μ|<br>μB/atom</th><th>最大力<br>eV/Å</th></tr></thead>
        <tbody><tr v-for="(r,i) in rows" :key="i"><td>{{i+1}}</td><td>{{r.info.group??'—'}}</td><td>{{fixed(r.info.energy,4)}}</td><td>{{fixed(r.info.moment,3)}}</td><td>{{fixed(r.info.force,3)}}</td></tr></tbody></table>
        <p class="hint">CHGNet の単点予測です。エネルギーは同じ組成の候補間で比較してください。局所磁気モーメントの大きさから磁気秩序は決まりません。</p>
      </div>
    </section>
    <div class="vp-doc notes"><slot/></div>
    <ToolFooter/>
  </main>
</div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.physics-tool{--secondary:#bb6024}
.dark .physics-tool{--secondary:#ffb274}
.workbench{grid-template-columns:350px minmax(0,1fr)}
.editor,.answers,.box{padding:22px}
fieldset{min-width:0;border:0;padding:0;margin:0}
.box{margin-top:18px;border:1px solid var(--line);border-radius:14px;background:var(--vp-c-bg)}
.fields,.seed,.links,.facts{display:grid;gap:12px}
.fields{grid-template-columns:1.3fr 1fr;margin:16px 0 8px}
label input,label select{margin-top:6px}
.seed{grid-template-columns:1fr auto}
.go,.minor,.picks button{font-size:14px;font-weight:600;line-height:1.5;border-radius:8px;padding:9px 12px}
.go{background:var(--accent);color:var(--vp-c-bg);width:100%;margin-top:16px;font-size:16px}
.minor,.picks button{background:var(--vp-c-bg);border:1px solid var(--vp-c-border)}
.minor:enabled:hover,.minor[aria-pressed=true],.picks button[aria-pressed=true],.picks button:hover{color:var(--accent);background:var(--vp-c-brand-soft);border-color:var(--accent)}
progress{width:100%;accent-color:var(--accent)}
.status{font-size:14px;color:var(--accent)}
.result{margin:20px 0 10px}
.picks{display:grid;gap:6px}
.picks button,.buttons,.player,.legend,.symbols,.ticks{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.picks button{font-size:16px;padding:7px 10px}
.picks button span{margin-left:auto;color:var(--muted);font-size:12px}
.picks small{font-weight:400}
.hint{margin:10px 0 0}
.bar{margin-bottom:12px}
.stage{position:relative;height:clamp(300px,35vw,410px);background:var(--vp-c-bg);border-radius:12px;overflow:hidden}
canvas{width:100%;height:100%;touch-action:none;cursor:grab}
.legend{position:absolute;right:10px;bottom:8px;font-size:13px;justify-content:flex-end;max-width:70%;pointer-events:none}
.legend i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:4px}
.player{margin-top:12px;flex-wrap:nowrap;font-size:13px;white-space:nowrap}
.player input{flex:1;min-width:35px;accent-color:var(--accent);padding:0;height:25px}
.player button{padding:6px 9px}
.facts{margin-top:18px;grid-template-columns:repeat(3,1fr)}
.facts span,.ticks,.axis{font-size:13px;color:var(--muted)}
.facts b{display:block;font-size:22px;line-height:1.5}
.files{margin-top:14px;font-size:14px}
.files strong{margin-right:auto}
.links{grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:8px}
.box select{width:auto;max-width:100%}
.symbols{font-size:14px;font-weight:600;color:var(--accent);gap:8px 22px}
.symbols span+span{color:var(--secondary)}
svg{width:100%;height:180px;margin-top:12px}
.ticks{justify-content:space-between}
.axis{text-align:center}
.table{overflow:auto;margin-top:14px}
table{width:100%;font-size:14px;border-collapse:collapse;text-align:center;white-space:nowrap}
th,td{padding:6px;border-bottom:1px solid var(--line)}
th{background:var(--vp-c-bg-soft)}
.problem{margin-top:10px}
@media(max-width:900px){.workbench{grid-template-columns:300px minmax(0,1fr)}.editor,.answers,.box{padding:16px}}
@media(max-width:767px){.workbench{grid-template-columns:1fr}.picks{grid-template-columns:1fr 1fr}.picks button{font-size:14px}.facts{gap:5px}.facts span{font-size:11px}.facts b{font-size:18px}.links{grid-template-columns:1fr 1fr}.links button{padding:8px 3px;font-size:13px}.player{gap:5px}.player button{padding:6px}.stage{height:320px}}
</style>
