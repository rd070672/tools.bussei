<script setup>
import {downloadResult} from '../measure.mjs'
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {extended,extensions,extraKeys} from './phase-extensions.mjs'
import PhaseEnergy from './PhaseEnergy.vue'
import PhaseSurrogate from './PhaseSurrogate.vue'
import {activeCoefficients,switches} from './phase-energy.mjs'
import PhaseHistory from './PhaseHistory.vue'
import DomainSpectrum from './DomainSpectrum.vue'
import {computed,h,ref,shallowRef,onBeforeUnmount,onMounted,watch} from 'vue'
import {createModel,defaults,modes,inputs,controls,maximum} from './phase-models.mjs'
import {scalarPotential,coefficients} from './phase-core.mjs'
import {paint,labels,maps,ramp,hints} from './phase-display.mjs'
import SimulationFiles from './SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from './simulation-files.mjs'

const props=defineProps({mode:String})
const podBusy=ref(false)
const formulas=__PHASE_EQUATIONS__
function Equation({name}){
 const {source,html}=formulas[name]
 return h('div',{'data-tex':source,innerHTML:html})
}
const initial=()=>({...defaults(props.mode),advanced:props.mode==='oxidation'})
const p=ref(initial()),busy=ref(false),playing=ref(false),error=ref('')
const frames=shallowRef([]),pos=ref(0),probe=ref(null),canvases=[]
const frame=computed(()=>frames.value[pos.value])
const names=computed(()=>maps(p.value))
const fields=computed(()=>inputs(p.value))
const keys=computed(()=>Object.keys(frame.value?.metrics||{}).filter(k=>k!=='elasticEnergy'||(p.value.elastic!=='off'&&p.value.useStrain!==false)))
const available=computed(()=>Object.fromEntries(keys.value.map(k=>[k,labels[k]])))
const preferred=computed(()=>p.value.layout==='circle'?'radius2':({
 grain:'diameter',recrystal:'recrystallized',spinodal:'deviation',precip:'particles',
 martensite:'amplitude',order:'amplitude',crack:'tip',corrosion:'loss',oxidation:'oxide'
})[props.mode])
const groups=computed(()=>{
 const model=p.value
 const coefficients=activeCoefficients(model)
 const numeric=['mobility','n','steps','seed']
 const items=fields.value.filter(k=>!coefficients.includes(k))
 return [
  {title:'初期・境界条件',basic:true,items:items.filter(k=>!numeric.includes(k))},
  {title:model.mobility==null?'数値計算条件':'数値計算条件・移動度',info:model.n+' × '+model.n+' · '+model.steps+' ステップ',items:items.filter(k=>numeric.includes(k))}
 ]
})
const fmt=x=>Math.abs(x)>0&&Math.abs(x)<.0001?x.toExponential(2):Number(x.toFixed(5))
let worker,timer
function stop(){meter.end();
 worker?.terminate();worker=null;busy.value=false
 clearInterval(timer);playing.value=false
}
function preview(){
 stop()
 error.value='';pos.value=0;probe.value=null
 try{
  frames.value=[createModel(p.value).frame()]
 }catch(e){frames.value=[];error.value=e.message}
}
function reset(){p.value=initial()}
defineExpose({reset,restore:settings=>{p.value=settings}})
watch(p,preview,{deep:true,immediate:true})
onBeforeUnmount(stop)
function run(){
 preview()
 if(error.value)return
 const w=new Worker(new URL('./phase.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){meter.end('error');error.value=data.error;stop();return}
  frames.value=[...frames.value,data]
  pos.value=frames.value.length-1
  if(data.step===p.value.steps){meter.end('complete');stop()}
 }
 w.onerror=()=>{if(w===worker){meter.end('error');error.value='計算できません。ページを再読み込みしてください。';stop()}}
 meter.start();w.postMessage({...p.value})
}
function replay(){
 if(playing.value)return stop()
 if(pos.value===frames.value.length-1)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value===frames.value.length-1)stop()},130)
}
const limits=computed(()=>names.value.map(([key,,lo,hi],i)=>{
 const a=frame.value.fields[i]
 if(lo==null){lo=Math.min(...a);hi=Math.max(...a)}
 if(key==='diameter'||key==='concentration')hi=Math.max(hi,Math.max(...a))
 return [lo,hi>lo?hi:lo+1]
}))
function draw(){
 if(frame.value)names.value.forEach((_,i)=>{
  if(canvases[i])paint(canvases[i],p.value,frame.value,i,limits.value[i])
 })
}
onMounted(draw)
watch(frame,draw,{flush:'post'})
function read(e){
 const {left,top,width,height}=e.currentTarget.getBoundingClientRect(),n=p.value.n
 const at=v=>Math.max(0,Math.min(n-1,Math.floor(v*n)))
 probe.value=at((e.clientX-left)/width)+at((e.clientY-top)/height)*n
}
function save(i){
 const a=document.createElement('a')
 a.download=[props.mode,names.value[i][0],frame.value.step].join('-')+'.png'
 a.href=canvases[i].toDataURL();downloadResult(a)
}
const timePlot=ref(null),potentialPlot=ref(null)
const potentialTitle=computed(()=>props.mode==='martensite'&&extended(p.value)?'化学自由エネルギーと外力の仕事（弾性項を除く）':'化学自由エネルギー密度（弾性項を除く）')
const files=computed(()=>{
 const {fields:grids,step}=frame.value,n=p.value.n,mode=props.mode
 const params=['mode','advanced',...extraKeys(p.value),...Object.keys(switches(p.value)),...fields.value,...(p.value.elastic==='off'?['elastic']:[])],stats=Object.keys(frame.value.metrics)
 const keys=names.value.map(a=>a[0])
 const items=[
  ...keys.map((k,i)=>file([mode,k,step].join('-')+'.png','',()=>canvasPng(canvases[i]))),
  file(mode+'-'+step+'.csv','分布をCSVで保存',()=>[['x_cell','y_cell',...keys,'step'],
   ...Array.from(grids[0],(_,i)=>[i%n,n-1-Math.floor(i/n),...keys.map((_,j)=>grids[j][i]),step])]),
  file(mode+'-history.csv','時系列をCSVで保存',()=>[['step','scaled_time',...stats,...params.map(k=>stats.includes(k)?'input_'+k:k)],
   ...frames.value.map(f=>[f.step,f.time,...stats.map(k=>f.metrics[k]),...params.map(k=>p.value[k])])]),
  plotFile('history.png','時間変化 PNG',()=>timePlot.value.svg,timePlot.value?.label,timePlot.value?.legend),
  jsonFile('conditions.json','条件 JSON',()=>({settings:p.value,step,limits:limits.value,metric:timePlot.value?.metric}))
 ]
 if(potentialPlot.value)items.push(
  plotFile('potential.png','自由エネルギー PNG',()=>potentialPlot.value,potentialTitle.value),
  file('potential.csv','自由エネルギー CSV',()=>[['v','f'],...potentialRows.value]))
 return items
})
function plot(values,x){
 const lo=Math.min(...values),hi=Math.max(...values),span=hi-lo
 const points=values.map((v,i)=>[12+336*x(i),span>1e-12?105-96*(v-lo)/span:57])
 return {lo,hi,points,line:points.map(a=>a.join(',')).join(' ')}
}
const potentialRows=computed(()=>Array.from({length:121},(_,i)=>[(i-60)/48,scalarPotential(p.value,(i-60)/48,frame.value?.step)]))
const potential=computed(()=>plot(potentialRows.value.map(row=>row[1]),i=>i/120))
const histogram=computed(()=>{
 const ds=frame.value.areas.filter(v=>v>0).map(v=>2*Math.sqrt(v/Math.PI))
 const width=Math.ceil(Math.max(...ds)/10)||1,bins=Array(10).fill(0)
 for(const x of ds)bins[Math.min(9,Math.floor(x/width))]++
 return {bins,width,max:Math.max(...bins)}
})
const grain=computed(()=>{
 const f=frame.value,id=f.fields[0][probe.value],n=p.value.n
 if(!id)return null
 const neighbors=new Set()
 f.fields[0].forEach((v,i)=>{
  if(v!==id)return
  const x=i%n,y=Math.floor(i/n),wrap=p.value.boundary==='periodic'
  for(const j of [x?i-1:wrap?i+n-1:i,x<n-1?i+1:wrap?i-n+1:i,y?i-n:wrap?i+n*(n-1):i,y<n-1?i+n:wrap?i-n*(n-1):i]){
   const b=f.fields[0][j]
   if(b&&b!==id)neighbors.add(b)
  }
 })
 return {id,area:f.areas[id],count:neighbors.size}
})
</script>

