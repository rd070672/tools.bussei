<script setup>
import {computed,ref,shallowRef,watch,onMounted,onBeforeUnmount,nextTick} from 'vue'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import Trajectory from '../Trajectory.vue'
import Atoms from './Atoms.vue'
import Plot from './Plot.vue'
import {modes,materials,potentials,defaults,choices,ensembles,limits,options,controls,cycle,isBulk} from './presets.mjs'
import {simulation} from './engine.mjs'
import {name,potentialCurve,radial,speedDistribution} from './observables.mjs'
import {download,inspection,xyz,dump,canExportInput,lammps} from './outputs.mjs'
import {csv} from '../analysis.mjs'

const p=ref(defaults()),keys=Object.keys(modes),active=ref('motion'),expanded=ref(false)
const analysis=computed(()=>active.value==='analysis'),bulk=computed(()=>isBulk(p.value.mode))
const fields=computed(()=>controls(p.value)),mat=computed(()=>materials[p.value.material])
const targetNames={NVE:'NVE',NVT:'NVT · Langevin',NPT:'NPT · Langevin + MC',baths:'高温浴・低温浴'}
const hints={
 motion:'目標温度を変え、速さの分布と結晶の振動を比べます。',
 melt:'初期温度から保持温度まで加熱し、保持後に目標温度まで冷却します。',
 diffusion:'原子を選び、軌跡と平均二乗変位を調べます。空孔数を変えて比較できます。',
 glass:'高温で混合してから冷却します。冷却時間と組成が最終構造に及ぼす影響を比べます。',
 strain:'左端を固定し、右端に変位を与えます。ひずみと端部の反力から公称応力を調べます。',
 defect:'格子点から指定数の原子を取り除き、空孔周辺の変位とエネルギーを観察します。',
 boundary:'二つの結晶を逆方向に回転させて接合します。方位差による粒界構造の変化を観察します。',
 separation:'異種原子間の引力を変え、同種近接対の割合が増える条件を探します。',
 nano:'自由表面を持つ粒子を加熱します。2粒子の接触部がどのようにつながるか観察します。',
 film:'基板に向けて原子を一度に入射させ、付着と跳ね返りを比較します。',
 heat:'目標温度を両端の平均とし、左右の温度差を設定します。中央部は熱浴につなぎません。',
 friction:'下端を固定して上端を横に動かします。接触部のすべりと駆動力を観察します。'
}
const frames=shallowRef([]),meta=shallowRef(null),pos=ref(0),busy=ref(false),playing=ref(false),error=ref('')
const metric=ref('temperature'),which=ref(0),scene=ref(),viewer=ref(),reference=shallowRef()
const frame=computed(()=>frames.value[pos.value])
const metrics=computed(()=>Object.keys(frame.value?.stats||{}))
const main=computed(()=>['temperature',bulk.value?'pressure':'potential','msd',metric.value].filter((s,i,a)=>a.indexOf(s)===i))
const data=computed(()=>frames.value.map(row=>[row.time,row.stats[metric.value]]))
const compare=computed(()=>reference.value?.dim===p.value.dim&&reference.value.rows[0].stats[metric.value]!=null?reference.value.rows.map(row=>[row.time,row.stats[metric.value]]):null)
const overlay=computed(()=>compare.value||(metric.value==='temperature'&&frame.value.stats.target!=null?frames.value.map(row=>[row.time,row.stats.target]):null))
const rdf=computed(()=>radial(frame.value,meta.value,p.value))
const speeds=computed(()=>speedDistribution(frame.value,p.value,meta.value))
const curve=computed(()=>potentialCurve(p.value,which.value))
const fmt=v=>Number(v.toPrecision(5))
const pressureLabel=computed(()=>p.value.dim===2?'目標圧力 (N/m)':limits.pressure[0])
const dynamic=computed(()=>cycle(p.value.mode)&&p.value.ensemble!=='NVE')
const averages=computed(()=>{
 const last=frames.value.slice(Math.ceil(frames.value.length/2))
 const mean=k=>fmt(last.reduce((sum,f)=>sum+f.stats[k],0)/last.length)
 return last.length?{T:mean('temperature'),P:bulk.value?mean('pressure'):null}:null
})
function lattice(){
 const a=p.value
 if(a.dim===2&&a.structure==='bcc')a.structure='close'
 if(a.dim===3&&a.structure==='simple')a.size=Math.max(a.size,6)
 if(a.dim===3&&a.structure==='bcc')a.size=Math.max(a.size,5)
}
const urlMode=()=>new URL(location.href).searchParams.get('mode')
let worker,timer
function stop(){
 clearInterval(timer);playing.value=false
 worker?.terminate();worker=null;busy.value=false
}
function preview(){
 stop();error.value='';pos.value=0;which.value=0
 try{
  const model=simulation({...p.value})
  meta.value=model.meta
  frames.value=[model.frame()]
  metric.value=({melt:'potential',diffusion:'msd',glass:'potential',strain:'stress',defect:'potential',boundary:'potential',separation:'like',nano:'potential',film:'potential',heat:'left',friction:'force'})[p.value.mode]||'temperature'
 }catch(e){frames.value=[];meta.value=null;error.value=e.message}
}
watch(p,preview,{deep:true,immediate:true})
function change(key){
 if(key===active.value)return
 stop();active.value=key
 if(key!=='analysis'&&p.value.mode!==key){p.value=defaults(key);reference.value=null}
 if(keys.indexOf(key)>=5)expanded.value=true
 if(typeof window!=='undefined'&&urlMode()!==key){
  const url=new URL(location.href)
  url.searchParams.set('mode',key)
  url.hash=''
  window.history.replaceState(window.history.state,'',url)
 }
}
onMounted(()=>{
 const key=urlMode()
 if(key==='analysis'||Object.hasOwn(modes,key))change(key)
})
onBeforeUnmount(stop)
function reset(){
 if(analysis.value)viewer.value?.reset()
 else {p.value=defaults(active.value);reference.value=null}
}
function run(){
 preview()
 if(!frame.value)return
 const w=new Worker(new URL('./md.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(worker!==w)return
  if(data.error){error.value=data.error;stop();return}
  frames.value=[...frames.value,data];pos.value=frames.value.length-1
  if(data.step===p.value.steps)stop()
 }
 w.onerror=()=>{if(worker===w){error.value='計算できません。ページを再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
}
function replay(){
 if(playing.value)return stop()
 if(pos.value===frames.value.length-1)pos.value=0
 playing.value=true
 timer=setInterval(()=>{if(++pos.value>=frames.value.length-1)stop()},90)
}
function retain(){
 reference.value={dim:p.value.dim,label:p.value.material+' / '+p.value.potential+' / '+p.value.ensemble+' / '+(p.value.ensemble==='NVE'?p.value.initial:p.value.target)+' K',
  rows:frames.value.map(({time,stats})=>({time,stats}))}
}
async function inspect(){
 const content=inspection(p.value,meta.value,frames.value,pos.value)
 change('analysis');await nextTick();viewer.value?.inspect(content)
}
function exportStats(){
 const keys=metrics.value
 csv('md-'+p.value.mode,[['step','time_ps',...keys],...frames.value.map(f=>[f.step,f.time,...keys.map(k=>f.stats[k])])])
}
function save(kind){
 const par=p.value,m=meta.value,rows=frames.value
 if(kind==='xyz')download('trajectory.xyz',xyz(par,m,rows))
 else if(kind==='dump')download('trajectory.dump',dump(m,rows))
 else if(kind==='json')download('settings.json',JSON.stringify(par,null,2))
 else download(kind==='data'?'structure.data':'in.lammps',lammps(par,m,rows[0])[kind])
}
</script>
<template>
 <div class="physics-tool md">
  <header class="tool-hero"><div class="tool-wrap">
   <p class="tool-label">Tools</p>
   <h1>分子動力学（MD）シミュレーション</h1>
   <p class="tool-desc">原子間力から運動を計算し、構造・温度・圧力の変化を追います。計算とファイルの解析はブラウザ内で行います。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset" :hide-sources="!analysis"/>
   <div class="tabs">
    <button :aria-pressed="!analysis" @click="change(p.mode)">MDシミュレーション</button>
    <button :aria-pressed="analysis" @click="change('analysis')">軌跡ファイル解析</button>
   </div>
   <div data-conditions>
    <select class="hidden" tabindex="-1" aria-hidden="true" aria-label="現象" :value="active" @change="change($event.target.value)">
     <option v-for="(item,k) in modes" :value="k" :key="k">{{item[0]}}</option>
     <option value="analysis">軌跡ファイル解析</option>
    </select>
    <template v-if="!analysis">
     <div class="modes">
      <button v-for="k in keys.slice(0,5)" :key="k" :aria-pressed="active===k" @click="change(k)">{{modes[k][0]}}</button>
      <button class="more" :aria-expanded="expanded" aria-controls="more-md" @click="expanded=!expanded"><span>{{expanded?'閉じる':'さらに開く'}}</span> {{expanded?'−':'＋'}}</button>
     </div>
     <div id="more-md" v-show="expanded" class="modes">
      <button v-for="k in keys.slice(5)" :key="k" :aria-pressed="active===k" @click="change(k)">{{modes[k][0]}}</button>
     </div>
     <div class="workbench">
      <section class="editor">
       <div class="bar"><h2>{{modes[p.mode][0]}}</h2><button class="link" @click="reset">初期値に戻す</button></div>
       <p class="intro">{{hints[p.mode]}}</p>
       <div class="fields">
        <label class="wide">材料系
         <select name="material" :value="p.material" @change="p=defaults(p.mode,$event.target.value)">
          <option v-for="id in modes[p.mode][1]" :key="id" :value="id">{{materials[id].name}}</option>
         </select>
        </label>
        <label>原子間ポテンシャル<select name="potential" v-model="p.potential"><option v-for="k in choices(p.material)" :value="k" :key="k">{{potentials[k]}}</option></select></label>
        <label>アンサンブル・熱浴<select name="ensemble" v-model="p.ensemble"><option v-for="k in ensembles(p.mode)" :key="k" :value="k">{{!bulk&&k==='NVE'?'熱浴なし':!bulk&&k==='NVT'?'Langevin 熱浴':targetNames[k]}}</option></select></label>
       </div>
       <template v-for="(group,i) in [fields.slice(0,fields.indexOf('size')),fields.slice(fields.indexOf('size'))]" :key="i">
        <component :is="i?'details':'div'">
         <summary v-if="i">原子配置・ポテンシャルの詳細</summary>
         <div class="fields">
          <label v-for="k in group" :key="k">{{k==='pressure'?pressureLabel:limits[k][0]}}
           <select v-if="options[k]" :name="k" v-model="p[k]" @change="lattice">
            <option v-for="(s,v) in options[k]" :key="v" :value="k==='dim'?Number(v):v" :disabled="v==='bcc'&&p.dim===2">{{s}}</option>
           </select>
           <input v-else :name="k" type="number" :min="limits[k][1]" :max="limits[k][2]" :step="limits[k][3]" v-model.number="p[k]">
          </label>
         </div>
        </component>
       </template>
       <p class="hint" v-if="p.ensemble==='NVE'">{{bulk?'熱浴を使わず、初期速度を初期温度から設定します。':'熱浴なし。外部から仕事が加わる場合はエネルギーが変化します。'}}</p>
       <p class="hint" v-else-if="p.ensemble==='NPT'">10ステップごとにセルの等方的な伸縮を試みます。瞬間圧力は変動するため、平衡化後の時間平均で比較してください。</p>
       <p class="hint" v-if="dynamic">加熱・保持・冷却の順に温度を制御します。加熱には残りの時間を使います。</p>
       <p class="hint" v-if="p.potential==='morse'">結合距離と井戸の深さを調整した比較用モデルです。材料ごとの実測値へのフィットは行っていません。</p>
       <p class="hint" v-if="p.potential==='sc'">a = {{mat.a}} Å · ε = {{mat.e}} eV · n = 9 · m = 6</p>
       <p class="hint" v-if="meta">m<sub>A</sub> = {{mat.mass}} u · r<sub>cut,max</sub> = {{fmt(meta.cutoff)}} Å</p>
       <p class="hint">材料系を変えると推奨条件に戻ります。条件変更前に必要な結果を保存してください。</p>
      </section>
      <section class="answers" data-playback>
       <div class="bar">
        <h2>原子配置</h2>
        <button class="action" v-if="busy" @click="stop">停止</button>
        <button class="action" v-else :disabled="!frame" @click="run">計算開始</button>
       </div>
       <p v-if="error" role="alert" class="problem">{{error}}</p>
       <template v-if="frame">
        <div class="bar meta"><span>{{meta.types.length}} <span>原子</span> · <span>{{bulk?'周期境界':'自由表面'}}</span></span><span>{{frame.L.slice(0,p.dim).map(x=>x.toFixed(2)).join(' × ')}} Å</span></div>
        <Atoms ref="scene" :meta="meta" :p="p" :frame="frame" :history="frames"/>
        <div class="timing">
         <button :disabled="busy||frames.length<2" @click="replay">{{playing?'一時停止':'再生'}}</button>
         <input type="range" min="0" :max="frames.length-1" :disabled="busy||playing" aria-label="表示ステップ" v-model.number="pos">
         <span>{{frame.step}} / {{p.steps}} · {{fmt(frame.time)}} ps</span>
        </div>
        <div class="metrics">
         <div v-for="k in main" :key="k"><span>{{name(k,p.dim)}}</span><strong>{{fmt(frame.stats[k])}}</strong></div>
        </div>
        <p class="hint" v-if="averages&&bulk"><span>保存フレーム後半の平均</span>　{{averages.T}} K · {{averages.P}} {{p.dim===2?'N/m':'GPa'}}</p>
        <p class="hint">原子をタップして選択します。3D ではドラッグで回転できます。</p>
       </template>
      </section>
     </div>
    </template>
   </div>
   <template v-if="!analysis&&frame">
    <div class="graphs">
     <section>
      <label>時間変化<select v-model="metric" name="metric"><option v-for="k in metrics" :value="k" :key="k">{{name(k,p.dim)}}</option></select></label>
      <Plot :points="data" :reference="overlay" :index="pos" axis="t (ps)"/>
      <div class="bar">
       <button :disabled="busy||frames.length<2" @click="retain">比較用に時系列を保持</button>
       <button v-if="reference" @click="reference=null">比較を解除</button>
      </div>
      <small v-if="compare">破線は保存した条件 · {{reference.label}}</small>
      <small v-else-if="overlay">破線は目標温度です。</small>
     </section>
     <section v-if="p.mode==='strain'">
      <h3>{{name('stress',p.dim)}}</h3>
      <Plot :points="frames.map(f=>[f.stats.strain,f.stats.stress])" :index="pos" :axis="name('strain',p.dim)"/>
     </section>
     <section v-else>
      <h3>{{bulk?'動径分布関数 g(r)':'距離別の原子対数'}}</h3>
      <Plot :points="rdf" axis="r (Å)"/>
      <button @click="csv('md-radial',[['r_A',bulk?'g_r':'pairs'],...rdf])">距離分布をCSVで保存</button>
     </section>
     <section v-if="bulk">
      <h3>速さの分布 (%)</h3>
      <Plot :points="speeds.rows" :reference="speeds.theory" axis="v (m/s)"/>
      <small>破線は同じ温度の Maxwell–Boltzmann 分布です。</small>
     </section>
     <section v-if="p.potential!=='sc'">
      <div class="bar"><h3>原子対ポテンシャル (eV)</h3>
       <select aria-label="原子対" v-if="mat.frac" v-model="which"><option v-for="(ab,i) in ['AA','AB','BB']" :key="ab" :value="i">{{ab}}</option></select>
      </div>
      <Plot :points="curve" axis="r (Å)"/>
     </section>
    </div>
    <section class="save">
     <h2>計算結果を以下の形式で保存</h2>
     <p>PNG は表示中の配置、CSV は熱力学量と変位、XYZ は全保存時刻の連続座標、JSON は入力条件です。</p>
     <div class="buttons">
      <button @click="scene.save()">原子配置 PNG</button>
      <button @click="exportStats">時系列 CSV</button>
      <button @click="save('xyz')">軌跡 XYZ</button>
      <button @click="save('json')">条件 JSON</button>
      <button v-if="p.dim===3&&bulk" @click="save('dump')">LAMMPS dump</button>
      <template v-if="canExportInput(p,meta)">
       <button @click="save('input')">in.lammps</button><button @click="save('data')">structure.data</button>
      </template>
     </div>
     <p v-if="canExportInput(p,meta)" class="hint">LAMMPS では入力と初期構造の両方を保存し、EXTRA-PAIR を有効にしてください。熱浴の実装や乱数列は異なります。</p>
     <button v-if="p.dim===3" class="inspect" @click="inspect">{{p.ensemble==='NPT'?'表示中の1フレームを構造解析':'計算結果を軌跡解析へ'}} →</button>
     <p v-if="p.ensemble==='NPT'" class="hint">可変セルのため、軌跡解析には表示時刻の1フレームを渡します。</p>
    </section>
   </template>
   <Trajectory v-if="analysis" ref="viewer"/>
   <div class="notes vp-doc"><slot :mode="active" :p="p"/></div>
   <ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.hidden{display:none}
.tabs,.modes,.buttons,.timing{display:flex;align-items:stretch;flex-wrap:wrap;gap:7px;margin:10px 0}
.tabs{border-bottom:1px solid var(--line);margin-bottom:16px}
.tabs button{padding:10px 16px;border-bottom:3px solid transparent;font-weight:600;font-size:15px;color:var(--muted)}
.tabs [aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
.modes button,.graphs button,.save button,.timing button{padding:9px 11px;border-radius:8px;font-size:14px;font-weight:600;background:var(--vp-c-brand-soft);color:var(--accent)}
.modes button{background:var(--vp-c-bg-soft);color:var(--vp-c-text-1);flex:1;white-space:normal;line-height:1.45;min-width:104px}
.modes .more,.modes button:hover{color:var(--accent);background:var(--vp-c-brand-soft)}
.modes [aria-pressed=true],.save .inspect{color:white;background:var(--vp-c-brand-3)}
.workbench{margin:20px 0;grid-template-columns:1fr 1.15fr}
.link,summary{color:var(--accent);cursor:pointer;font-size:14px;font-weight:600}
summary{margin:12px 0}.intro,.save p,.meta,.timing{font-size:14px;line-height:1.7}.intro{margin-bottom:16px}
.fields,.graphs,.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px}
.fields{margin-bottom:6px}.wide{grid-column:1/-1}
label{display:flex;flex-direction:column;justify-content:flex-end;min-width:0;font-size:14px}
label select,label input{margin-top:4px}.bar{margin-bottom:12px}.timing{align-items:center}
.timing input{min-width:85px;flex:1;padding:0;accent-color:var(--accent)}.metrics>div{padding:8px 0;border-top:1px solid var(--line)}
.metrics span,.graphs small{display:block;font-size:13px;color:var(--muted)}
.metrics strong{font-size:21px;color:var(--accent);font-variant-numeric:tabular-nums}
.graphs{gap:16px;margin:24px 0}
.graphs section,.save{border:1px solid var(--line);border-radius:12px;padding:20px;min-width:0}
.save h2,.graphs h3{font-size:16px;font-weight:650;margin-bottom:8px}
.save .inspect{margin-top:10px}
.graphs .bar select{width:auto}.notes{max-width:820px;margin-inline:auto}
.notes :deep(mjx-container[display=true]>svg){height:auto;max-width:100%}
@media(max-width:767px){
 .tabs button{padding:9px 3px;flex:1;font-size:14px}
 .modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .modes button{padding:10px 4px;font-size:13px;overflow-wrap:anywhere}
 .workbench,.graphs{grid-template-columns:1fr}.graphs section,.save,.editor,.answers{padding:15px 12px}
 .fields{gap:6px 8px}.fields label,.meta,.timing{font-size:13px}.fields select{font-size:14px}
}
</style>
