<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {ref,shallowRef,computed,watch,onMounted,onBeforeUnmount,defineAsyncComponent,nextTick} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Plot from '../md/Plot.vue'
import ResultViews from '../ResultViews.vue'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from '../simulation-files.mjs'
import {defaults,choices,modes,keys,inputs,divisions,validate,labels,histories,shaped} from './model.mjs'
import {specimens,selectSpecimen,outline,usesContour} from './specimens.mjs'
import {mesh} from './mesh.mjs'
import {supportsFit} from './elastic-fit.mjs'
import {centroids,section,draw,fmt,snapshot,table} from './view.mjs'
import {materials,available,applyMaterial,materialId,sizes,sizeId,sizeLength,resize,changeUnit,mmPerUnit,solverInput,inputSpec} from './examples.mjs'

const p=ref(defaults()),grid=shallowRef(),frames=shallowRef(),pos=ref(0),selected=ref(0)
const params=computed(()=>solverInput(p.value))
const unit=computed(()=>p.value.unit||'mm')
const material=computed(()=>materialId(p.value))
const scaleId=computed(()=>sizeId(p.value))
function sizeText(s){
 const mm=sizeLength(p.value,s)
 return mm>=1000?mm/1000+' m':mm+' mm'
}
function selectSize(s){
 if(!s)return
 p.value=resize(p.value,s)
}
const method=ref('fem'),report=shallowRef()
const ModelComparison=defineAsyncComponent(()=>import('./ModelComparison.vue'))
const notesOpen=ref(false),comparison=shallowRef()
const tensile=computed(()=>['elastic','plastic'].includes(p.value.mode))
const local=computed(()=>p.value.mode==='plastic'||shaped(p.value))
const runnable=computed(()=>grid.value&&(method.value==='fem'||local.value||supportsFit(p.value)))
const modelUrls={
 8:new URL('./elastic-8.bin',import.meta.url).href,
 16:new URL('./elastic-16.bin',import.meta.url).href,
 24:new URL('./elastic-24.bin',import.meta.url).href,
 32:new URL('./elastic-32.bin',import.meta.url).href
}
const busy=ref(false),progress=ref(0),issue=ref(''),playing=ref(false)
const canvas=ref(),profilePlot=ref(),historyPlot=ref(),showMesh=ref(false),vertical=ref(false)
const field=ref(''),metric=ref(''),deform=ref(false),lock=ref(true),retained=shallowRef()
const title=computed(()=>choices[p.value.mode]?.[p.value.kind]||modes[p.value.mode])
const frame=computed(()=>frames.value?.[pos.value])
const samples=computed(()=>frame.value&&centroids(grid.value,frame.value.values[field.value],field.value))
const cell=computed(()=>grid.value?.cells[selected.value])
const profile=computed(()=>samples.value?section(grid.value,samples.value,selected.value,vertical.value):[])
const axis=computed(()=>(vertical.value?'y':'x')+' ('+unit.value+')')
const coordinate=v=>v/mmPerUnit(p.value)
const plotted=rows=>rows?.map(([x,...rest])=>[coordinate(x),...rest])
const displayProfile=computed(()=>plotted(profile.value))
const history=computed(()=>histories[p.value.kind])
const trace=computed(()=>history.value&&frames.value?.map(({metrics:m})=>[m[history.value[0]],m[metric.value]]))
const last=computed(()=>frames.value?.length-1)
const limits=computed(()=>frames.value?.map(f=>{
 const d=centroids(grid.value,f.values[field.value],field.value)
 return [Math.min(...d),Math.max(...d)]
}))
const range=computed(()=>!frames.value?null:lock.value?
 [Math.min(...limits.value.map(r=>r[0])),Math.max(...limits.value.map(r=>r[1]))]:limits.value[pos.value])
