<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {computed,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Atoms from '../md/Atoms.vue'
import Plot from '../md/Plot.vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile,canvasPng} from '../simulation-files.mjs'
import {openTrajectory} from '../trajectory-transfer.mjs'
import {trajectory,chainSettings} from './exchange.mjs'
import {beadDefaults,beadDensity,architectures,beadFields,beadLimits,lengths,chainCounts,kg} from '../md/coarse.mjs'
import {radial} from '../md/observables.mjs'
import {beadDump,dump} from '../md/outputs.mjs'
import {deck} from '../md/decks.mjs'
import {defaults,modeOf,fields,ranges,particles,metrics,models,polymer,unit,names} from './particles.mjs'

const draft=ref(defaults('cg')),active=computed(()=>modeOf(draft.value))
const p=shallowRef(),meta=shallowRef(),frames=shallowRef([]),pos=ref(0)
const frame=computed(()=>frames.value[pos.value]),mode=computed(()=>p.value&&modeOf(p.value))
const metric=ref('rg'),error=ref(''),busy=ref(false),playing=ref(false),progress=ref(0)
const held=shallowRef(null),plot=ref(null),scene=ref(null),byStep=ref(false),showOverlay=ref(true)
const nm=ref(null),transferError=ref(''),sending=ref(false),view=ref('time')
const targetNames={NVT:'NVT · Langevin',NVE:'NVE'}
const fmt=x=>Number(x.toPrecision(5))
const distance=computed(()=>polymer(mode.value)?'σ':'d')
const label=computed(()=>models[mode.value][0])
const dirty=computed(()=>frame.value&&JSON.stringify(p.value)!==JSON.stringify(draft.value))
const state=computed(()=>{
 if(busy.value)return dirty.value?'計算中（変更前の条件）':'計算中'
 if(dirty.value)return '条件変更済み・再計算待ち'
 if(frames.value.length<2)return '初期構造'
 return frames.value.at(-1).step===p.value.steps?'計算完了':'途中結果'
})
const preset={
 colloid:[['短い遮蔽長',{screen:.03}],['長い遮蔽長',{screen:.3}]],
 magnet:[['無磁場',{field:0}],['直流磁場',{cycles:0}],['交流磁場',{cycles:2}]],
 powder:[['低充填',{final:.48}],['高充填',{final:.65}]],
 sinter:[['高粘度',{viscosity:1e7}],['低粘度',{viscosity:1e6}]],
 electrode:[['導電相 15%',{additive:15}],['導電相 30%',{additive:30}],['導電相 45%',{additive:45}]],
 composite:[['引力なし',{affinity:0}],['強い界面引力',{affinity:2.5}]]
}
let worker,timer
function pause(){clearInterval(timer);playing.value=false}
function stop(){meter.end();
 pause();worker?.terminate();worker=null;busy.value=false
}
function seek(i){pause();pos.value=Number(i)}
function replay(){
 if(playing.value)return pause()
 if(pos.value===frames.value.length-1)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value>=frames.value.length-1)pause()},95)
}
function change(key){
 if(!Object.hasOwn(models,key)||key===active.value)return
 stop();held.value=null;nm.value=null;transferError.value=''
 draft.value=defaults(key)
 const url=new URL(location.href)
 if(url.searchParams.get('mode')!==key)url.hash=''
 url.searchParams.set('mode',key)
 window.history.replaceState(window.history.state,'',url)
}
// Keep a density the user typed; otherwise follow the example for this architecture.
function chooseArchitecture(next){
 const q={...draft.value,architecture:next}
 if(q.density===beadDensity(draft.value.architecture))q.density=beadDensity(next)
 draft.value=q
}
function reset(){
 stop();frames.value=[];held.value=null;nm.value=null;transferError.value=''
 draft.value=defaults(active.value)
}
function preview(commit=false){
 const q={...draft.value}
 // Editing the form must not discard a calculation in progress.
 if(!commit&&busy.value&&modeOf(q)===mode.value){
  try{particles(q);error.value=''}
  catch(e){error.value=e.message}
  return true
 }
 stop();error.value=''
 try{
  const model=particles(q)
  if(!commit&&modeOf(q)===mode.value&&frames.value.length>1)return true
  if(q.diameter)nm.value=q.diameter
  const first=model.frame()
  meta.value=model.meta;p.value=q;frames.value=[first];pos.value=0;progress.value=0
  if(!Object.hasOwn(first.stats,metric.value)||!commit)metric.value=metrics(modeOf(q),q)[0]
  return true
 }catch(e){
  if(modeOf(q)!==mode.value||frames.value.length<2)frames.value=[]
  error.value=e.message
  return false
 }
}
watch(draft,()=>preview(),{deep:true,immediate:true})
onMounted(()=>{
 const key=new URL(location.href).searchParams.get('mode')
 change(key)
 if(key==='cg'&&location.hash.startsWith('#settings=')){
  try{draft.value=chainSettings(location.hash)}
  catch(e){error.value=e.message}
 }
})
onBeforeUnmount(stop)
function run(){
 if(!preview(true))return
 const w=polymer(mode.value)?new Worker(new URL('../md/md.worker.mjs',import.meta.url),{type:'module'}):
  new Worker(new URL('./particles.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){meter.end('error');error.value=data.error;stop();return}
  progress.value=data.progress??data.step
  if(data.progress!=null)return
  frames.value=[...frames.value,data];pos.value=frames.value.length-1
  if(data.step===p.value.steps){meter.end('complete');stop()}
 }
 w.onerror=()=>{if(worker===w){meter.end('error');stop();error.value='計算できません。ページを再読み込みしてください。'}}
 meter.start();w.postMessage(p.value)
}
function retain(){
 const q=p.value
 held.value={mode:mode.value,params:q,rows:frames.value.map(({time,step,stats})=>({time,step,stats}))}
 showOverlay.value=true
}
const differences=computed(()=>Object.entries(held.value?.params??{}).filter(([k,v])=>p.value[k]!==v).map(([k,v])=>[ranges[k]?.[0]??beadLimits[k]?.[0]??k,v].join(' = ')).join(' · '))
const axis=f=>byStep.value?f.step:f.time
const points=computed(()=>frames.value.map(f=>[axis(f),f.stats[metric.value]]))
const reference=computed(()=>{
 const h=held.value
 if(h?.mode===mode.value&&h.rows[0].stats[metric.value]!=null)return h.rows.map(f=>[axis(f),f.stats[metric.value]])
})
const overlay=computed(()=>showOverlay.value&&(reference.value??(metric.value==='temperature'&&p.value.ensemble==='NVT'?frames.value.map(f=>[axis(f),p.value.target]):null))||undefined)
const rdf=computed(()=>radial(frame.value,meta.value,p.value))
const files=computed(()=>{
 const q=p.value,m=meta.value,data=frames.value,keys=Object.keys(data[0].stats),cg=polymer(mode.value)
 const out=[
  file('particles.png','粒子配置 PNG',()=>canvasPng(scene.value.canvas)),
  file('particles.csv','時系列 CSV',()=>[['step','time_'+unit(mode.value),...keys],...data.map(f=>[f.step,f.time,...keys.map(k=>f.stats[k])])]),
  file('particles-rdf.csv','距離分布 CSV',()=>[['r_'+distance.value,'g_r'],...rdf.value]),
  plotFile('plot.png','グラフ PNG',()=>plot.value.svg,view.value==='time'?names[metric.value]:'g(r)'),
  jsonFile('particles.json','条件 JSON',()=>({...q,...(cg?kg:{}),timeUnit:unit(mode.value),lengthUnit:distance.value,lastStep:data.at(-1).step,displayStep:frame.value.step,reference:held.value?.params}))
 ]
 if(data[0].moments)out.push(file('moments.csv','磁気モーメント CSV',()=>[
  ['step','id','ux','uy','uz'],...data.flatMap(f=>Array.from(m.types,(_,i)=>[f.step,i+1,...f.moments.slice(3*i,3*i+3)]))
 ]))
 if(overlay.value)out.push(file('reference.csv','比較曲線 CSV',()=>[['x',metric.value],...overlay.value]))
 if(cg)out.push(file('cg.dump','LAMMPS dump',()=>beadDump(q,m,data)))
 else out.push(file('particles.dump','LAMMPS dump',()=>dump(m,data)))
 if(mode.value==='cg')out.push(file('in.chains','in.chains',()=>deck('chains',{p:q,types:m.types,first:data[0]})))
 return out
})
async function inspect(){
 sending.value=true;transferError.value=''
 try{await openTrajectory(trajectory(p.value,meta.value,frames.value,pos.value,nm.value))}
 catch(e){transferError.value=e.message}
 finally{sending.value=false}
}
</script>

<template>
 <div class="physics-tool particles">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>粗視化・粒子シミュレーション</h1>
   <p class="tool-desc">高分子鎖、無機粒子の凝集、磁場配向、粉末の充填・焼結と導電経路を計算します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset" hide-sources/>
   <div data-conditions data-settings-version="2">
    <select class="hidden" aria-label="モデル" tabindex="-1" :value="active" @change="change($event.target.value)">
     <option v-for="(item,key) in models" :key="key" :value="key">{{item[0]}}</option>
    </select>
    <div class="bar"><h2>モデルを選択</h2><a href="/tools/md">原子MD →</a></div>
    <div class="modes">
     <button v-for="(item,key) in models" :key="key" :aria-pressed="active===key" @click="change(key)">{{item[0]}}</button>
    </div>
    <div class="run-panel" data-playback>
     <strong>{{models[active][1]}} · {{state}} <span v-if="busy">{{progress}} / {{p.steps}}</span></strong>
     <button class="action" v-if="busy" @click="stop">停止</button>
     <button class="action" v-else data-bs-run :disabled="!!error&&!frame" @click="run">計算開始</button>
    </div>
    <div class="workbench">
      <fieldset v-if="polymer(active)" class="editor">
       <div class="bar"><h2>{{models[active][0]}}</h2><button class="link" @click="reset">初期値に戻す</button></div>
       <p class="intro">{{models[active][2]}}</p>
       <p class="hint">Kremer–Grest · FENE + WCA · 3D · LJ 換算単位</p>
       <div class="fields">
        <label v-if="active==='cg'" class="wide">鎖の構成<select :value="draft.architecture" @change="chooseArchitecture($event.target.value)" name="architecture">
         <option v-for="(s,k) in architectures" :key="k" :value="k">{{s}}</option>
        </select></label>
        <label>鎖あたりのビーズ数<select v-model="draft.length" name="length"><option v-for="n in lengths" :key="n" :value="n">{{n}}</option></select></label>
        <label>{{active==='cg'?'鎖の本数':'置換前の鎖数'}}<select v-model="draft.chains" name="chains"><option v-for="n in chainCounts" :key="n" :value="n">{{n}}</option></select></label>
        <label class="wide">アンサンブル・熱浴<select name="ensemble" v-model="draft.ensemble"><option v-for="k in ['NVT','NVE']" :key="k" :value="k">{{targetNames[k]}}</option></select></label>
        <label v-for="k in beadFields(draft)" :key="k">{{beadLimits[k][0]}}
         <input type="number" :name="k" v-model.number="draft[k]" :min="beadLimits[k][1]" :max="beadLimits[k][2]" :step="beadLimits[k][3]">
        </label>
       </div>
       <p class="hint">{{draft.length*draft.chains}} beads · K* = 30 · R₀ = 1.5 σ · Δt ≤ 0.005 τ</p>
       <p class="hint" v-if="draft.architecture==='blend'">A 鎖と B 鎖を同数配置します。</p>
       <p class="hint" v-if="draft.architecture==='block'">各鎖の前半が A、後半が B です。</p>
       <p class="hint">初期配置は規則的に折り畳んだ形です。末端間距離の変化が落ち着いてから比較してください。</p>
       <p class="hint" v-if="active==='cg'&&draft.architecture==='homo'&&draft.bend>0&&(draft.density>.5||draft.steps<10000)">高密度や短い計算では、硬い鎖は折り畳まれたままほどけず、柔軟鎖より短く出ることがあります。密度 0.3 前後、2 万ステップが目安です。</p>
       <div v-if="active==='composite'" class="examples">
        <p>{{draft.chains-draft.filler}} chains · {{draft.filler*draft.length}} fillers</p>
        <button v-for="[text,values] in preset.composite" :key="text" @click="Object.assign(draft,values)">{{text}}</button>
       </div>
       <details v-else class="examples">
        <summary>高分子の例題</summary>
        <div><button @click="draft=beadDefaults()">柔軟鎖</button><button @click="draft={...beadDefaults(),bend:5}">半剛直鎖</button>
         <p class="hint">曲げ剛性を変え、慣性半径と末端間距離の時系列を重ねてください。</p></div>
        <div><button v-for="key in ['blend','block']" :key="key" @click="draft=beadDefaults(key)">{{architectures[key]}}</button>
         <p class="hint">A/B 比を同じにして、別の鎖に属する異種ビーズの接触数を比べてください。</p></div>
       </details>
      </fieldset>

     <fieldset v-else class="editor">
      <div class="bar"><h2>{{models[active][0]}}</h2><button class="link" @click="reset">初期値に戻す</button></div>
      <p class="intro">{{models[active][2]}}</p>
      <div class="fields">
       <label v-for="k in fields(active)" :key="k">{{ranges[k][0]}}
        <input type="number" :name="k" :min="ranges[k][1]" :max="ranges[k][2]" :step="ranges[k][3]" v-model.number="draft[k]">
       </label>
      </div>
      <p class="hint">N = {{draft.side**3}} · Δt = {{active==='sinter'?fmt(draft.duration/draft.steps):draft.dt}} {{unit(active)}} · d = 1</p>
      <p class="hint" v-if="draft.mode==='colloid'">λᴅ = {{fmt(draft.screen*draft.diameter)}} nm · Aʜ = {{fmt(draft.hamaker*1.380649e-23*draft.temperature)}} J</p>
      <p class="hint" v-if="draft.mode==='magnet'&&draft.coupling>0">μ = {{fmt(Math.sqrt(draft.coupling*1.380649e-16*draft.temperature*(draft.diameter*1e-9)**3))}} A·m²</p>
      <div class="examples">
       <button v-for="[text,values] in preset[active]" :key="text" @click="Object.assign(draft,values)">{{text}}</button>
      </div>
      <p class="hint" v-if="active==='magnet'">白線は各粒子の磁気モーメントの向きです。交流磁場で磁化と粒子対の配向度を比較してください。</p>
      <p class="hint" v-else-if="active==='colloid'">遮蔽長を短くすると、電気二重層による反発の到達距離が短くなります。</p>
      <p class="hint" v-else-if="active==='sinter'">等温の粘性流動焼結です。二粒子解と接触網の収縮を比較してください。γt / (ηR) ≤ 0.45。</p>
      <p class="hint" v-else-if="active==='electrode'">接触抵抗と減衰長を指定してください。導電相に一定の電場を加え、電流保存を満たす周期電位から導電率を求めます。</p>
      <p class="hint" v-else>全時間の最初の 75% で圧縮し、残りの期間はセルを固定します。</p>
     </fieldset>
     <section class="answers" data-playback>
      <div class="bar"><h2>粒子配置</h2><small v-if="frame">N = {{meta.types.length}} · 3D</small></div>
      <p class="problem" role="alert" v-if="error">{{error}}</p>
      <p class="problem" v-if="dirty">再計算まで、図と保存データは前回の条件です。</p>
      <template v-if="frame">
       <p class="intro">{{frame.L.map(fmt).join(' × ')}} {{distance}} · <span>周期境界</span></p>
       <Atoms :key="mode" ref="scene" :p="p" :frame="frame" :history="frames" :meta="meta"/>
       <div class="control">
        <button :disabled="busy||frames.length<2" @click="replay">{{playing?'一時停止':'再生'}}</button>
        <input aria-label="表示ステップ" type="range" min="0" :max="frames.length-1" :disabled="busy" :value="pos" @input="seek($event.target.value)">
        <small>{{frame.step}} / {{p.steps}} · {{fmt(frame.time)}} {{unit(mode)}}</small>
       </div>
       <div class="metrics">
        <div v-for="key in metrics(mode,p)" :key="key"><span>{{names[key]}}</span><strong>{{fmt(frame.stats[key])}}</strong></div>
       </div>
       <p class="hint" v-if="polymer(mode)">ビーズを選ぶと、その鎖の結合を黄色で示します。</p>
       <p class="hint" v-else-if="mode==='electrode'">黄色は導電相どうしの接続です。貫通は x 方向の周期的な連結を示します。</p>
       <p class="hint" v-else>黄色は近接粒子のつながりです。球の表示半径は見やすさのため縮小しています。</p>
      </template>
     </section>
    </div>
   </div>
   <template v-if="frame">
    <section class="panel" data-playback>
     <div class="control">
      <button :aria-pressed="view==='time'" @click="view='time'">時間・ステップ変化</button>
      <button :aria-pressed="view==='rdf'" @click="view='rdf'">動径分布</button>
     </div>
     <template v-if="view==='time'">
      <div class="control">
       <select aria-label="評価量" name="metric" v-model="metric"><option v-for="(_,key) in frame.stats" :key="key" :value="key">{{names[key]}}</option></select>
       <select aria-label="横軸" v-model="byStep"><option :value="false">t ({{unit(mode)}})</option><option :value="true">Step</option></select>
      </div>
      <Plot ref="plot" :points="points" :index="pos" :axis="byStep?'Step':'t ('+unit(mode)+')'" :reference="overlay" :read-only="busy" @pick="seek"/>
      <div class="control">
       <button :disabled="busy||frames.length<2" @click="retain">比較用に時系列を保持</button>
       <button v-if="held" @click="held=null">比較を解除</button>
       <label v-if="reference||metric==='temperature'&&p.ensemble==='NVT'"><input type="checkbox" v-model="showOverlay">{{reference?'保持した条件':'目標温度'}}を重ねる</label>
      </div>
      <small v-if="reference&&showOverlay">破線は保存した条件 · {{differences||label}}</small>
     </template>
     <template v-else><h3>g(r)</h3><Plot ref="plot" :points="rdf" :axis="'r ('+distance+')'"/></template>
    </section>
    <details class="tool-fold" data-playback>
     <summary>結果を保存</summary>
     <p>dump は換算単位の連続座標です。横軸の単位は JSON に記録します。</p>
     <SimulationFiles :name="'particles-'+mode" :items="files"/>
     <p v-if="mode==='cg'">dump は鎖番号・ビーズ種と連続座標を含みます。in.chains は初期配置と力場を再現します。初速度と熱浴の実装は異なります。<span v-if="p.bend&&Math.min(...frame.L)<6">曲げ項を使う小さなセルでは、LAMMPS 実行前に鎖の本数を増やし、各辺を 6 σ 以上にしてください。</span></p>
    </details>
    <section class="panel" data-playback>
     <h2>軌跡解析</h2>
     <p class="intro">粒径または指定した換算長に基づき、座標を Å で渡します。軌跡解析の時間軸はステップです。</p>
     <div class="control">
      <label>{{distance}} (nm)<input type="number" min="0" max="10000000" :readonly="!!p.diameter" step="any" v-model.number="nm" name="scale"></label>
      <button :disabled="busy||sending||!(nm>0&&nm<=1e7)" @click="inspect">計算結果を軌跡解析へ →</button>
     </div>
     <p role="alert" class="problem" v-if="transferError">{{transferError}}</p>
    </section>
   </template>
   <details class="tool-fold notes"><summary>計算原理・適用範囲</summary><div class="vp-doc"><slot :mode="active"/></div></details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.hidden{display:none}
.modes,.control{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}
.modes button,.control button,.examples button{background:var(--vp-c-bg-soft);border:1px solid var(--line);color:var(--accent);border-radius:8px;padding:8px 12px;font-size:14px;font-weight:600}
.modes button{flex:auto}
button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
a,.link,summary{color:var(--accent);cursor:pointer;font-weight:600}
.editor{border:0;margin:0}
.workbench{margin:18px 0}
.fields,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}
.fields label{display:flex;flex-direction:column;justify-content:end;min-width:0;overflow-wrap:anywhere}
.fields input,.fields select{margin-top:4px}
.wide{grid-column:1/-1}
.intro,.hint,.panel small,.examples{font-size:14px;line-height:1.65;margin:10px 0}
.examples button{margin:8px 6px 0 0}
.control select,.control input{width:auto;max-width:100%}
.control input[type=range]{flex:1;min-width:80px;height:25px;padding:0}
.control label{display:flex;gap:8px;align-items:center;margin:0}
.control input[type=checkbox]{height:18px}
.metrics>div{padding:10px 0;border-top:1px solid var(--line)}
.metrics span{display:block;font-size:13px;color:var(--muted)}
.metrics strong{color:var(--accent);font-size:20px;font-variant-numeric:tabular-nums}
.panel{padding:16px 22px;margin:16px 0;border-radius:12px;border:1px solid var(--line)}
.panel :deep(svg){max-width:650px;margin:auto}
.notes :deep(mjx-container[display=true]>svg){max-width:100%;height:auto}
@media(max-width:767px){
 .workbench{grid-template-columns:minmax(0,1fr)}
 .editor,.answers,.panel{padding:15px}
 .modes{display:grid;grid-template-columns:1fr 1fr}
}
</style>