<template>
 <PhaseSurrogate :p="p" :invalid="!frame" :busy="busy" @running="podBusy=$event"/>
 <div class="workbench">
  <section class="editor">
   <div class="bar"><h2>{{modes[mode]}}</h2><button class="reset" @click="reset">初期値に戻す</button></div>
   <p class="intro">{{hints[mode]}}</p>
   <PhaseEnergy :settings="p"/>
   <component v-for="group in groups" :key="group.title" :is="group.basic?'div':'details'" :class="{fold:!group.basic}">
    <summary v-if="!group.basic">{{group.title}}<small>{{group.info}}</small></summary>
   <div class="fields">
    <label v-for="k in group.items" :key="k">{{mode==='oxidation'&&k==='radius'?'初期核の半径':controls[k][0]}}
     <select v-if="typeof controls[k][1]==='object'" v-model="p[k]" :name="k">
      <option v-for="(name,v) in controls[k][1]" :key="v" :value="k==='n'?Number(v):v" :disabled="v==='circle'&&mode==='recrystal'">{{name}}</option>
     </select>
     <input v-else type="number" :name="k" :min="controls[k][1]" :max="maximum(p,k)" :step="controls[k][3]" v-model.number="p[k]">
    </label>
   </div>
   </component>
   <p class="hint">格子間隔は 1 です。時間・長さ・エネルギーは無次元量です。</p>
  </section>
  <section class="answers">
   <div class="bar"><h2>計算結果</h2><button class="action run" v-if="busy" @click="stop">停止</button><button data-bs-run class="action run" v-else :disabled="podBusy||!frame" @click="run">計算開始</button></div>
   <p role="alert" class="problem" v-if="error">{{error}}</p>
   <section v-if="frame" class="results">
    <div class="timing" data-playback>
     <button v-if="busy" @click="stop">停止</button>
     <button v-else :disabled="frames.length<2" @click="replay">{{playing?'一時停止':'再生'}}</button>
     <input type="range" min="0" :max="frames.length-1" v-model.number="pos" aria-label="表示ステップ" :disabled="busy||playing">
     <span>{{frame.step}} / {{p.steps}} step　t = {{fmt(frame.time)}}</span>
    </div>
    <div class="views" :class="{three:names.length%3===0}">
     <div v-for="([key,title],i) in names" :key="key">
      <div class="bar"><h3>{{title}}</h3><button data-bs-export @click="save(i)">PNG</button></div>
      <div class="plot">
       <canvas :ref="c=>canvases[i]=c" :aria-label="title" @click="read" @pointermove="read"/>
       <i v-if="probe!=null" :style="{left:100*(probe%p.n+.5)/p.n+'%',top:100*(Math.floor(probe/p.n)+.5)/p.n+'%'}"/>
      </div>
      <div v-if="key!=='id'" class="scale" :style="{background:ramp(key)}"/>
      <div class="bar ticks">
       <span>{{key==='id'?'粒ごとに色分け':fmt(limits[i][0])}}</span>
       <strong v-if="probe!=null">{{fmt(frame.fields[i][probe])}}</strong>
       <span v-if="key!=='id'">{{fmt(limits[i][1])}}</span>
      </div>
     </div>
    </div>
    <p v-if="mode==='precip'">濃度変化の図では、青が溶質の減少、白が変化なし、赤が増加です。小粒子の中心と大粒子の縁を比べてください。</p>
    <p v-if="probe!=null"><span>格子点</span> ({{probe%p.n}}, {{p.n-1-Math.floor(probe/p.n)}})
     <template v-if="p.layout&&grain">　ID {{grain.id}}　<span>面積</span> {{grain.area}}　<span>隣接粒数</span> {{grain.count}}</template>
    </p>
   </section>
   <KeepAlive>
    <PhaseHistory v-if="frame" ref="timePlot" :frames="frames" :pos="pos" :settings="p" :busy="busy"
     :preferred="preferred" :labels="available" @seek="stop();pos=$event"/>
   </KeepAlive>
   <details v-if="frame" class="fold"><summary>この時点の数値</summary>
    <dl><div v-for="k in keys" :key="k"><dt>{{labels[k]}}</dt><dd>{{fmt(frame.metrics[k])}}</dd></div></dl>
   </details>
   <template v-if="frame">
    <details v-if="p.layout" class="fold hist"><summary>粒径分布（円相当径）</summary>
     <div class="bins"><div v-for="(v,i) in histogram.bins" :key="i">
      <span>{{v}}</span><b :style="{height:80*v/histogram.max+'px'}"></b><small>{{i*histogram.width}}</small>
     </div></div>
     <p class="hint"><span>横軸は各区間の下限、棒の上は粒数です。区間幅</span> {{histogram.width}}</p>
    </details>
    <DomainSpectrum v-if="!p.layout" :key="mode" :frames="frames" :pos="pos" :n="p.n" :field="mode==='corrosion'?1:0" :label="names[mode==='corrosion'?1:0][1]"/>
    <details class="fold"><summary>結果を保存（CSV・PNG・JSON・ZIP）</summary>
    <p>PNG は各図の画像、分布 CSV は左下原点の格子データ、時系列 CSV は統計量と入力条件です。</p>
    <SimulationFiles :name="'phase-'+mode+'-'+frame.step" :items="files"/>
    </details>
   </template>
  </section>
 </div>
 <details class="notes fold"><summary>{{modes[mode]}}の原理・計算例と適用範囲</summary>
 <article class="vp-doc" data-model>
  <p v-if="extended(p)" :data-tex="extensions[mode].formula">{{extensions[mode].title}}　{{extensions[mode].formula}}</p>
  <p>以下は各項を含めた基準式です。計算では選択を外した項と、その変分を 0 とします。</p>
  <template v-if="p.layout">
   <p v-if="mode==='grain'">粒界にはエネルギーがあるため、曲がった粒界は全長を減らす向きに動きます。孤立した円形粒は縮み、多結晶では隣り合う粒がその領域を占めます。</p>
   <p v-else>加工で転位が蓄積した母相は、転位の少ない再結晶粒よりも高いエネルギーをもちます。この差が新粒の成長を促し、粒界の曲率は小さな核を縮める方向に働きます。</p>
   <p>各粒の秩序変数 ηᵢ は粒内で 1、他の粒内で 0 に近づきます。粒界の自由エネルギー密度は、複数の粒が重なることへの抵抗と、空間変化に伴うエネルギーからなります。</p>
   <Equation :name="mode==='grain'&&extended(p)?'anisotropicGrains':'grains'"/>
   <template v-if="mode==='recrystal'&&p.useStored">
    <p>加工粒にだけ蓄積エネルギーを加えます。E を 0 にすると、蓄積エネルギー差による駆動力が消えます。</p>
    <Equation name="stored"/>
   </template>
   <p>全自由エネルギー F を下げる方向に、各粒の秩序変数を Allen–Cahn 方程式で更新します。Lᵢ は移動度です。</p>
   <Equation name="motion"/>
   <template v-if="mode==='grain'">
    <p v-if="!extended(p)">「単一円形粒」で固定粒子と弾性を切り、移動度を同じにすると、界面幅に比べて半径が十分大きい間は半径の2乗がほぼ直線的に減ります。</p>
    <Equation v-if="!extended(p)" name="circle"/>
    <p>粒番号は ηᵢ が最大の粒、粒界指標は 1 − max ηᵢ です。固定粒子内では全ての ηᵢ を 0 に保ち、粒径の集計から除きます。</p>
   </template>
   <template v-else>
    <p>再結晶面積率は、カラーで示した新粒の面積の総和を全体の面積で割った値です。核は開始時に配置し、途中での核生成は扱いません。</p>
    <Equation name="fraction"/>
   </template>
   <a href="https://mooseframework.inl.gov/modules/phase_field/Grain_Growth_Model.html">MOOSE · Grain Growth Model</a>
  </template>
  <template v-else-if="p.well">
   <p v-if="mode==='spinodal'">ほぼ一様な固溶体で、わずかな濃度の偏りが成長して二相に分かれる現象です。化学自由エネルギーが上に凸の組成域では、濃度差が生じると化学自由エネルギーが下がります。</p>
   <p v-else-if="mode==='precip'">大きさの異なる析出粒子を母相に置きます。小さな粒子ほど界面の曲率が大きく、溶質が母相に溶け出し、大きな粒子へ拡散すると粗大化が進みます。これがオストワルド成長です。</p>
   <p v-else-if="mode==='martensite'">正方形から長方形への変形を考えます。変態ひずみ η の正負が、縦横の伸び縮みを入れ替えた二つのバリアントを表します。原子の長距離拡散は必要ありません。</p>
   <p v-else>二つの副格子をどちらの原子が優先して占めるかを規則度 η で表します。符号が逆の領域は原子の配列が入れ替わった逆位相領域で、境界では規則度の絶対値が小さくなります。</p>
   <p>自由エネルギー F は、局所状態を決める化学項、急な空間変化を抑える勾配項、弾性項の和です。下の係数と曲線は現在の設定に対応します。</p>
   <Equation v-if="mode==='spinodal'&&extended(p)" name="mixture"/>
   <Equation v-else :name="mode==='martensite'&&extended(p)?'appliedStress':'energy'"/>
   <p v-if="!(mode==='spinodal'&&extended(p))">v = {{p.a==null?'x':'η'}}　(a, b, g) = ({{coefficients(p,frame?.step).map(v=>Number.isFinite(v)?fmt(v):'—').join(', ')}})</p>
   <template v-if="p.a==null">
    <p>規格化した濃度 x の化学ポテンシャルが高い場所から低い場所へ溶質が移動します。周期境界で Cahn–Hilliard 方程式を解くため、平均濃度は一定です。</p>
    <Equation :name="extended(p)?'variableFlux':'conserved'"/>
    <template v-if="mode==='spinodal'">
     <p>弾性がないとき、波数 k の微小な揺らぎは成長率 ω が正なら増幅します。κ を大きくすると短波長の揺らぎが抑えられます。</p>
     <Equation name="instability"/>
    </template>
    <template v-else>
     <p>濃度 c が 0.5 を超え、上下左右につながる領域を1粒と数えます。各粒の面積から円相当径を求めます。新たな核生成は与えていません。</p>
     <Equation name="diameter"/>
     <p>小粒子が消えるだけでも平均径は増えます。最大粒子の面積と濃度変化の図を併せて見ると、大粒子が実際に成長したかを判断できます。</p>
    </template>
   </template>
   <template v-else>
    <p>η は保存量ではなく、局所的に変化できます。Allen–Cahn 方程式で自由エネルギーが下がる方向へ緩和させます。</p>
    <Equation :name="mode==='martensite'&&extended(p)?'stressRelax':'relax'"/>
    <template v-if="mode==='martensite'">
     <p>変態に伴う固有ひずみを次式で近似します。周期緩和を選ぶと、周囲と変形が整合しやすい斜めの帯状組織が優先されます。</p>
     <Equation name="variants"/>
    </template>
    <template v-else>
     <p>4次式で弾性を切った一様系の平衡値は次式です。a を正から負に変えると、不規則状態から二つの規則状態へと安定な状態が変わります。</p>
     <Equation name="order"/>
    </template>
   </template>
   <figure v-if="frame&&p.useLocal" class="potential">
    <figcaption>{{potentialTitle}}</figcaption>
    <svg ref="potentialPlot" viewBox="0 0 360 118" aria-label="f(v)">
     <path d="M12 9V105H348M180 9V105" fill="none" stroke="currentColor" opacity=".4"/>
     <polyline :points="potential.line" stroke="var(--accent)" stroke-width="2.5" fill="none"/>
    </svg>
    <div class="bar ticks"><span>−1.25</span><span>0</span><span>1.25</span></div>
    <small>{{fmt(potential.lo)}} ≤ f(v) ≤ {{fmt(potential.hi)}}</small>
   </figure>
   <a v-if="p.a==null" href="https://pages.nist.gov/pfhub/benchmarks/benchmark1.ipynb/">NIST PFHub · Spinodal Decomposition</a>
   <a v-else-if="mode==='martensite'" href="https://physics.byu.edu/docs/publication/1952">Square-to-rectangle transition · Phys. Rev. Lett.</a>
   <a v-else href="https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir5641.pdf">NIST · Antiphase boundaries</a>
  </template>
  <template v-else-if="mode==='crack'">
   <p>面外せん断を受けた板では、切欠き先端にひずみが集中します。損傷 d が 0 から 1 に近づくと剛性が低下し、蓄えられた弾性エネルギーが解放されます。</p>
   <p>一方、新しいき裂面を作るにはエネルギーが必要です。全エネルギー F は次の二つの密度の面積積分です。u は面外変位、Gc は破壊エネルギー、ℓ は損傷帯の幅を決める長さです。</p>
   <Equation :name="extended(p)?'layeredCrack':'crack'"/>
   <Equation :name="p.law"/>
   <p>変位を反復緩和した後、エネルギーを下げる方向にだけ損傷を進めます。除荷しても損傷は回復しません。</p>
   <Equation name="damage"/>
   <p>上下端を逆方向に動かし、全ステップの 70% で変位を固定します。各ステップで変位の緩和は10回です。面内の引張破壊は扱いません。</p>
   <a href="https://newfrac.github.io/fenicsx-fracture/notebooks/phase-field/phase-field.html">NewFrac · Gradient damage and brittle fracture</a>
  </template>
  <template v-else-if="mode==='oxidation'">
   <p>金属を φ = 0、酸化物を φ = 1 とし、h = φ²(3−2φ) を酸化物の割合とします。全酸素量 C を可動酸素 c と結合酸素 νh に分け、C を固定して相の変分を取ります。</p>
   <template v-if="extended(p)">
    <p>純固相の活量を 1 とし、酸素を理想気体とします。基準濃度 c₀ での反応自由エネルギーを ΔG とし、酸素の過不足を二次式で近似します。化学駆動力 𝒟 は酸化を正とし、弾性と界面の寄与を含みません。</p>
    <Equation name="thermoOxide"/>
    <p>上端供給では分圧と c₀ を一組の境界条件として指定します。閉鎖系では初期酸素の化学ポテンシャルを定める基準分圧です。気相からの追加供給はありません。</p>
    <template v-if="p.thermal==='coupled'">
     <Equation name="reactionHeat"/>
     <p>温度は初め一様で外周は断熱です。λ は周囲への分布放熱を表します。各点の酸化物率の増減に応じて発熱・吸熱し、更新後の局所温度が次の ΔG に反映されます。</p>
    </template>
    <p>ΔH° と ΔS° は一定です。CuO との競合、熱容量の温度依存、他相の生成は扱いません。非等温時の平均自由エネルギーは各時刻の相場の評価値です。</p>
   </template>
   <template v-else>
    <Equation name="oxide"/>
    <Equation name="oxideRate"/>
   </template>
   <p>上端濃度固定では表面に半円形核を置き、初期の内部可動酸素を 0 とします。他の辺では酸素流束を 0 とします。閉鎖系では中央の円形核と一様な初期濃度を与え、全酸素量を保存します。各ステップで 0 ≤ φ ≤ 1、νh ≤ C に制限します。</p>
   <p>界面の勾配係数 K の主値は κ(1±α) です。閉鎖系で 150 ステップ後の組織を θ = 0° と 90° で比較すると、異方性の効果が分かります。</p>
   <Equation name="oxideTensor"/>
   <p>R は Pilling–Bedworth 比です。基準体積あたりの自由体積膨張率 e* に対して、局所的に体積変化を完全に拘束したときの圧力を P とします。弾性エネルギーの変分が酸化を抑えます。</p>
   <Equation name="oxideStrain"/>
   <p>表示は変形前の座標です。自由膨張率は拘束を解いた場合の体積変化の指標です。変位場の力学平衡、塑性緩和、皮膜の剥離、電荷移動は扱いません。開放系では酸素供給により系内の自由エネルギーが増える場合があります。</p>
   <a href="https://doi.org/10.1038/s41529-020-00125-6">酸化と固有ひずみの連成に関する研究（本モデルは簡略化した教材用の式）</a>
  </template>
  <template v-else>
   <p>金属を φ が 1 の領域、電解液を 0 の領域とします。金属の溶解に伴って界面が後退し、溶け出した金属成分が電解液中を拡散します。</p>
   <p>W は二つの状態を隔てる障壁、Δf は金属の溶解を促す駆動力です。濃度 c と局所平衡濃度の差から化学ポテンシャル μ を求めます。</p>
   <Equation :name="extended(p)?'electrochemical':'dissolution'"/>
   <p>自由エネルギー密度 f を積分した F から界面を動かし、化学ポテンシャルの勾配に応じて金属成分を輸送します。</p>
   <Equation name="transport"/>
   <p>上端の濃度を 0 に保つため、系外へ溶質が流出できます。ほかの辺は流束ゼロです。電場・不動態皮膜・応力腐食は扱いません。</p>
   <a href="https://www.nature.com/articles/s41524-018-0089-4">Phase-field model of pitting corrosion kinetics</a>
  </template>
  <template v-if="p.elastic&&p.elastic!=='off'">
   <h3>弾性エネルギーの扱い</h3>
   <template v-if="p.layout">
    <p>粒番号の奇数と偶数に逆符号の固有ひずみを与える二群の例です。実測の結晶方位は使いません。</p>
    <Equation name="grainStrain"/>
   </template>
   <p v-else>q = {{mode==='order'?'η²':mode==='martensite'?'η':'x'}}</p>
   <p v-if="p.elastic==='fixed'">完全拘束では局所的な固有ひずみを許さないため、各点で q の2乗に比例するエネルギーが加わります。</p>
   <p v-else>周期緩和では等方・均質な弾性体を仮定し、波数空間で次の項を計算します。一様成分は自由に緩和します。B は固有ひずみの振幅を含む有効係数です。</p>
   <Equation :name="p.elastic"/>
  </template>
  <p class="hint">教育用の二次元モデルです。実材料の変態時間、破壊荷重、腐食速度の予測には使えません。</p>
 </article>
 </details>