const factor=computed(()=>{
 const u=frames.value?.at(-1).values
 if(!deform.value||!u?.ux)return 0
 const span=Math.max(...u.ux.map(Math.abs),...u.uy.map(Math.abs))
 return Math.min(100,.08*params.value.height/(span||1))
})
const hints={
 elastic:'左端の x 変位と左下の y 変位を固定し、右端を引っ張ります。',
 plastic:'右端の変位を段階的に増やします。降伏後の相当塑性ひずみと公称応力を比較できます。',
 crack:'対称な二重片持ちはりの上半分を表示します。高さは片腕の値です。赤線はき裂面、赤丸は先端です。',
 steady:'左右の温度を固定し、上下を断熱します。中央の長方形だけが発熱します。',
 transient:'初期温度から左端だけを瞬時に変更します。上下は断熱、中央の長方形は一定発熱です。'
}
let worker,timer,locate
function pause(){clearInterval(timer);playing.value=false}
function stop(){meter.end();pause();worker?.terminate();worker=null;busy.value=false}
function play(){
 if(playing.value)return pause()
 if(pos.value===last.value)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value>=last.value)pause()},140)
}
function change(mode,kind){
 let next=defaults(mode,kind)
 const prev=p.value
 if(mode!==prev.mode||next.kind!==prev.kind){
  if(scaleId.value)next=resize(next,scaleId.value)
  next=changeUnit(next,unit.value)
  if(prev.mode==='heat'&&mode==='heat'){
   for(const k of ['length','height','n','left','right','source','k'])next[k]=prev[k]
  }
  if(tensile.value&&next.shape){
   for(const k of ['shape','length','height','thickness','n','neck','gaugeLength','gaugeWidth','holeSize','cx','cy','radius','contours','young','nu']){
    if(k in prev)next[k]=prev[k]
   }
  }
  if(available(next).includes(material.value))next=applyMaterial(next,material.value)
 }
 p.value=next
 method.value='fem'
 retained.value=null;showMesh.value=false;deform.value=false;vertical.value=false;lock.value=true
}
const plate='M3 3H77V33H3Z'
const hole=x=>'M'+(x-6)+' 18a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z'
const icons={
 plain:plate,
 neck:'M3 3H21L40 11L59 3H77V33H59L40 25L21 33H3Z',
 dumbbell:'M3 3H13C19 3 19 11 25 11H55C61 11 61 3 67 3H77V33H67C61 33 61 25 55 25H25C19 25 19 33 13 33H3Z',
 circle:plate+hole(40), pair:plate+hole(25)+hole(55),
 slot:plate+'M29 12H51a6 6 0 0 1 0 12H29a6 6 0 0 1 0-12Z',
 diamond:plate+'M25 18L40 9L55 18L40 27Z',
 notch:'M3 3H32L40 12L48 3H77V33H3Z'+hole(25)+hole(55),
 custom:'M3 3H16L27 11L58 3H77V25H57L48 33H3Z M16 14L28 25H16Z'+hole(46)
}
watch([p,method],()=>{
 comparison.value=null
 const a=params.value
 if(busy.value)stop()
 pause();frames.value=null;report.value=null;pos.value=0;issue.value='';grid.value=null;locate=null
 try{
  validate(a)
  const g=mesh(a)
  grid.value=g
  if(g.irregular){
   const d=c=>(c.x-a.length/2)**2+(c.y-a.height/2)**2
   selected.value=g.cells.reduce((best,c,i)=>d(c)<d(g.cells[best])?i:best,0)
  }else selected.value=2*((g.nx/2)*g.ny+g.ny/2)
 }catch(e){issue.value=e.message}
},{deep:true,immediate:true})
function run(){
 if(busy.value||!runnable.value)return
 pause();progress.value=0;issue.value=''
 try{
  const w=worker??new Worker(new URL('./fem.worker.mjs',import.meta.url),{type:'module'})
  worker=w;busy.value=true
  w.onmessage=({data})=>{
   if(worker!==w)return
   if(data.progress!=null){progress.value=data.progress;return}
   busy.value=false
   if(data.error){meter.end('error');stop();issue.value=data.error;return}
   report.value=data.report
   comparison.value=data.comparison
   field.value=({elastic:'mises',plastic:'plastic',crack:'sy'})[p.value.mode]||Object.keys(data.frames[0].values)[0]
   metric.value=history.value?.[1]
   pos.value=data.frames.length-1
   frames.value=data.frames;meter.end('complete');
  }
  w.onerror=()=>{if(worker===w){meter.end('error');stop();issue.value='計算を開始できません。ページを再読み込みしてください。'}}
  meter.start();w.postMessage({params:params.value,method:method.value,url:modelUrls[p.value.n]})
 }catch(e){meter.end('error');stop();issue.value=e.message}
}
async function compareHere(){
 method.value='compare'
 await nextTick()
 run()
}
function render(){
 if(!canvas.value||!grid.value)return
 locate=draw(canvas.value,params.value,grid.value,{unit:unit.value,samples:samples.value,range:range.value,selected:selected.value,
  profile:profile.value,mesh:showMesh.value,values:frame.value?.values,amplify:factor.value,crack:frame.value?.metrics.crack})
}
watch([canvas,grid,samples,profile,range,showMesh,factor],render,{flush:'post'})
function pick(e){
 if(!frame.value||!locate)return
 const el=canvas.value,b=el.getBoundingClientRect()
 const i=locate((e.clientX-b.left)*el.width/b.width,(e.clientY-b.top)*el.height/b.height)
 if(i>=0)selected.value=i
}
onMounted(async()=>{
 if(!location.hash.startsWith('#settings=')){
  const query=new URL(location.href).searchParams
  const mode=query.get('mode'),shape=query.get('shape')
  if(Object.hasOwn(modes,mode))change(mode)
  if(tensile.value&&Object.hasOwn(specimens,shape))p.value=selectSpecimen(p.value,shape)
  await nextTick()
 }
 render()
 if(!location.hash)run()
})
onBeforeUnmount(stop)
const reference=computed(()=>retained.value?.field===field.value&&retained.value.vertical===vertical.value?retained.value.points:null)
const displayReference=computed(()=>plotted(reference.value))
const files=computed(()=>{
 const {values,metrics}=frame.value,g=grid.value,k=field.value,m=metric.value
 const rows=profile.value.map(([x,v,i,gap])=>[i,g.cells[i].x,g.cells[i].y,v,...(g.irregular?[x,Number(gap)]:[])])
 const step=pos.value,all=frames.value,scale=range.value,header=Object.keys(metrics)
 const caption=[title.value,specimens[p.value.shape],materials[material.value]?.name,p.value.length+' '+unit.value].filter(Boolean).join(' · ')+(report.value.method==='fem'?'':' (Surrogate)')+' · '+labels[k]+'   #'+step+(factor.value?'   ×'+fmt(factor.value):'')
 const items=[
  file('field.png','分布 PNG',()=>canvasPng(snapshot(canvas.value,caption,scale))),
  file('nodes.csv','節点 CSV',()=>table(g,values,true)),
  file('elements.csv','要素 CSV',()=>table(g,values,false)),
  file('profile.csv','断面 CSV',()=>[['element','x_mm','y_mm',labels[k],...(g.irregular?['section_mm','gap_before']:[])],...rows]),
  plotFile('profile.png','断面 PNG',()=>profilePlot.value.svg,caption),
  jsonFile('conditions.json','条件 JSON',()=>({settings:params.value,material:material.value,materialName:materials[material.value]?.name,
   displayUnit:unit.value,sizeFactor:scaleId.value?Number(scaleId.value):null,units:Object.fromEntries(keys(p.value).map(x=>[x,inputs[x][0]])),
   solver:report.value,step,metrics,labels,field:k,scale,displacementScale:factor.value,element:selected.value,axis:axis.value,mesh:showMesh.value}))
 ]
 if(trace.value)items.push(
  file('history.csv','履歴 CSV',()=>[header.map(x=>labels[x]),...all.map(f=>header.map(x=>f.metrics[x]))]),
  plotFile('history.png','履歴 PNG',()=>historyPlot.value.svg,title.value+' · '+labels[m]))
 if(reference.value)items.push(file('reference.csv','比較断面 CSV',()=>[[vertical.value?'y_mm':'x_mm',labels[k]],...reference.value.map(([x,v])=>[x,v])]))
 return items
})
</script>

