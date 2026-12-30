<script setup>
import {runMeter,measure} from '../measure.mjs'
const meter=runMeter()
import {openStructure} from './structure-transfer.mjs'
import {poscar} from './sqs.mjs'
const feffError=ref('')
function sendFeff(){
 try{openStructure('feff',poscar(g.value,atoms.value),'sqs')}
 catch{feffError.value='構造とポップアップの許可を確認してください。'}
}
import {axisViews,axisVector,angles} from './axis-views.mjs'
function setAxis(indices){
 const [a,e]=angles(axisVector(indices,g.value.cell),true)
 az.value=a;el.value=e
}
import {lookup} from './element-input.mjs'
import ElementField from './ElementField.vue'
import {computed,ref,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import SqsExport from './SqsExport.vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import {lattices,nextSeed} from './sqs.mjs'
import {binaryPresets,example,binaryModel,sampleFive} from './binary-sqs.mjs'
import {heuslerModel,heuslerOrder} from './heusler.mjs'
import {cart,rotate,norm} from './polytope.mjs'
const p=ref(example()),mode=ref('random'),target=ref(0)
const heusler=computed(()=>p.value.kind==='heusler')
const orders={L21:'L2₁（規則配置）',B2:'B2（Mn・Al を混合）',A2:'A2（全元素を混合）'}
const order=ref('L21')
const index=ref(0),result=shallowRef(null),busy=ref(false),error=ref('')
const az=ref(28),el=ref(23),colors=['#8290a2','#e34a36','#16a68a']
const model=computed(()=>{try{return heusler.value?heuslerModel(p.value):binaryModel(p.value)}catch(e){return {failure:e.message}}})
const g=computed(()=>model.value.g)
const samples=computed(()=>g.value?sampleFive(model.value,p.value.seed):[])
const selected=computed(()=>heusler.value
 ? g.value && heuslerOrder(model.value,order.value,p.value.seed)
 : mode.value==='random'?samples.value[index.value]:result.value)
const atoms=computed(()=>selected.value?.atoms)
const alpha=v=>Math.abs(v)<.00005?'0.0000':(v>0?'+':'')+v.toFixed(4)
const pct=n=>Number((100*n).toFixed(3))
const meaning=v=>Math.abs(v)<.01?'ランダム合金のペア頻度に近い':v<0?'異種原子が隣り合いやすい（規則化傾向）':'同種原子が隣り合いやすい（集合傾向）'
let worker,drag
function endDrag(){drag=null}
function stop(){meter.end();worker?.terminate();worker=null;busy.value=false}
function clear(){stop();result.value=null;error.value='';index.value=0}
watch([p,mode,target],clear,{deep:true,flush:'sync'})
onBeforeUnmount(stop)
onMounted(()=>{p.value.seed=1+Math.floor(Math.random()*100)})
function reset(i=0){
 p.value=example(i,nextSeed(p.value.seed||42));mode.value='random';target.value=0;az.value=28;el.value=23
}
// The alloy for shared links
const alloy=computed({get:()=>heusler.value?'Co Mn Al':p.value.A+' '+p.value.B,set:s=>{
 const pair=s.split(' ')
 if(s==='Co Mn Al'){if(!heusler.value)selectHeusler();return}
 if(pair.length!==2||pair[0]===pair[1]||pair.some(x=>lookup(x)?.symbol!==x))return
 if(heusler.value)reset()
 p.value.A=pair[0];p.value.B=pair[1]
}})
function selectHeusler(){
 p.value={kind:'heusler',a:5.76,nx:2,ny:2,nz:2,seed:nextSeed(p.value.seed||42)}
 mode.value='random';order.value='L21';az.value=28;el.value=23
}
function run(){
 clear()
 if(!g.value)return
 if(!Number.isFinite(target.value)||Math.abs(target.value)>1){error.value='目標 α は −1 ～ 1 の数値で指定してください。';return}
 try{
  const w=new Worker(new URL('./sqs.worker.mjs',import.meta.url),{type:'module'})
  worker=w;busy.value=true
  w.onmessage=({data})=>{
   if(w!==worker)return
   meter.end(data.failure?'error':'complete');if(data.failure)error.value=data.failure
   else result.value=data
   stop()
  }
  w.onerror=()=>{if(w===worker){meter.end('error');error.value='探索処理を読み込めません。ページを再読み込みしてください。';stop()}}
  meter.start();w.postMessage({input:{...p.value},target:target.value})
 }catch(e){meter.end('error');stop();error.value=e.message}
}
function start(e){
 e.currentTarget.setPointerCapture(e.pointerId)
 drag=[e.clientX,e.clientY,az.value,el.value]
}
function move(e){
 if(!drag)return
 az.value=drag[2]+(e.clientX-drag[0])*.65
 el.value=drag[3]+(e.clientY-drag[1])*.65
}
const scene=computed(()=>{
 const {cell,pos}=g.value
 const project=v=>rotate(cart(cell,v.map(x=>x-.5)),az.value,el.value)
 const corners=Array.from({length:8},(_,i)=>project([i&1,(i>>1)&1,i>>2]))
 const scale=136/Math.max(...corners.map(norm))
 const xy=([x,y,z])=>[200+x*scale,160+y*scale,z]
 const edges=[]
 corners.forEach((a,i)=>{for(const k of [1,2,4])if(!(i&k))edges.push([...xy(a).slice(0,2),...xy(corners[i+k]).slice(0,2)])})
 const points=pos.map((v,i)=>[...xy(project(v)),i]).sort((a,b)=>a[2]-b[2])
 return {edges,points,r:Math.max(2,Math.min(14,model.value.links[0].d*scale*.31))}
})

</script>
<template>
 <div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap"><p class="tool-label">Tools</p><h1>合金の原子配列と短距離秩序</h1>
   <p class="tool-desc">二元合金の原子配置を生成し、短範囲規則度 α を調べます。ホイスラー合金 Co₂MnAl では、3種類の配置をペア別に比較できます。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset()"/>
   <div class="workbench">
    <section class="editor">
     <div class="bar"><h2>組成と結晶構造</h2></div>
     <div class="chips">
      <button class="action" v-for="([a,b],i) in binaryPresets" :key="a+b" @click="reset(i)">{{a}}–{{b}}</button>
      <button class="action" :aria-pressed="heusler" @click="selectHeusler">Co–Mn–Al（Co₂MnAl）</button>
     </div>
     <input type="hidden" data-share-text aria-label="元素" v-model="alloy">
     <div v-if="!heusler" class="fields triple">
      <div>元素 A<ElementField label="元素 A" v-model="p.A" :exclude="[p.B]"/></div>
      <div>元素 B<ElementField label="元素 B" v-model="p.B" :exclude="[p.A]"/></div>
      <label>B (at.%)<input v-model.number="p.percent" type="number" min="0" max="100" step="any"></label>
     </div>
     <div class="fields">
      <label v-if="heusler">結晶構造<input readonly value="フルホイスラー型"></label>
      <label v-else>結晶構造<select v-model="p.kind"><option v-for="([name],id) in lattices" :key="id" :value="id">{{name}}</option></select></label>
      <label>格子定数 a (Å)<input type="number" v-model.number="p.a" step=".01"></label>
      <label v-if="p.kind==='hcp'">軸比 c/a<input type="number" v-model.number="p.ratio" step="any"></label>
     </div>
<details class="tool-fold settings" data-fold-settings><summary>スーパーセルの繰り返し<small>{{p.nx}} × {{p.ny}} × {{p.nz}}</small></summary>
     <div class="fields triple">
      <label v-for="(k,i) in ['nx','ny','nz']" :key="k">{{'abc'[i]}} 軸の反復数<input type="number" v-model.number="p[k]" min="1" :max="heusler?8:16"></label>
     </div>
</details>


     <p v-if="!g" class="problem" role="alert">{{model.failure}}</p>
     <p v-else-if="heusler" class="actual">{{g.n}} 原子　Co {{g.counts[0]}} 個 ＋ Mn {{g.counts[1]}} 個 ＋ Al {{g.counts[2]}} 個<br>組成比 2 : 1 : 1　慣用単位胞あたり16原子</p>
     <p v-else class="actual">{{g.n}} 原子　{{p.A}} {{g.counts[0]}} 個 ＋ {{p.B}} {{g.counts[1]}} 個<br>
      {{p.B}} 指定 {{p.percent}} → 実際 {{pct(g.fractions[1])}} at.%</p>
     <template v-if="heusler">
      <label>原子配置<select v-model="order">
       <option v-for="(name,id) in orders" :key="id" :value="id">{{name}}</option>
      </select></label>
      <p class="hint">L2₁ では Co・Mn・Al をそれぞれ 8c・4a・4b に置きます。B2 では Co を固定し、A2 では全サイトを対象に、原子数を保ってシャッフルします。</p>
      <button v-if="order!=='L21'" class="action" @click="p.seed=nextSeed(p.seed)">別の配置を生成</button>
     </template>
     <template v-else>
      <div class="switch" role="group" aria-label="生成方法" data-share-switch>
       <button :aria-pressed="mode==='random'" @click="mode='random'">ランダムに5配置</button>
       <button :aria-pressed="mode==='target'" @click="mode='target'">α を指定して生成</button>
      </div>
      <template v-if="mode==='random'">
       <div class="bar"><h3>第1近接の α</h3><button class="action" :disabled="!g" @click="p.seed=nextSeed(p.seed)">別の5配置を生成</button></div>
       <div class="samples" role="group" aria-label="配置" data-share-switch>
        <button v-for="(s,i) in samples" :key="s.seed" :aria-pressed="index===i" @click="index=i">
         <span>配置 {{i+1}}</span><strong>{{alpha(s.alpha)}}</strong>
        </button>
       </div>
       <p class="hint">配置を選ぶと原子の並びが変わります。異なる配置でも α が同じになることがあります。</p>
      </template>
      <template v-else>
       <label>目標 α（第1近接）<input type="number" v-model.number="target" min="-1" max="1" step="any"></label>
       <div class="chips"><button class="action" v-for="[v,name] of [[-.1131,'規則化'],[0,'ランダム'],[.1152,'集合']]" :key="v" @click="target=v">{{name}} {{v}}</button></div>
       <p class="hint" v-if="g">この組成と結晶構造での下限は {{alpha(model.lower)}} です。セルの大きさや格子によって指定値に届かない場合があります。</p>
       <button data-bs-run class="run" :disabled="!g||busy" @click="run">{{busy?'探索中…':'目標に近い構造を1つ生成'}}</button>
      </template>
     </template>
     <p v-if="error" role="alert" class="problem">{{error}}</p>
     <details v-if="!heusler || order!=='L21'"><summary>シード値を指定（現在 {{p.seed}}）</summary>
      <label>最初のシード値（1〜100）<input type="number" v-model.number="p.seed" min="1" max="100"></label>
      <p class="hint">同じ条件とシード値で再現できます。 <span v-if="!heusler">ランダム生成では連続する5つのシード値を使い、100の次は1に戻ります。</span></p>
     </details>
    </section>
    <section class="answers">
     <template v-if="g && selected">
      <div class="bar"><h2 v-if="heusler">Co₂MnAl · {{orders[order]}}</h2><h2 v-else>{{mode==='random'?'配置 '+(index+1):'探索結果'}} · {{p.kind.toUpperCase()}}</h2><div class="buttons"><button class="action" @click="az=28;el=23">視点を戻す</button><button v-for="{indices,label} in axisViews" :key="label" type="button" class="action" @click="setAxis(indices)">{{label}}</button></div></div>
      <table v-if="heusler" class="pairs">
       <caption>Warren–Cowley の短範囲規則度 α</caption>
       <thead><tr><th>ペア</th><th>第1近接</th><th>第2近接</th></tr></thead>
       <tbody><tr v-for="pair in selected.pairs" :key="pair.name">
        <th scope="row">{{pair.name}}</th><td v-for="(v,i) in pair.values" :key="i">{{alpha(v)}}</td>
       </tr></tbody>
      </table>
      <div v-else role="status" class="value">
       <strong>α = {{alpha(selected.alpha)}}</strong>
       <p v-if="mode==='target'">目標 {{alpha(target)}}　絶対誤差 {{Math.abs(selected.alpha-target).toFixed(5)}}</p>
       <p>{{meaning(selected.alpha)}}</p>
      </div>
      <div class="legend"><span v-for="(name,i) in g.names" :key="name"><i :style="{background:colors[i]}"/>{{name}} {{g.counts[i]}} 個</span><span v-if="!heusler || order!=='L21'">シード値 {{selected.seed}}</span></div>
     <svg class="cell" viewBox="0 0 400 320" role="img" aria-label="周期セルと原子配置" @pointerdown="start" @pointermove="move" @lostpointercapture="endDrag">
      <line v-for="([x,y,u,v],i) in scene.edges" :key="i" :x1="x" :x2="u" :y1="y" :y2="v" stroke="currentColor" opacity=".4"/>
      <circle v-for="[x,y,z,i] in scene.points" :key="'a'+i" :cx="x" :cy="y" :r="scene.r" :fill="colors[atoms[i]]" stroke="var(--vp-c-bg)" stroke-width=".85"><title>{{i+1}} · {{g.names[atoms[i]]}}</title></circle>
     </svg>

      <p class="hint center">ドラッグで回転</p>
      <p v-if="heusler" class="readout">L2₁ と B2 では Co の第1近接は Mn と Al だけです。第2近接の Mn–Al ペアに注目してください。完全規則配置では α = −3 です。</p>
      <p v-else class="readout">{{p.A}}–{{p.B}} ペア {{selected.ab}} 本（理想ランダム {{+model.ideal.toFixed(3)}} 本）<br>
       {{p.A}} の第1近接に {{p.B}} がある確率 {{pct(selected.ab/(model.links[0].zc*g.counts[0]))}}%</p>
      <p v-if="mode==='target'" class="hint">{{selected.nearest?'この組成・配位数で取り得るペア数のうち、目標に最も近い値です。':'探索中に見つかった最も近い配置です。シード値を変えると改善する場合があります。'}}</p>
      <p class="hint" v-if="model.links.some(link=>link.repeated)">小さなセルでは同じ隣接原子の周期像を別の結合として数えます。</p>
      <button class="action" @click="sendFeff">表示中の構造を XAFS へ ↗</button><p v-if="feffError">{{feffError}}</p>
      <details><summary>表示中の構造を保存（CIF・POSCAR）</summary>
       <SqsExport :g="g" :atoms="atoms" :label="heusler?orders[order]:mode==='target'?'探索結果':'ランダム配置'"/>
      </details>
     </template>
     <p v-else role="status" class="wait">{{!g?'組成と結晶構造を確認してください。':busy?'原子の配置を探索しています…':'目標 α を入力し、生成ボタンを押してください。α = 0 を指定すると、第1近接のペア頻度が理想ランダム合金に近い SQS 候補を探します。'}}</p>
    </section>
   </div>
   <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details><ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.pairs{width:100%;font-size:14px;text-align:center;font-variant-numeric:tabular-nums}
.pairs caption{font-weight:600;margin-bottom:8px}
.pairs th,.pairs td{padding:6px 2px;border-bottom:1px solid var(--line)}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:8px 0}
.triple{grid-template-columns:repeat(3,minmax(0,1fr))}
.chips,.legend{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.legend{justify-content:center;gap:18px;font-size:14px}
i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:5px}
.cell{display:block;width:100%;max-height:440px;cursor:grab;touch-action:none}
.cell:active{cursor:grabbing}
.value,.center{text-align:center}
.value strong{color:var(--accent);font-size:30px;font-variant-numeric:tabular-nums}
.value p,.actual,.readout,.wait{font-size:15px;line-height:1.8}
.actual,.readout{padding:10px 14px;background:var(--vp-c-bg-soft);border-radius:8px;margin-bottom:18px}
.readout{background:var(--vp-c-bg)}
.hint{margin:6px 0 12px}
details{margin:14px 0}
summary{cursor:pointer;color:var(--accent);font-size:14px;font-weight:600}
.samples{display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:5px}
.samples button{padding:7px 0;font-size:13px;display:grid;border:1px solid var(--line);border-radius:8px;font-variant-numeric:tabular-nums}
.samples [aria-pressed=true],.samples button:hover{border-color:var(--accent);background:var(--vp-c-brand-soft);color:var(--accent)}
.run{background:var(--accent);color:var(--vp-c-bg);width:100%;font-weight:bold;padding:12px;border-radius:9px}
@media(max-width:540px){.fields{gap:6px}.fields label{font-size:12px}input,select{padding-inline:6px;font-size:14px}.samples{grid-template-columns:repeat(3,1fr)}}
</style>
