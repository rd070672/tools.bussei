<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import ResultViews from '../ResultViews.vue'
import {ref,shallowRef,computed,watch,onMounted,onBeforeUnmount,nextTick} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Plot from '../md/Plot.vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from '../simulation-files.mjs'
import Settings from './Settings.vue'
import Sweep from './Sweep.vue'
import {waves,waveDefault,waveGrid,c,units as hz} from './wave-models.mjs'
import {fields,fieldDefault,fieldGrid,isAxis} from './field-models.mjs'
import {validate} from './controls.mjs'
import {heat,fmt,metricName,units,waveArray,phaseArray} from './view.mjs'
import {gridContent,fieldImage} from './export.mjs'
const props=defineProps({high:Boolean})
const high=props.high,menu=high?waves:fields,defaults=high?waveDefault:fieldDefault
const p=ref(defaults()),version=ref(0),grid=shallowRef(),r=shallowRef(),scan=shallowRef(),canvas=ref()
const issue=ref(''),busy=ref(false),progress=ref(0),pos=ref(0),playing=ref(false),field=ref('geometry'),scale=ref({})
const cross=ref([0,0]),vertical=ref(false),vector=ref(false),lines=ref(true),mesh=ref(false),repr=ref('abs'),specKey=ref('R')
const retained=shallowRef(),te=computed(()=>p.value.pol==='TE'),axis=computed(()=>isAxis(p.value)),layer=computed(()=>p.value.mode==='layers')
const length=computed(()=>p.value.band==='THz'?'µm':'mm'),timeUnit=computed(()=>p.value.band==='THz'?'fs':'ps')
const duration=computed(()=>(grid.value?.dt||0)*(p.value.band==='THz'?1e15:1e12))
const frame=computed(()=>r.value?.frames?.[pos.value])
const maps=computed(()=>!r.value?[]:high?[...(te.value?['Hz','Ex','Ey']:['Ez','Hx','Hy']),'E2','S','energy']:Object.keys(r.value.values))
const phaseable=computed(()=>p.value.mode==='ac'&&['J','Bx','By','flux','A'].includes(field.value))
const values=computed(()=>{
 if(!grid.value)return null
 if(!r.value||field.value==='geometry')return grid.value.tag
 if(high)return waveArray(frame.value,p.value,field.value,grid.value)
 // Only AC phasors have an amplitude. Preserve the sign of DC components.
 return phaseable.value?phaseArray(r.value,field.value,pos.value,repr.value):r.value.values[field.value]
})
const viewName=k=>axis.value&&k==='Bx'?'Br (T)':axis.value&&k==='By'?'Bz (T)':units[k]
const title=computed(()=>phaseable.value&&repr.value==='phase'?field.value+' (°)':viewName(field.value))
const profile=computed(()=>{
 const g=grid.value,d=values.value
 if(!g||!d)return []
 return Array.from({length:vertical.value?g.h:g.n},(_,i)=>[(i+.5)*g.dx,d[vertical.value?cross.value[0]+i*g.n:cross.value[1]*g.n+i]])
})
const showOverlay=ref(true),byStep=ref(false)
function seekTrace(index){
 const step=byStep.value?trace.value[index][0]:trace.value[index][0]/duration.value
 pause()
 const dist=i=>Math.abs(r.value.frames[i].step-step)
 pos.value=r.value.frames.reduce((best,_,i)=>dist(i)<dist(best)?i:best,0)
}
const spectrum=computed(()=>r.value?.spec?.map(row=>[row.f,row[specKey.value]]))
const trace=computed(()=>{
 const a=r.value?.trace
 if(!a)return []
 // Retain each interval's extrema so decimation cannot erase oscillations.
 const rows=[],stride=a.length<=2800?1:Math.ceil(a.length/1400)
 for(let j=0;j<a.length;j+=stride){
  let lo=j,hi=j
  for(let i=j+1;i<Math.min(j+stride,a.length);i++){
   if(a[i]<a[lo])lo=i
   if(a[i]>a[hi])hi=i
  }
  for(const i of lo===hi?[lo]:[Math.min(lo,hi),Math.max(lo,hi)])rows.push([(i+1)*(byStep.value?1:duration.value),a[i]])
 }
 return rows
})
const traceIndex=computed(()=>{
 const t=frame.value?.step*(byStep.value?1:duration.value)
 return trace.value.reduce((best,row,i,all)=>Math.abs(row[0]-t)<Math.abs(all[best][0]-t)?i:best,0)
})
const limit=computed(()=>high?r.value?.frames.length-1:359)
const modelName=computed(()=>menu[p.value.mode][1][p.value.model])
const keepKey=computed(()=>[p.value.mode,p.value.band,p.value.pol,title.value,vertical.value,repr.value].join('/'))
const peak=computed(()=>r.value&&high?Math.min(r.value.metrics.peak,1e10):0)
const placing=ref(-1)
let worker,timer,mounted=false
function pause(){clearInterval(timer);playing.value=false}
function stop(){meter.end();pause();worker?.terminate();worker=null;busy.value=false}
function play(){
 if(playing.value)return pause()
 if(!high){repr.value='instant';if(!phaseable.value)field.value='By'}
 playing.value=true
 timer=setInterval(()=>{pos.value=(pos.value+(high?1:5))%(limit.value+1)},high?85:55)
}
function preview(){
 stop();r.value=null;scan.value=null;issue.value='';field.value='geometry';pos.value=0;repr.value='abs'
 const a=p.value
 try{
  validate(a)
  const g=high?waveGrid(a):fieldGrid(a)
  grid.value=g
  cross.value=[Math.floor(a.probeX*g.n/100),Math.floor(a.probeY*g.h/100)]
  if(g.flat)vertical.value=false
 }catch(e){issue.value=e.message;grid.value=null}
}
watch(p,preview,{deep:true,immediate:true})
function change(mode,key){
 placing.value=-1
 p.value=defaults(mode,key);version.value++;retained.value=null
 if(mounted){
  const url=new URL(location.href)
  url.searchParams.set('mode',mode);url.searchParams.set('model',p.value.model);url.hash=''
  history.replaceState(history.state,'',url)
 }
}
function calculate(sweep=null){
 if(busy.value||!grid.value)return
 pause();issue.value='';scan.value=null;progress.value=0
 const w=new Worker(new URL('./simulation.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.progress!=null){progress.value=data.progress;return}
  meter.end(data.error?'error':'complete');stop()
  if(data.error){issue.value=data.error;return}
  if(data.sweep){scan.value=data.sweep;return}
  const result=data.result
  if(high){
   let best=0,index=0
   result.frames.forEach((row,i)=>{
    let sum=0
    for(const x of row.main)sum+=x*x
    if(sum>best){best=sum;index=i}
   })
   pos.value=p.value.signal==='pulse'?index:result.frames.length-1
   specKey.value=layer.value?'R':'amplitude'
  }else pos.value=0
  r.value=result
  field.value=high?(te.value?'Hz':'Ez'):p.value.mode==='current'?'J':p.value.mode==='electro'?'V':p.value.mode==='ac'&&result.metrics.power>0?'J':'B'
 }
 w.onerror=()=>{if(worker!==w)return;meter.end('error');issue.value='計算を開始できません。ページを再読み込みしてください。';stop()}
 meter.start();w.postMessage({p:JSON.parse(JSON.stringify(p.value)),sweep})
}
function draw(){
 const g=grid.value,d=values.value
 if(!canvas.value||!g||!d)return
 const opts={geometry:field.value==='geometry',mesh:mesh.value}
 if(!opts.geometry){
  if(high&&['Ez','Hz'].includes(field.value))opts.scale=peak.value
  if(!high){
   const v=k=>phaseArray(r.value,k,pos.value,'instant')
   if(lines.value)opts.contour=v(r.value.values.flux?'flux':'V')
   if(vector.value){
    const x=v(r.value.values.B?'Bx':'Ex'),y=v(r.value.values.B?'By':'Ey')
    opts.arrows=i=>[x[i],-y[i]]
   }
  }else if(vector.value){
   const {main,x,y}=frame.value,s=te.value?1:-1
   opts.arrows=i=>[s*main[i]*y[i],-s*main[i]*x[i]]
  }
 }
 scale.value=heat(canvas.value,d,g.n,g.h,g.tag,cross.value,opts)
}
watch([values,cross,lines,mesh,vector,canvas,pos,repr],draw,{flush:'post'})
onMounted(()=>{
 const url=new URL(location.href),m=url.searchParams.get('mode'),k=url.searchParams.get('model')
 if(Object.hasOwn(menu,m))change(m,Object.hasOwn(menu[m][1],k)?k:undefined)
 mounted=true
 nextTick(()=>{draw();if(!location.hash&&!url.search)calculate()})
})
onBeforeUnmount(stop)
function pick(e){
 const b=canvas.value.getBoundingClientRect(),g=grid.value
 const q=p.value.pieces[placing.value]
 if(q){
  q.x=Math.round(1000*(e.clientX-b.left)/b.width)/10
  q.y=Math.round(1000*(e.clientY-b.top)/b.height)/10
  placing.value=-1
  return
 }
 const cell=(x,n)=>Math.min(n-1,Math.max(0,Math.floor(x*n)))
 cross.value=[cell((e.clientX-b.left)/b.width,g.n),cell((e.clientY-b.top)/b.height,g.h)]
}
function probe(){
 const [i,j]=cross.value,g=grid.value
 p.value.probeX=(i+.5)*100/g.n;p.value.probeY=(j+.5)*100/g.h
 nextTick(()=>calculate())
}
const profilePlot=ref(null),tracePlot=ref(null),spectrumPlot=ref(null)
const files=computed(()=>{
 const g=grid.value,d=values.value,key=field.value,a=r.value,sw=scan.value
 const items=[
  file('field.png','分布 PNG',()=>canvasPng(fieldImage(canvas.value,modelName.value+' · '+title.value,fmt(scale.value.lo)+' … '+fmt(scale.value.hi)+'    '+g.n+' × '+g.h))),
  file('grid.csv','分布 CSV',()=>gridRows(g,d,key,length.value)),
  file('profile.csv','断面 CSV',()=>[[length.value,key],...profile.value]),
  plotFile('profile.png','断面 PNG',()=>profilePlot.value.svg,'断面プロファイル · '+title.value),
  jsonFile('conditions.json','条件 JSON',()=>({settings:p.value,metrics:a.metrics,step:frame.value?.step,steps:a.steps,phase:high?undefined:pos.value,field:key,representation:phaseable.value?repr.value:undefined,dx:g.dx,dx_unit:length.value,dt:g.dt,cross:cross.value,vertical:vertical.value,spectrum:high?specKey.value:undefined})),
  ...['npy','vtk'].map(ext=>file(key+'.'+ext,ext.toUpperCase(),()=>gridContent(ext,g,d,key)))
 ]
 if(high)items.push(
  file('waveform.csv','波形 CSV',()=>[['time_'+timeUnit.value,te.value?'Hz':'Ez'],...Array.from(a.trace,(v,i)=>[(i+1)*duration.value,v])]),
  plotFile('waveform.png','波形 PNG',()=>tracePlot.value.svg,te.value?'Hz (A/m)':'Ez (V/m)'),
  file('spectrum.csv','スペクトル CSV',()=>[Object.keys(a.spec[0]),...a.spec.map(Object.values)]),
  plotFile('spectrum.png','スペクトル PNG',()=>spectrumPlot.value.svg,'スペクトル · '+specKey.value))
 if(sw)items.push(file('sweep.csv','',()=>[[sw.x.key,sw.y.key||'unused',sw.metric],...sw.rows]))
 const prev=retained.value
 if(prev?.key===keepKey.value){
  items.push(file('profile-reference.csv','比較断面 CSV',()=>[[length.value,key],...prev.profile]))
  if(high&&prev.specKey===specKey.value)items.push(file('spectrum-reference.csv','比較スペクトル CSV',()=>[[p.value.band,prev.specKey],...prev.spectrum]))
 }
 return items
})
function* gridRows(g,d,key,unit){
 yield ['x_'+unit,'depth_'+unit,key]
 for(let i=0;i<d.length;i++)yield [(i%g.n+.5)*g.dx,(Math.floor(i/g.n)+.5)*g.dx,d[i]]
}
</script>
<template>
 <div class="physics-tool em">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>{{high?'FDTDシミュレーション':'電磁界シミュレーション'}}</h1>
   <p class="tool-desc">{{high?'光・電磁波の伝搬と材料による反射、透過、吸収を調べます。':'磁石、コイル、電極、導体の形状と物性から静電磁場や交流応答を調べます。'}}</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="change(p.mode,p.model)" hide-sources/>
   <h2 class="tool-heading">解析対象を選択</h2>
   <div class="modes">
    <button v-for="([s],k) in menu" :key="k" :aria-pressed="k===p.mode" @click="change(k)">{{s}}</button>
   </div>
   <div class="workbench">
    <section class="editor" data-conditions>
     <select hidden aria-label="mode" class="hidden" :value="p.mode" @change="change($event.target.value)"><option v-for="([s],k) in menu" :key="k" :value="k">{{s}}</option></select>
     <div class="bar"><h2>{{menu[p.mode][0]}}</h2><button class="link" @click="change(p.mode,p.model)">初期値に戻す</button></div>
     <label>解析モデル<select name="model" :value="p.model" @change="change(p.mode,$event.target.value)"><option v-for="(s,k) in menu[p.mode][1]" :key="k" :value="k">{{s}}</option></select></label>
     <Settings :key="version" :p="p"/>
     <p class="hint">材料例は比較用の代表値です。材料を選ぶと物性を更新し、モデルを変えると設定を初期化します。</p>
     <p v-if="high&&grid" class="hint">λ₀ = {{fmt(c/hz(p)/p.freq/(p.band==='GHz'?1e-3:1e-6))}} {{length}}　Δt = {{fmt(duration)}} {{timeUnit}}　<span>最短波長の格子数</span> {{fmt(grid.ppw)}}</p>
     <p v-if="high&&grid" class="hint"><span>実行ステップ数</span> {{grid.steps}}　<span>伝搬時間からの目安</span> {{grid.needed}}</p>
     <p v-if="high&&grid&&!layer" class="hint"><span>観測時間による周波数分解能</span>　{{fmt(1/(grid.steps*grid.dt*hz(p)))}} {{p.band}}</p>
     <p v-if="!high&&grid" class="hint">{{axis?'軸対称（左端が回転軸）':['skin','laminate'].includes(p.model)?'無限平板の拡散解':'2次元平面・三角形一次要素'}}</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>{{modelName}}</h2><button v-if="busy" class="action" @click="stop">停止 {{Math.round(progress*100)}}%</button><button data-bs-run v-else class="action run" :disabled="!grid" @click="calculate()">計算開始</button></div>
     <p v-if="issue" class="problem" role="alert">{{issue}}</p>
     <template v-if="grid">
      <div class="bar">
       <select name="display" v-model="field" aria-label="field"><option v-for="k in ['geometry',...maps]" :value="k" :key="k">{{viewName(k)}}</option></select>
       <span>{{grid.n}} × {{grid.h}}　Δ = {{fmt(grid.dx)}} {{length}}</span>
      </div>
      <label v-if="p.model==='custom'">図をタップしたときの操作<select name="place" v-model="placing"><option :value="-1">断面を移動</option><option v-for="(_,i) in p.pieces" :key="i" :value="i">#{{i+1}} <span>中心を移動</span></option></select></label>
      <canvas :class="{axis}" ref="canvas" width="920" :height="grid.flat?175:Math.round(920*grid.h/grid.n)" @click="pick" :aria-label="title"/>
      <div class="scale" v-if="field!=='geometry'"><span>{{fmt(scale.lo)}}</span><div :class="{signed:scale.both}"/><span>{{fmt(scale.hi)}}</span></div>
      <div class="tools" v-if="r&&!layer">
       <button v-if="!high" :aria-pressed="lines" @click="lines=!lines">等高線</button>
       <button :aria-pressed="vector" @click="vector=!vector">{{high?'エネルギー流':'ベクトル'}}</button>
       <button v-if="!high&&!['skin','laminate'].includes(p.model)" :aria-pressed="mesh" @click="mesh=!mesh">メッシュ</button>
      </div>
      <select v-if="r&&phaseable" v-model="repr" aria-label="phase" @change="pause"><option value="abs">振幅</option><option value="phase">位相 (°)</option><option value="instant">瞬時値</option></select>
      <div class="timing" v-if="r&&(high||p.mode==='ac')">
       <button @click="play">{{playing?'一時停止':'再生'}}</button>
       <input type="range" min="0" :max="limit" v-model.number="pos" aria-label="frame" @input="pause();if(!high){repr='instant';if(!phaseable)field='By'}">
       <span>{{high?frame.step+' / '+r.steps+' · '+fmt(frame.step*duration)+' '+timeUnit:pos+'°'}}</span>
      </div>
      <p class="hint">図をタップして断面を移動します。</p>
      <p class="point">{{fmt((cross[0]+.5)*grid.dx)}} {{length}} · {{grid.flat?'':fmt((cross[1]+.5)*grid.dx)+' '+length}}　<span>{{title}}</span>　{{fmt(values[cross[1]*grid.n+cross[0]])}}</p>
      <button v-if="high&&!busy" class="link" @click="probe">この位置で波形を再計算</button>
      <p class="warning" v-for="w in r?.warnings||grid.warnings" :key="w">{{w}}</p>
      <p class="hint" v-if="layer&&p.disp==='measured'">実測値の損失に導電率を含めます。スペクトル計算では導電率を重ねて加算しません。</p>
      <div v-if="r" class="metrics">
       <div v-for="(v,k) in r.metrics" :key="k"><span>{{metricName(k,p)}}</span><strong>{{fmt(v)}}</strong></div>
      </div>
     </template>
    </section>
   </div>
   <template v-if="r">
    <ResultViews :key="p.mode" v-slot="{view:chart}" :options="[['cross','断面プロファイル'],high&&['spectrum','スペクトル'],high&&['wave','時間波形']]">
    <div class="plots single-plot">
     <div v-if="chart!=='wave'" class="compare-controls">
      <button @click="showOverlay=true;retained={key:keepKey,profile,spectrum,specKey,model:modelName}">この結果を比較用に保持</button>
      <button v-if="retained" @click="retained=null">比較を解除</button>
      <label v-if="retained?.key===keepKey&&(chart==='cross'||retained.specKey===specKey)" class="plot-check"><input type="checkbox" v-model="showOverlay">{{retained.model}} を重ねる（破線）</label>
      <p v-else-if="retained">表示量と断面方向を保持した結果に合わせると比較できます。</p>
     </div>
     <section v-show="chart==='cross'">
      <div class="bar"><h2>断面プロファイル</h2><button v-if="!layer" @click="vertical=!vertical">{{vertical?'↕':'↔'}}</button></div>
      <p>{{title}}</p>
      <Plot ref="profilePlot" :precise="high" :points="profile" :axis="(vertical?'↓ ':'→ ')+length" :reference="showOverlay&&retained?.key===keepKey?retained.profile:null"/>

     </section>
     <section v-show="chart==='spectrum'" v-if="high">
      <h2>{{layer?'多層膜スペクトル（伝達行列法）':'観測点のスペクトル'}}</h2>
      <select v-if="layer" v-model="specKey" name="spectrum"><option v-for="k in ['R','T','A','RL',...(p.back==='pec'?[]:['SE'])]" :key="k" :value="k">{{metricName(k,p)}}</option></select>
      <p v-else>{{te?'Hz (A/m)':'Ez (V/m)'}}</p>
      <Plot ref="spectrumPlot" :precise="high" :points="spectrum" :axis="p.band" :reference="showOverlay&&retained?.specKey===specKey&&retained.key===keepKey?retained.spectrum:null"/>
     </section>
     <section v-show="chart==='wave'" v-if="high">
      <div v-if="r.energyBudget">
       <h3>パルスのエネルギー収支（FDTD）</h3>
       <p>{{p.n}} 分割　反射 {{fmt(100*r.energyBudget.R)}} % · 透過 {{fmt(100*r.energyBudget.T)}} % · ジュール損失 {{fmt(100*r.energyBudget.A)}} % · 残差 {{fmt(100*r.energyBudget.residual)}} %</p>
       <small>膜前後の流束と膜内の導電損失を時間積分。残差には終了時に残る場と離散化誤差を含みます。周波数ごとの伝達行列法の値とは区別してください。</small>
      </div>
      <p v-else-if="layer">多層膜の TM パルスでは、反射・透過・ジュール損失の収支も計算します。</p>
      <h2>観測点の時間波形</h2>
      <p>{{te?'Hz (A/m)':'Ez (V/m)'}} · {{fmt(p.probeX)}}% {{layer?'':' / '+fmt(p.probeY)+'%'}}</p>
      <label>横軸<select v-model="byStep"><option :value="false">時間 ({{timeUnit}})</option><option :value="true">ステップ</option></select></label>
      <Plot ref="tracePlot" :precise="high" :points="trace" :axis="byStep?'Step':timeUnit" :index="traceIndex" @pick="seekTrace"/>
      <p>グラフを選ぶと最も近い保存時刻の場を表示します。ステップ {{frame.step}} · {{fmt(frame.step*duration)}} {{timeUnit}}</p>
     </section>
    </div></ResultViews>
    <details class="tool-fold"><summary>結果を保存<small>表示図・格子データ・計算条件</small></summary>

      <p>PNG は表示図、NPY と VTK は表示量の格子データ、JSON は条件と評価量です。</p>
      <SimulationFiles :name="(high?'fdtd-':'em-')+p.model" :items="files"/>
    </details>

<details class="tool-fold scan-options" ><summary>パラメータスイープ</summary>
    <Sweep class="sweep" :p="p" :r="r" :busy="busy" :scan="scan" @run="calculate"/>
</details>
   </template>
<details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
   <div class="vp-doc"><slot :mode="p.mode" :p="p"/></div>
</details>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.hidden{display:none}
.modes,.plots,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.modes{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:16px 0}
.modes button,.tools button,.plots button,.timing button{padding:9px 12px;font-size:14px;line-height:1.5;background:var(--vp-c-brand-soft);color:var(--accent);border-radius:9px;font-weight:600}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1)}
.modes button[aria-pressed=true],.tools button[aria-pressed=true],.run{background:var(--vp-c-brand-3);color:white}
.link{color:var(--accent);font-size:14px}
.workbench{margin-bottom:18px}
canvas{cursor:crosshair;width:100%;display:block;touch-action:manipulation;border-radius:8px;background:#101e3c}
canvas.axis{width:55%;margin:auto}
.tools,.scale,.timing{display:flex;gap:8px;align-items:center;margin:12px 0;flex-wrap:wrap}
.timing input,.scale div{flex:1;min-width:80px;padding:0;accent-color:var(--accent)}
.timing,.bar span,.scale,.point,.plots p,.warning{font-size:13px;line-height:1.7}
.warning{color:var(--vp-c-warning-1);margin-top:10px}
.scale div{height:9px;border-radius:6px;background:linear-gradient(90deg,#0d173a,#1c529e,#0fafc6,#efd560,#f34e38)}
.scale .signed{background:linear-gradient(90deg,#225dd3,#2ed3ff,#0f1935,#ff9e58,#fe3d48)}
.metrics{margin-top:15px}.metrics div{border-top:1px solid var(--line);padding:8px 0}
.metrics span{display:block;color:var(--muted);font-size:13px}.metrics strong{color:var(--accent);font-size:20px}
.plots section,.sweep{border:1px solid var(--line);border-radius:14px;padding:20px;min-width:0}
.plots h2,.sweep :deep(h2){font-size:17px;font-weight:650;margin:0 0 10px}
.sweep{margin:16px 0}.notes{width:100%;max-width:none}
.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .workbench,.plots{grid-template-columns:1fr}.modes{grid-template-columns:1fr 1fr}
 .editor,.answers,.plots section,.sweep{padding:16px 12px}
 .modes button{padding:10px 5px;font-size:13px}.metrics strong{font-size:17px}
}
</style>