<template>
 <div class="physics-tool fem">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>有限要素法（FEM）シミュレーション</h1>
   <p class="tool-desc">二次元の三角形要素で弾塑性変形、き裂進展、熱伝導を計算します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="change(p.mode,p.kind)"/>
   <h2 class="tool-heading">解析モデルを選択</h2>
   <div class="modes" data-share-switch>
    <button v-for="(name,key) in modes" :key="key" :aria-pressed="p.mode===key" @click="change(key)">{{name}}</button>
   </div>
   <template v-if="tensile">
    <h2 class="tool-heading">初期形状を選択</h2>
    <div class="shapes" data-share-switch>
     <button v-for="(name,key) in specimens" :key="key" :data-shape="key" :aria-pressed="p.shape===key" @click="p=selectSpecimen(p,key)">
      <svg viewBox="0 0 80 36" aria-hidden="true"><path :d="icons[key]" fill="currentColor" fill-rule="evenodd"/></svg>
      <span>{{name}}</span>
     </button>
    </div>
   </template>
   <div class="workbench">
    <section class="editor" data-conditions>
     <div class="bar"><h2>{{modes[p.mode]}}</h2><button class="action" @click="change(p.mode,p.kind)">初期値に戻す</button></div>
     <label v-if="choices[p.mode]">解析条件<select name="kind" :value="p.kind" @change="change(p.mode,$event.target.value)">
      <option v-for="(name,k) in choices[p.mode]" :key="k" :value="k">{{name}}</option>
     </select></label>
     <label>材料・物質<select name="material" :value="material" @change="p=applyMaterial(p,$event.target.value)">
      <option value="default">教材の初期物性</option>
      <option v-for="id in available(p)" :key="id" :value="id">{{materials[id].name}}</option>
      <option value="manual">手入力</option>
     </select></label>
     <div class="dimensions">
      <label>寸法例<select name="size" :value="scaleId" :disabled="!(p.length>0)" @change="selectSize($event.target.value)">
       <option value="" disabled>任意の長さ</option>
       <option v-for="(name,s) in sizes" :key="s" :value="s">{{name}} · {{sizeText(s)}}</option>
      </select></label>
      <label>長さ単位<select name="lengthUnit" :value="unit" @change="p=changeUnit(p,$event.target.value)">
       <option value="mm">mm</option><option value="m">m</option>
      </select></label>
     </div>
     <p v-if="p.mode==='plastic'" class="hint">材料選択で弾性定数と降伏応力を設定します。硬化係数は別途指定してください。</p>
     <p v-if="p.mode==='crack'" class="hint">材料選択で弾性定数を設定します。臨界エネルギー解放率は別途指定してください。寸法例に合わせて開口変位も変わります。</p>
     <p v-if="p.mode==='heat'" class="hint">寸法例に合わせて発熱密度と非定常解析の終了時刻も変わります。</p>
     <p v-if="unit==='m'&&p.thickness" class="hint">板厚・開口変位・変位の単位は mm です。</p>
     <template v-if="tensile">
      <template v-if="p.shape==='custom'">
       <label>輪郭と穴 ({{unit}})<textarea name="contours" rows="4" v-model="p.contours" spellcheck="false" maxlength="4096"/></label>
       <input type="hidden" data-share-text :data-private-input="p.contours.length>200?'':null" :value="p.contours.replace(/\r?\n/g,';')" @input="p.contours=$event.target.value.replace(/;/g,'\n')">
       <p class="hint">1行目は外形、2行目以降は穴です。頂点を x,y の順に空白で区切ります。円孔は C 中心x 中心y 半径 と入力します。</p>
      </template>
      <button v-else class="action" :disabled="!grid" @click="p={...p,shape:'custom',contours:outline(p)}">この輪郭を任意形状で編集</button>
     </template>
     <p v-if="p.shape==='dumbbell'" class="hint">平行部の長さと幅を指定できます。公称ひずみは試験片の全長を基準にします。</p>
     <p v-else-if="usesContour(p)" class="hint">左端を水平に固定し、右端を引っ張ります。穴の縁は自由表面です。</p>
     <p v-else class="hint">{{hints[p.kind]}}</p>
     <div class="parameters">
      <label v-for="key in keys(p)" :key="key">{{inputSpec(p,key)[0]}}
       <input :name="key" type="number" v-model.number="p[key]" :min="inputSpec(p,key)[1]" :max="inputSpec(p,key)[2]" :step="key==='steps'?1:'any'">
      </label>
      <label>長さ方向の分割数<select name="divisions" v-model="p.n"><option v-for="n in divisions" :key="n" :value="n">{{2*n}}</option></select></label>
     </div>
     <template v-if="tensile">
      <label class="method">計算方法<select name="method" v-model="method">
       <option value="fem">直接 FEM</option>
       <option value="fit">サロゲート（高速推定）</option>
       <option value="compare">サロゲートと FEM を比較</option>
      </select></label>
      <a class="surrogate-note" href="https://notes.bussei.jp/calc/simulation-surrogate#fem" target="_blank" rel="noopener">Notes｜FEMのサロゲートモデルの作り方と検証</a>
      <template v-if="method!=='fem'">
       <p v-if="local&&p.mode==='plastic'" class="hint">初回に FEM で単調引張の応答を作成します。同じ形状・材料で最大ひずみを下げると再利用できます。範囲を超えると再構築します。</p>
       <p v-else-if="local" class="hint">初回に FEM で変位場を求め、同じ形状・分割数・ポアソン比で再利用します。</p>
       <p v-else :class="supportsFit(p)?'hint':'problem'">適用範囲は長さ／高さ 1.5〜3、ポアソン比 0.2〜0.4、幅減少率 0〜60% です。</p>
      </template>
     </template>
     <p class="hint" v-if="p.mode==='crack'&&grid">実際の初期き裂長さ　{{fmt(Math.round(2*p.n*p.initial/p.length)*p.length/(2*p.n))}} {{unit}}</p>
     <p class="hint">初期値は教材用です。条件を変更すると計算結果が消えます。</p>
    </section>
    <section class="answers">
     <div class="bar"><h2>{{title}}<span v-if="tensile"> · {{specimens[p.shape]}}</span></h2>
      <button v-if="busy" class="action" @click="stop">停止 {{Math.round(progress*100)}}%</button>
      <button v-else class="action run" data-bs-run :disabled="!runnable" @click="run">計算開始</button>
     </div>
     <p v-if="issue" class="problem" role="alert">{{issue}}</p>
     <div v-if="report&&tensile" class="report" aria-live="polite">
      <strong>{{report.method==='fem'?'直接 FEM':'サロゲート推定値'}}</strong>　{{fmt(report.ms)}} ms
      <span v-if="report.errors"> / FEM　{{fmt(report.femMs)}} ms</span>
      <div v-if="report.model">
       <span v-if="report.model.reused">モデルを再利用</span>
       <span v-else><span>モデル作成</span>　{{fmt(report.trainingMs)}} ms</span>
       <span v-if="p.mode==='plastic'"><span>応答点数</span>　{{report.model.points}}</span>
      </div>
      <template v-if="report.errors">
       <p>最終ステップの FEM に対する相対誤差</p>
       <div><span>ミーゼス応力分布（L²）</span><b>{{fmt(report.errors.mises)}}%</b></div>
       <div><span>公称応力</span><b>{{fmt(report.errors.nominal)}}%</b></div>
       <div><span>最大ミーゼス応力</span><b>{{fmt(report.errors.peak)}}%</b></div>
       <template v-if="p.mode==='plastic'">
        <p>全ステップの最大絶対誤差</p>
        <div><span>公称応力</span><b>{{fmt(report.errors.curve)}} MPa</b></div>
        <div><span>相当塑性ひずみ（全要素）</span><b>{{fmt(report.errors.plastic)}} %pt</b></div>
       </template>
      </template>
      <small>計算時間はモデル読込・通信・描画を除きます。</small>
     </div>
     <template v-if="grid">
      <div class="bar">
       <select v-if="frame" name="display" v-model="field" aria-label="表示量"><option v-for="(_,k) in frame.values" :key="k" :value="k">{{labels[k]}}</option></select>
       <span>{{grid.nodes.length}} 節点 · {{grid.cells.length}} 要素</span>
      </div>
      <canvas ref="canvas" width="1040" :height="Math.max(280,Math.round(104+952*p.height/p.length))" @click="pick" :aria-label="frame?labels[field]:'要素分割'"/>
      <template v-if="frame">
       <div class="scale"><span>{{fmt(range[0])}}</span><div/><span>{{fmt(range[1])}}</span></div>
       <div class="controls">
        <button :aria-pressed="showMesh" @click="showMesh=!showMesh">メッシュ</button>
        <button v-if="frame.values.ux" :aria-pressed="deform" @click="deform=!deform">変形図 <span v-if="factor">×{{fmt(factor)}}</span></button>
        <button v-if="last" :aria-pressed="lock" @click="lock=!lock">色範囲を固定</button>
       </div>
       <div class="controls" v-if="last">
        <button @click="play">{{playing?'一時停止':'再生'}}</button>
        <input type="range" min="0" :max="last" v-model.number="pos" @input="pause" aria-label="表示ステップ">
        <span>{{pos}} / {{last}}</span>
       </div>
       <div class="metrics">
        <div v-for="(v,k) in frame.metrics" :key="k"><span>{{labels[k]}}</span><strong>{{fmt(v)}}</strong></div>
       </div>
       <p v-if="p.mode==='crack'&&frame.metrics.release===null" class="problem">き裂が計算範囲の上限に達しました。右端の1区間を残して進展を停止しています。</p>
       <p class="hint">図をタップすると要素重心の値を表示します。座標は変形前の値です。</p>
       <p class="point">#{{selected}}　(x, y) = ({{fmt(coordinate(cell.x))}}, {{fmt(coordinate(cell.y))}}) {{unit}}<br>{{labels[field]}}　<strong>{{fmt(samples[selected])}}</strong></p>
      </template>
      <p v-else class="hint">分割数と形状を確認し、「計算開始」を押してください。</p>
     </template>
    </section>
   </div>
   <template v-if="frame">
    <ResultViews v-slot="{view}" :options="[['profile','断面プロファイル'],trace&&['history','履歴']]">
     <section v-show="view==='profile'" class="plot">
      <div class="bar"><h2>{{labels[field]}}</h2><button class="action" @click="vertical=!vertical">{{vertical?'縦断面 ↕':'横断面 ↔'}}</button></div>
      <p v-if="grid.irregular" class="hint">白線は断面と交わる要素の重心を結びます。グラフの横軸は各交差区間の中点です。穴の部分は空白です。</p>
      <p v-else class="hint">白線は選択した行または列の要素重心を結びます。横軸は各重心の座標です。</p>
      <Plot ref="profilePlot" precise segmented :points="displayProfile" :axis="axis" :reference="displayReference" :index="profile.findIndex(row=>row[2]===selected)" @pick="selected=profile[$event][2]"/>
      <div class="controls">
       <button @click="retained={field,vertical,points:profile}">この断面を比較用に保持</button>
       <button v-if="retained" @click="retained=null">比較を解除</button>
       <span v-if="reference">破線は保存した断面です。</span>
      </div>
     </section>
     <section v-if="trace" v-show="view==='history'" class="plot">
      <label>縦軸<select name="metric" v-model="metric"><option v-for="k in history.slice(1)" :key="k" :value="k">{{labels[k]}}</option></select></label>
      <Plot ref="historyPlot" precise :points="trace" :axis="labels[history[0]]" :index="pos" @pick="pause();pos=$event"/>
      <p class="hint">グラフをタップすると該当ステップの分布に切り替わります。</p>
     </section>
    </ResultViews>
    <details class="tool-fold"><summary>結果を保存<small>分布・断面・計算条件</small></summary>
     <p>節点と要素は表示ステップの値です。要素 CSV の節点番号は節点 CSV に対応します。</p>
     <p>CSV と条件 JSON の座標・寸法は mm に統一しています。</p>
     <SimulationFiles :name="'fem-'+p.kind+(report.method==='fem'?'':'-surrogate')" :items="files"/>
    </details>
   </template>
   <details class="tool-fold notes" @toggle="notesOpen=$event.target.open"><summary>計算原理・適用範囲</summary>
    <div class="vp-doc"><slot :mode="p.mode" :kind="p.kind" :shape="p.shape"/></div>
    <ModelComparison v-if="notesOpen&&tensile" :mode="p.mode" :shape="p.shape"
     :comparison="comparison" :busy="busy" :issue="issue" :progress="progress"
     :available="!!grid&&(local||supportsFit(p))" @compare="compareHere"/>
   </details>
   <ToolFooter/>
  </main>
 </div>
