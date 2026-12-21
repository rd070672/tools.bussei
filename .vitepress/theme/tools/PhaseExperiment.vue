<script setup>
import {computed,ref,shallowRef,onBeforeUnmount,onMounted,watch} from 'vue'
import {createModel,defaults,modes,inputs,controls} from './phase-models.mjs'
import {scalarPotential,coefficients} from './phase-core.mjs'
import {paint,labels,maps,ramp,hints} from './phase-display.mjs'
import {csv} from './analysis.mjs'

const props=defineProps({mode:String})
const p=ref(defaults(props.mode)),busy=ref(false),playing=ref(false),error=ref('')
const frames=shallowRef([]),pos=ref(0),metric=ref(''),probe=ref(null),canvases=[]
const frame=computed(()=>frames.value[pos.value])
const names=computed(()=>maps(p.value))
const fields=computed(()=>inputs(p.value))
const keys=computed(()=>Object.keys(frame.value?.metrics||{}).filter(k=>k!=='elasticEnergy'||p.value.elastic!=='off'))
const fmt=x=>Math.abs(x)>0&&Math.abs(x)<.0001?x.toExponential(2):Number(x.toFixed(5))
let worker,timer
function stop(){
 worker?.terminate();worker=null;busy.value=false
 clearInterval(timer);playing.value=false
}
function preview(){
 stop()
 error.value='';pos.value=0;probe.value=null
 try{
  frames.value=[createModel(p.value).frame()]
  if(!keys.value.includes(metric.value))metric.value=keys.value[0]
 }catch(e){frames.value=[];error.value=e.message}
}
function reset(){p.value=defaults(props.mode);metric.value=''}
defineExpose({reset})
watch(p,preview,{deep:true,immediate:true})
onBeforeUnmount(stop)
function run(){
 preview()
 if(error.value)return
 const w=new Worker(new URL('./phase.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){error.value=data.error;stop();return}
  frames.value=[...frames.value,data]
  pos.value=frames.value.length-1
  if(data.step===p.value.steps)stop()
 }
 w.onerror=()=>{if(w===worker){error.value='計算できません。ページを再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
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
 a.href=canvases[i].toDataURL();a.click()
}
function spatial(){
 const {fields,step}=frame.value,n=p.value.n
 csv(props.mode+'-'+step,[['x_cell','y_cell',...names.value.map(a=>a[0]),'step'],
  ...Array.from(fields[0],(_,i)=>[i%n,n-1-Math.floor(i/n),...fields.slice(0,names.value.length).map(a=>a[i]),step])])
}
function history(){
 const params=['mode',...fields.value],stats=Object.keys(frame.value.metrics)
 csv(props.mode+'-history',[['step','scaled_time',...stats,...params],
  ...frames.value.map(f=>[f.step,f.time,...stats.map(k=>f.metrics[k]),...params.map(k=>p.value[k])])])
}
function plot(values,x){
 const lo=Math.min(...values),hi=Math.max(...values),span=hi-lo
 const points=values.map((v,i)=>[12+336*x(i),span>1e-12?105-96*(v-lo)/span:57])
 return {lo,hi,points,line:points.map(a=>a.join(',')).join(' ')}
}
const chart=computed(()=>plot(frames.value.map(f=>f.metrics[metric.value]),i=>frames.value[i].step/p.value.steps))
const potential=computed(()=>plot(Array.from({length:121},(_,i)=>scalarPotential(p.value,(i-60)/48)),i=>i/120))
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
 <div class="workbench">
  <section class="editor">
   <div class="bar"><h2>{{modes[mode]}}</h2><button class="reset" @click="reset">初期値に戻す</button></div>
   <p class="intro">{{hints[mode]}}</p>
   <div class="fields">
    <label v-for="k in fields" :key="k">{{controls[k][0]}}
     <select v-if="typeof controls[k][1]==='object'" v-model="p[k]" :name="k">
      <option v-for="(name,v) in controls[k][1]" :key="v" :value="k==='n'?Number(v):v" :disabled="v==='circle'&&mode==='recrystal'">{{name}}</option>
     </select>
     <input v-else type="number" :name="k" :min="controls[k][1]" :max="k==='strength'&&p.layout ? .2 : controls[k][2]" :step="controls[k][3]" v-model.number="p[k]">
    </label>
   </div>
   <p class="hint">格子間隔は 1 です。時間・長さ・エネルギーは無次元量です。</p>
  </section>
  <section class="answers">
   <div class="bar"><h2>計算結果</h2><button class="action" v-if="busy" @click="stop">停止</button><button class="action" v-else :disabled="!frame" @click="run">計算開始</button></div>
   <p role="alert" class="problem" v-if="error">{{error}}</p>
   <template v-if="frame">
    <dl><div v-for="(k,i) in keys" :key="k" :class="{primary:!i}"><dt>{{labels[k]}}</dt><dd>{{fmt(frame.metrics[k])}}</dd></div></dl>
    <div data-playback class="trend">
     <label>時間変化を表示する量<select v-model="metric"><option v-for="k in keys" :key="k" :value="k">{{labels[k]}}</option></select></label>
     <div class="axes"><span>{{fmt(chart.hi)}}</span><span>{{fmt(chart.lo)}}</span></div>
     <svg viewBox="0 0 360 118" :aria-label="labels[metric]">
      <path d="M12 9V105H348" fill="none" stroke="currentColor" opacity=".4"/>
      <polyline :points="chart.line" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      <circle :cx="chart.points[pos][0]" :cy="chart.points[pos][1]" r="4" fill="var(--accent)"/>
     </svg>
     <div class="bar ticks"><span>0</span><span>ステップ</span><span>{{p.steps}}</span></div>
    </div>
   </template>
  </section>
 </div>
 <section v-if="frame" class="results">
  <div class="timing" data-playback>
   <button v-if="busy" @click="stop">停止</button>
   <button v-else :disabled="frames.length<2" @click="replay">{{playing?'一時停止':'再生'}}</button>
   <input type="range" min="0" :max="frames.length-1" v-model.number="pos" aria-label="表示ステップ" :disabled="busy||playing">
   <span>{{frame.step}} / {{p.steps}} step　t = {{fmt(frame.time)}}</span>
  </div>
  <div class="views">
   <div v-for="([key,title],i) in names" :key="key">
    <div class="bar"><h3>{{title}}</h3><button @click="save(i)">PNG</button></div>
    <div class="plot">
     <canvas :ref="c=>canvases[i]=c" :aria-label="title" @click="read" @pointermove="read"/>
     <i v-if="probe!=null" :style="{left:100*(probe%p.n+.5)/p.n+'%',top:100*(Math.floor(probe/p.n)+.5)/p.n+'%'}"/>
    </div>
    <div v-if="key!=='id'" class="scale" :style="{background:ramp}"/>
    <div class="bar ticks">
     <span>{{key==='id'?'粒ごとに色分け':fmt(limits[i][0])}}</span>
     <strong v-if="probe!=null">{{fmt(frame.fields[i][probe])}}</strong>
     <span v-if="key!=='id'">{{fmt(limits[i][1])}}</span>
    </div>
   </div>
  </div>
  <p v-if="probe!=null"><span>格子点</span> ({{probe%p.n}}, {{p.n-1-Math.floor(probe/p.n)}})
   <template v-if="p.layout&&grain">　ID {{grain.id}}　<span>面積</span> {{grain.area}}　<span>隣接粒数</span> {{grain.count}}</template>
  </p>
  <div v-if="p.layout" class="hist">
   <h3>粒径分布（円相当径）</h3>
   <div class="bins"><div v-for="(v,i) in histogram.bins" :key="i">
    <span>{{v}}</span><b :style="{height:80*v/histogram.max+'px'}"></b><small>{{i*histogram.width}}</small>
   </div></div>
   <p class="hint"><span>横軸は各区間の下限、棒の上は粒数です。区間幅</span> {{histogram.width}}</p>
  </div>
  <h3>計算結果を以下の形式で保存</h3>
  <p>PNG は各図の画像、分布 CSV は左下原点の格子データ、時系列 CSV は統計量と入力条件です。</p>
  <div class="tools"><button @click="spatial">分布をCSVで保存</button><button @click="history">時系列をCSVで保存</button></div>
 </section>
 <article class="notes vp-doc" data-model>
  <h2>自由エネルギーと計算モデル</h2>
  <p>教育用の二次元モデルです。実材料の変態時間、破壊荷重、腐食速度の予測には使えません。</p>
  <template v-if="p.layout">
   <p>粒ごとに秩序変数 ηᵢ を割り当て、Allen–Cahn 方程式で粒界を移動させます。S は ηᵢ² の総和です。</p>
   <code>∂ηᵢ/∂t = −Lᵢ δF/δηᵢ</code>
   <code>f = (γ/w)[(1−S)²/4 + Σᵢ﹤ⱼ ηᵢ²ηⱼ²] + (γw/2) Σᵢ ∣∇ηᵢ∣²</code>
   <p>最大の ηᵢ で粒番号を決め、1 − max ηᵢ を粒界指標とします。粒径は各粒の面積から求めた円相当径です。</p>
   <p v-if="mode==='grain'">固定粒子では全ての ηᵢ を 0 にします。粒子がない場合と比べて、粒界移動の抑制を調べてください。</p>
   <p v-else>加工粒だけに E h(ηᵢ) を加えます。再結晶核は初期配置し、計算中の核生成は扱いません。</p>
   <code>h(v) = v²(3−2v)</code>
   <a href="https://mooseframework.inl.gov/modules/phase_field/Grain_Growth_Model.html">MOOSE · Grain Growth Model</a>
  </template>
  <template v-else-if="p.well">
   <p v-if="p.a==null">濃度を保存する Cahn–Hilliard 方程式を使います。高濃度域は c が 0.5 を超える領域です。</p>
   <p v-else>非保存の秩序変数 η を Allen–Cahn 方程式で更新します。a は温度の効果を表す係数です。</p>
   <p v-if="mode==='precip'">粒子数は上下左右に連結した高濃度域の数です。粒子半径は基準値の 0.55～1.35 倍とし、配置間隔の 39% を上限とします。</p>
   <code>{{p.a==null?'c = 0.5 + 0.35x, ∂x/∂t = M ∇²(δF/δx)':'∂η/∂t = −L δF/δη'}}</code>
   <code>F = ∫ [f(v) + (κ/2) ∣∇v∣²] dA + Fₑₗ</code>
   <code>f(v) = av²/2 + bv⁴/4 + gv⁶/6</code>
   <p>v = {{p.a==null?'x':'η'}}　(a, b, g) = ({{coefficients(p).join(', ')}})</p>
   <figure v-if="frame" class="potential">
    <figcaption>化学自由エネルギー密度（弾性項を除く）</figcaption>
    <svg viewBox="0 0 360 118" aria-label="f(v)">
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
   <code>f = [(1−d)² + 10⁻⁴] ∣∇u∣²/2 + (Gc/C)[w(d)/ℓ + ℓ∣∇d∣²]</code>
   <code>{{p.law==='at1'?'AT1 · w(d) = d, C = 8/3':'AT2 · w(d) = d², C = 2'}}</code>
   <p>モード III の面外せん断です。上下端の変位を全ステップの 70% まで増やし、以後は固定します。左右端は自由です。</p>
   <p>各ステップで変位を10回反復緩和し、損傷 d が減らない方向に更新します。厳密な力学平衡や面内の引張破壊は扱いません。</p>
   <a href="https://newfrac.github.io/fenicsx-fracture/notebooks/phase-field/phase-field.html">NewFrac · Gradient damage and brittle fracture</a>
  </template>
  <template v-else>
   <code>h = φ²(3−2φ), μ = 2(c−0.12−0.88h)</code>
   <code>f = Wφ²(1−φ)² + Δf h + μ²/4 + 0.325∣∇φ∣²</code>
   <code>∂φ/∂t = −L δF/δφ, ∂c/∂t = M ∇²μ</code>
   <p>Δf は溶解の駆動力です。上端の濃度を 0 に固定し、他の辺は流束ゼロです。電場・不動態皮膜・応力腐食は扱いません。</p>
   <a href="https://www.nature.com/articles/s41524-018-0089-4">Phase-field model of pitting corrosion kinetics</a>
  </template>
  <template v-if="p.elastic">
   <h3>弾性エネルギーの扱い</h3>
   <p>完全拘束では各点に Bq²/2 を加えます。周期緩和では等方・均質な二次元弾性体に対し、固有ひずみを q diag(1, −1) に比例すると仮定します。</p>
   <code>δFₑₗ/δq = FFT⁻¹[B ((kₓ²−kᵧ²)/(kₓ²+kᵧ²))² FFT(q)]</code>
   <p>一様成分は自由に緩和します。B はひずみ振幅を含む有効係数です。実材料の弾性定数テンソルは用いません。</p>
   <template v-if="p.layout">
    <p>粒番号の奇数と偶数に逆符号の固有ひずみを与える二群の例です。実測の結晶方位は使いません。</p>
    <code>q = Σᵢ (−1)ⁱ⁺¹ h(ηᵢ)</code>
   </template>
   <p v-else>q = {{mode==='order'?'η²':mode==='martensite'?'η':'x'}}</p>
  </template>
 </article>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.fields,.views{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
.fields label{display:flex;flex-direction:column;justify-content:flex-end;min-width:0}
label input,label select{margin-top:5px}
.reset,.results button{color:var(--accent);font-size:14px;font-weight:600}
.results button{background:var(--vp-c-brand-soft);padding:7px 12px;border-radius:8px}
.intro,.results,.hint{font-size:14px;line-height:1.7}.intro{margin-bottom:18px}
.bar{margin-bottom:12px}dl>div{padding:8px 0}.primary dd{font-size:28px}
.trend{position:relative;margin-top:14px;padding-left:72px}.trend label{margin-left:-72px}
svg{width:100%;display:block}.axes{position:absolute;left:0;bottom:32px;top:82px;display:flex;flex-direction:column;justify-content:space-between;font-size:12px}
.ticks{font-size:13px;padding-inline:3%}
.timing,.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:18px 0}
.timing input{flex:1;min-width:84px;accent-color:var(--accent)}
.views{grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:24px;margin-bottom:15px}
.plot{position:relative}.plot i{position:absolute;width:12px;height:12px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #151d30;transform:translate(-50%,-50%);pointer-events:none}
canvas{width:100%;aspect-ratio:1;display:block;cursor:crosshair;image-rendering:pixelated;border-radius:8px}
.scale{height:8px;margin:9px 0 4px;border-radius:5px}
.results h3{font-weight:650;font-size:16px}.results>h3{margin:20px 0 5px}
.hist,.potential{max-width:500px;margin:18px 0}.hist .hint{margin-top:4px}
.bins{display:flex;align-items:end;margin-top:8px}.bins div{flex:1;text-align:center}
.bins b{display:block;background:var(--accent);margin:0 2px;border-radius:3px 3px 0 0}
.bins small{display:block;border-top:1px solid var(--line)}
.notes code{display:block;width:fit-content;max-width:100%;white-space:normal;overflow-wrap:anywhere;line-height:1.9;margin:8px 0}
@media(max-width:720px){.fields{gap:8px}.fields label{font-size:13px}.views{grid-template-columns:1fr}.timing{font-size:13px}.editor{padding:16px 12px}.reset{font-size:13px}}
</style>
