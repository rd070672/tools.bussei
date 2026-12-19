<script setup>
import {computed,ref,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import SqsExport from './SqsExport.vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import {lattices,init,presets,prepare,evaluate,countsByShell,pairMeaning,nextSeed,rndstr} from './sqs.mjs'
import {cart,rotate,norm} from './polytope.mjs'
import {csv} from './analysis.mjs'
const p=ref(init()),text=ref(''),error=ref(''),busy=ref(false),optimized=ref(false),result=shallowRef(null),history=ref([])
const az=ref(28),el=ref(23),shell=ref(0)
const colors=['#cc7545','#3584c8','#25a987','#af6bcc','#deb538','#e45e83','#91ae44','#738297']
const model=computed(()=>{
 try{return prepare(p.value,text.value)}catch(e){return {failure:e.message}}
})
const g=computed(()=>model.value.g)
const atoms=computed(()=>optimized.value&&result.value?result.value.best:model.value.atoms)
const best=computed(()=>result.value&&evaluate(g.value,model.value.links,countsByShell(g.value,model.value.links,result.value.best)))
const bestShell=computed(()=>best.value?.shells[shell.value])
const chosen=computed(()=>optimized.value&&result.value?best.value:model.value.initial)
const current=computed(()=>chosen.value?.shells[shell.value])
const fmt=n=>Math.abs(n)<.000005?'0.00000':n.toFixed(5)
const pairIndex=ref(1),exportId=ref(0)
const pair=computed(()=>current.value?.pairs[pairIndex.value])
const cellCount=computed(()=>lattices[p.value.kind][1].length*p.value.nx*p.value.ny*p.value.nz)
onMounted(()=>{p.value.seed=1+Math.floor(Math.random()*100)})
const pct=n=>Number((100*n).toFixed(3))+'%'
let worker,drag
function endDrag(){drag=null}
function stop(){worker?.terminate();worker=null;busy.value=false}
function clear(){
 stop();result.value=null;history.value=[];optimized.value=false;error.value='';shell.value=0;pairIndex.value=1
}
watch([p,text],clear,{deep:true,flush:'sync'})
onBeforeUnmount(stop)
function reset(i=0){exportId.value++;p.value=init(i);text.value='';az.value=28;el.value=23}
function generate(){
 text.value='';p.value.seed=nextSeed(p.value.seed||42)
}
function run(){
 clear()
 if(!g.value)return
 try{
  const w=new Worker(new URL('./sqs.worker.mjs',import.meta.url),{type:'module'})
  worker=w;busy.value=true
  w.onmessage=({data})=>{
   if(w!==worker)return
   if(data.failure){error.value=data.failure;stop();return}
   result.value=data;optimized.value=true
   history.value.push({step:data.step,error:data.error,current:data.current})
   if(data.done)stop()
  }
  w.onerror=()=>{if(w===worker){error.value='探索処理を読み込めません。ページを再読み込みしてください。';stop()}}
  w.postMessage({p:{...p.value},text:text.value})
 }catch(e){stop();error.value=e.message}
}
const graph=computed(()=>{
 const h=history.value,max=Math.max(1e-12,...h.map(x=>x.current)),end=h.at(-1)?.step||1
 const line=key=>h.map(t=>[10+380*t.step/end,99-92*t[key]/max].join(',')).join(' ')
 return {max,current:line('current'),best:line('error')}
})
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
function save(name,content){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([content],{type:'text/plain'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function coords(){
 const {names,pos,cell}=g.value
 csv('sqs-atoms',[['site','element','fa','fb','fc','x_A','y_A','z_A'],...pos.map((v,i)=>[i+1,names[atoms.value[i]],...v,...cart(cell,v)])])
}
function pairs(){
 const {names}=g.value
 csv('sqs-pairs',[['shell','distance_A','coordination','weight','element1','element2','target','observed','alpha','V'],...chosen.value.shells.flatMap(t=>t.pairs.map(r=>[t.s+1,t.d,t.zc,t.w,names[r.i],names[r.j],r.target,r.observed,r.alpha,t.rms]))])
}
</script>
<template>
 <div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap"><p class="tool-label">Tools</p><h1>不規則合金の原子配置とSQS探索</h1>
   <p class="tool-desc">組成を保ちながら原子を入れ替え、理想的なランダム合金に近いペア分布を持つ周期構造を探します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="reset()"/>
   <div class="workbench">
    <section class="editor">
     <div class="bar"><h2>結晶構造と組成</h2></div>
     <div class="chips"><button class="action" v-for="([name],i) in presets" :key="name" @click="reset(i)">{{name}}</button></div>
     <div class="fields">
      <label>結晶構造<select v-model="p.kind"><option v-for="([name],id) in lattices" :key="id" :value="id">{{name}}</option></select></label>
      <label>格子定数 a (Å)<input type="number" v-model.number="p.a" step=".01"></label>
      <label v-if="p.kind==='hcp'">軸比 c/a<input type="number" v-model.number="p.ratio" step=".001"></label>
     </div>
     <h3>単位胞から探索用スーパーセルを作る</h3>
     <p class="hint">単位胞 {{lattices[p.kind][1].length}} 原子 × {{p.nx}} × {{p.ny}} × {{p.nz}} ＝ {{cellCount}} 原子</p>
     <div class="fields triple">
      <label v-for="(k,i) in ['nx','ny','nz']" :key="k">{{'abc'[i]}} 軸の反復数<input type="number" v-model.number="p[k]" min="1" max="16"></label>
     </div>
     <div class="fields">
      <label>元素記号<input v-model="p.elements" placeholder="Cu Ni" maxlength="60"></label>
      <label>原子数比<input v-model="p.parts" placeholder="50 50" maxlength="120"></label>
     </div>
     <p class="hint">元素と比率を同じ順で、空白で区切ります。2～8元素、合計4～1,024原子。</p>
     <details>
      <summary>手元の POSCAR を評価する</summary>
      <p class="hint">上の条件を合わせてから、未緩和の Direct 座標を含むファイルの内容を貼り付けます。空欄にすると乱数生成に戻ります。</p>
      <textarea v-model="text" aria-label="POSCAR" maxlength="250000" rows="5" placeholder="POSCAR の内容"></textarea>
      <button v-if="text" class="action" @click="text=''">入力を消去</button>
     </details>
     <div class="bar"><h2>探索条件</h2></div>
     <div class="fields">
      <label>近接殻<select v-model="p.shells"><option v-for="n in 6" :key="n" :value="n">第{{n}}近接まで</option></select></label>
      <label>重み<select v-model="p.weight"><option value="near">近距離を優先 (1/s)</option><option value="equal">均等</option></select></label>
      <label>探索方法<select v-model="p.method" @change="p.steps=p.method==='sample'?Math.min(2000,p.steps):p.steps"><option value="anneal">焼きなまし法</option><option value="greedy">改善・同点のみ採用</option><option value="sample">ランダム多点探索</option></select></label>
      <label>最大試行数<input type="number" min="1" :max="p.method==='sample'?2000:50000" v-model.number="p.steps"></label>
     </div>
     <div class="fields end">
      <label>乱数種（1～100）<input type="number" min="1" max="100" v-model.number="p.seed"></label>
      <button class="action" @click="generate" :disabled="!!text.trim()">ランダム再生成</button>
     </div>
     <p v-if="error||model.failure" role="alert" class="problem">{{error||model.failure}}</p>
     <button v-if="busy" class="run" @click="stop">探索を停止</button>
     <button v-else class="run" :disabled="!g" @click="run">SQS候補を探索</button>
     <p class="hint">入力を変えると探索結果がリセットされます。計算は端末内で行います。</p>
    </section>
    <section class="answers" v-if="g">
     <div class="bar"><h2>{{p.kind.toUpperCase()}} · {{g.n}} 原子</h2><button class="action" @click="az=28;el=23">視点を戻す</button></div>
     <div class="switch"><button :aria-pressed="!optimized" @click="optimized=false">{{text.trim()?'入力配置':'ランダム配置'}}</button><button :aria-pressed="optimized" :disabled="!result" @click="optimized=true">最良配置</button></div>
     <div class="legend"><span v-for="(name,i) in g.names" :key="name"><i :style="{background:colors[i]}"></i>{{name}} {{g.counts[i]}} 個 ({{pct(g.fractions[i])}})</span></div>
     <p class="hint" v-if="g.counts.some((n,i)=>Math.abs(g.exact[i]-n)>1e-7)">指定比を整数個に丸めています。評価には表示中の組成を使用します。</p>
     <svg class="cell" viewBox="0 0 400 320" role="img" aria-label="周期セルと原子配置" @pointerdown="start" @pointermove="move" @lostpointercapture="endDrag">
      <line v-for="([x,y,u,v],i) in scene.edges" :key="i" :x1="x" :x2="u" :y1="y" :y2="v" stroke="currentColor" opacity=".4"/>
      <circle v-for="[x,y,z,i] in scene.points" :key="'a'+i" :cx="x" :cy="y" :r="scene.r" :fill="colors[atoms[i]]" stroke="var(--vp-c-bg)" stroke-width=".85"><title>{{i+1}} · {{g.names[atoms[i]]}}</title></circle>
     </svg>
     <p class="hint center">ドラッグで回転 · 球の大きさは模式的に表示</p>
     <dl>
      <div><dt>ペア分布の誤差 D</dt><dd class="accent">{{fmt(chosen.error)}}</dd></div>
      <template v-if="result">
       <div><dt>初期 → 最良</dt><dd>{{fmt(model.initial.error)}} → {{fmt(result.error)}}</dd></div>
       <div><dt>ランダム64配置の平均 ± 標準偏差</dt><dd>{{fmt(result.mean)}} ± {{fmt(result.sd)}}</dd></div>
      </template>
     </dl>
     <p class="hint">0 に近いほど指定した殻のペア分布が理想値に近くなります。三体以上の相関は含みません。</p>
     <SqsExport :key="exportId" :g="g" :atoms="atoms" :optimized="optimized"/>
     <h3>探索セルのデータ</h3>
     <div class="chips">
      <button class="action" @click="coords">原子座標 CSV</button>
      <button class="action" @click="pairs">ペア統計 CSV</button>
     </div>
     <button class="action" @click="save('rndstr.in',rndstr(g))">ATAT 用の母格子と組成 (rndstr.in)</button>
    </section>
   </div>
   <section v-if="result" class="trace">
    <div class="bar"><h2>探索の履歴</h2><span role="status">{{busy?'探索中':result.done?'完了':'停止'}} · {{result.step}} 回試行 · 最良値を得た試行 {{result.found}} 回目</span></div>
    <div class="legend"><span><i style="background:#8997aa"></i>現在の D</span><span><i style="background:var(--accent)"></i>最良の D</span><span v-if="p.method!=='sample'">交換を採用 {{result.accepted}} 回</span></div>
    <div class="plot">
     <div><small>{{fmt(graph.max)}}</small><small>0</small></div>
     <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-label="試行回数とペア分布の誤差">
      <polyline :points="graph.current" stroke="#8997aa"/>
      <polyline :points="graph.best" stroke="var(--accent)"/>
     </svg>
    </div>
    <div class="axis"><span>0</span>試行回数<span>{{result.step}}</span></div>
   </section>
   <section class="stats" v-if="g">
    <div class="bar"><h2>近接殻ごとの短範囲規則度</h2><span>{{optimized?'最良配置':'初期配置'}}</span></div>
    <div class="chips"><button class="action" v-for="t in chosen.shells" :key="t.s" :aria-pressed="shell===t.s" @click="shell=t.s">第{{t.s+1}}近接</button></div>
    <p>原子間距離 {{current.d.toFixed(4)}} Å　配位数 {{current.zc}}　この殻の誤差 V = {{fmt(current.rms)}}</p>
    <p class="problem" v-if="chosen.shells.some(t=>t.repeated)">同じ原子の周期像を複数回数える殻があります。独立な近接原子数を増やすには、セルを大きくしてください。</p>
    <div class="alpha-key">
     <div><b>α &lt; 0　多い</b>選んだペアがランダム合金より多い</div>
     <div><b>α ≈ 0　同程度</b>選んだペアが理想的な頻度に近い</div>
     <div><b>α &gt; 0　少ない</b>選んだペアがランダム合金より少ない</div>
    </div>
    <div class="reading" v-if="pair">
     <label>注目するペア<select v-model="pairIndex"><option v-for="(r,k) in current.pairs" :key="k" :value="k">{{g.names[r.i]}}–{{g.names[r.j]}}</option></select></label>
     <div><b>α = {{fmt(pair.alpha)}}　{{pairMeaning(pair)}}</b>
      <p>{{g.names[pair.i]}} 原子の第{{shell+1}}近接が {{g.names[pair.j]}} である確率は、理想値 {{pct(g.fractions[pair.j])}} に対し {{pct((1-pair.alpha)*g.fractions[pair.j])}} です。</p>
     </div>
    </div>
    <p class="hint">上は中心元素を固定した条件付き確率、下は全ペア中の割合です。「理想頻度に近い」は |α| &lt; 0.01 を目安とした表示で、統計的な判定ではありません。</p>
    <p class="small-screen hint">ペア名を押すと、上にその組み合わせの傾向を表示します。</p>
    <div class="table"><table><thead><tr><th>ペア</th><th>理想値</th><th>初期配置</th><th v-if="result">最良配置</th><th>α</th><th>この殻での傾向</th></tr></thead>
     <tbody><tr v-for="(r,k) in current.pairs" :key="k">
      <th><button @click="pairIndex=k" :aria-pressed="pairIndex===k">{{g.names[r.i]}}–{{g.names[r.j]}}</button></th><td>{{pct(r.target)}}</td><td>{{pct(model.initial.shells[shell].pairs[k].observed)}}</td>
      <td v-if="result">{{pct(bestShell.pairs[k].observed)}}</td>
      <td :style="{background:'color-mix(in srgb,'+(r.alpha<0?'#0899c4':'#dc8b28')+' '+Math.min(42,Math.abs(r.alpha)*150)+'%, transparent)'}">{{fmt(r.alpha)}}</td><td>{{pairMeaning(r)}}</td>
     </tr></tbody>
    </table></div>
    <p class="hint">α は表示中の配置に対する Warren–Cowley パラメータです。負ならそのペアが理想値より多く、正なら少なくなります。</p>
   </section>
   <div class="vp-doc notes"><slot/></div><ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:8px 0}
.triple{grid-template-columns:repeat(3,minmax(0,1fr))}
.triple label{font-size:13px}
.end{align-items:center}
.chips,.legend{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:14px}
.legend{font-size:14px;column-gap:20px;font-weight:550}
i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px}
.hint{margin-top:6px}
details{margin:14px 0 24px}
summary{font-weight:600;cursor:pointer;color:var(--accent)}
textarea{width:100%;padding:8px;border-radius:8px;border:1px solid var(--line);font:13px/1.5 monospace}
.cell{width:100%;max-height:330px;touch-action:none;cursor:grab;display:block}
.cell:active{cursor:grabbing}
.center{text-align:center}
.run,.action[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
.run{width:100%;font-weight:bold;padding:12px;border-radius:9px;margin:10px 0}
.accent{color:var(--accent);font-size:24px}
dl{margin:12px 0}
dd{font-size:16px}
h3{margin:20px 0 10px;font-weight:600}
.stats,.trace{margin-top:28px;font-size:14px;font-variant-numeric:tabular-nums}
.plot{display:flex;height:140px}
.plot div,.axis{display:flex;justify-content:space-between;color:var(--muted)}
.plot div{flex-direction:column}
.plot svg{width:100%;min-width:0;border-bottom:1px solid var(--line)}
polyline{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
.axis{margin-left:48px}
.alpha-key{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:8px;margin:18px 0}
.alpha-key div{padding:12px 16px;background:var(--vp-c-bg-soft);border-top:3px solid var(--line)}
.alpha-key div:first-child{border-color:#0899c4}
.alpha-key div:last-child{border-color:#dc8b28}
.alpha-key b{display:block;font-size:16px;margin-bottom:4px}
.reading{display:flex;align-items:center;gap:8px 20px;flex-wrap:wrap}
.reading b,th button[aria-pressed=true]{color:var(--accent)}
.reading label{min-width:150px}
th button{text-decoration:underline;text-underline-offset:3px}
.table{overflow-x:auto;margin-top:16px}
table{width:100%;border-collapse:collapse;text-align:right;white-space:nowrap}
td,th{padding:10px 12px;border-bottom:1px solid var(--line)}
thead{background:var(--vp-c-bg-soft)}
th:first-child{text-align:left}
.small-screen{display:none}
@media(max-width:540px){
 .small-screen{display:block}
 .stats tr>:last-child{display:none}
 .table th,.table td{padding-inline:3px}
 .fields:not(.triple){grid-template-columns:1fr;gap:3px}.triple{gap:5px}.triple input{padding:0 5px}th,td{padding:8px 5px;font-size:12px}}
</style>