</template>

<style scoped src="../tools.css"></style>
<style scoped>
.modes,.parameters,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.modes{grid-template-columns:repeat(4,minmax(0,1fr));margin:16px 0;gap:7px}
.modes button,.controls button{padding:9px 12px;border-radius:9px;font-size:14px;font-weight:600;background:var(--vp-c-brand-soft);color:var(--accent)}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1)}
.modes button[aria-pressed=true],.controls button[aria-pressed=true],.run{background:var(--vp-c-brand-3);color:white}
.workbench{margin-bottom:18px}
.method{display:block;margin-top:16px}
.dimensions{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:10px;margin-top:10px}
.dimensions select,select[name=material]{margin-top:4px}
.surrogate-note{display:block;margin-top:10px;font-size:14px;color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.shapes{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:7px;margin:12px 0 20px}
.shapes button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:var(--vp-c-bg-soft);border:1px solid var(--line);border-radius:10px;color:var(--vp-c-text-1);font-size:13px;font-weight:600;line-height:1.35;padding:10px 2px}
.shapes svg{width:68px;max-width:92%;color:var(--accent)}
.shapes button:hover,.shapes button[aria-pressed=true]{border-color:var(--vp-c-brand-1)}
.shapes button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
.shapes button[aria-pressed=true] svg{color:inherit}
.shapes [data-shape=plain]{order:-3}.shapes [data-shape=dumbbell]{order:-2}.shapes [data-shape=neck]{order:-1}.shapes [data-shape=custom]{order:1}
@media(max-width:960px){.shapes{grid-template-columns:repeat(3,minmax(0,1fr))}.shapes button{padding:7px 2px}.shapes svg{width:54px}}
.editor textarea{display:block;margin:6px 0;width:100%;resize:vertical;box-sizing:border-box;padding:8px 10px;background:var(--vp-c-bg);border:1px solid var(--vp-c-divider);border-radius:8px;font:13px/1.6 monospace;color:inherit}
.report{margin:12px 0;padding:12px 14px;background:var(--vp-c-brand-soft);border-radius:9px;font-size:14px;line-height:1.7}
.report p{margin:8px 0 4px;font-weight:600}
.report div{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap}
.report small{display:block;margin-top:4px;color:var(--muted)}
.hint{margin:10px 0 16px}
.parameters label{display:flex;flex-direction:column;justify-content:end;font-size:13px;overflow-wrap:anywhere}
.parameters input,.parameters select{margin-top:4px}
canvas{cursor:crosshair;width:100%;display:block;border-radius:8px}
.scale,.controls{display:flex;align-items:center;gap:10px;margin:12px 0;flex-wrap:wrap}
.controls input,.scale div{flex:1;min-width:80px;padding:0}
.scale div{height:9px;border-radius:6px;background:linear-gradient(90deg,#0d173a,#1c529e,#0fafc6,#efd560,#f34e38)}
.scale,.controls,.bar span,.point,.metrics span{font-size:13px;line-height:1.7}
.bar select{flex:1 1 220px;max-width:100%}
.metrics div{padding:6px 0;border-top:1px solid var(--line)}
.metrics span{display:block;color:var(--muted)}.metrics strong{color:var(--accent);font-size:19px}
.plot{border:1px solid var(--line);border-radius:14px;padding:18px}
.plot svg{max-width:750px;margin:auto}.plot select{max-width:380px}
.notes{width:100%;max-width:none}.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .workbench{grid-template-columns:1fr}.modes{grid-template-columns:repeat(2,minmax(0,1fr))}
 .editor,.answers,.plot{padding:16px 12px}.modes button{padding:10px 4px;font-size:13px}
 .metrics strong{font-size:16px}
}
</style>