</template>

<style scoped src="./tools.css"></style>
<style scoped src="./simulation-ui.css"></style>
<style scoped src="./phase-layout.css"></style>
<style scoped>
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
.fields label{display:flex;flex-direction:column;justify-content:flex-end;min-width:0}
label input,label select{margin-top:5px}
.reset,.results button{color:var(--accent);font-size:14px;font-weight:600}
.results button{background:var(--vp-c-brand-soft);padding:7px 12px;border-radius:8px}
.intro,.results,.hint{font-size:14px;line-height:1.7}.intro{margin-bottom:18px}
.bar{margin-bottom:12px}dl>div{padding:8px 0}.primary dd{font-size:28px}
svg{width:100%;display:block}
.ticks{font-size:13px;padding-inline:3%}
.timing,.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:18px 0}
.timing input{flex:1;min-width:84px;accent-color:var(--accent)}
.plot{position:relative}.plot i{position:absolute;width:12px;height:12px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #151d30;transform:translate(-50%,-50%);pointer-events:none}
canvas{width:100%;aspect-ratio:1;display:block;cursor:crosshair;image-rendering:pixelated;border-radius:8px}
.scale{height:8px;margin:9px 0 4px;border-radius:5px}
.results h3{font-weight:650;font-size:16px}.results>h3{margin:20px 0 5px}
.hist,.potential{max-width:500px;margin:18px 0}.hist .hint{margin-top:4px}
.bins{display:flex;align-items:end;margin-top:8px}.bins div{flex:1;text-align:center}
.bins b{display:block;background:var(--accent);margin:0 2px;border-radius:3px 3px 0 0}
.bins small{display:block;border-top:1px solid var(--line)}
.notes{width:100%;max-width:none}
.potential{margin-inline:auto}
.notes :deep(mjx-container[display="true"]){margin:.75em 0!important}
.notes .hint{margin:16px 0}
@media(max-width:720px){.fields{gap:8px}.fields label{font-size:13px}.timing{font-size:13px}.editor{padding:16px 12px}.reset{font-size:13px}}
</style>
