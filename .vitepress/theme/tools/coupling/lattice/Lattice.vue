<script setup>
import {computed,ref,shallowRef,onMounted,onUnmounted} from 'vue'
import {withBase,useData} from 'vitepress'
import {configs,grids,limits,valid} from './settings.mjs'
import {unpack} from './archive.mjs'
import {catalog} from '../models.mjs'
import {save} from '../front/io.mjs'
import {fmt} from '../front/labels.mjs'
import Plot from '../front/Plot.vue'
import ToolFooter from '../../ToolFooter.vue'
import Grid from './Grid.vue'
import Reading from '../Reading.vue'
const {kind}=defineProps({kind:String})
const id='mc-'+kind,pf=kind==='pf',meta=catalog[id],defaults=configs[kind]
const form=ref({...defaults}),p=ref(defaults)
const inputs=Object.keys(defaults).filter(k=>limits[k])
const main=pf?['temperature','mean','blocks','omega','spacing']:['temperature','load','blocks','fraction','pitch']
const shapes=pf?['ランダムゆらぎ','一方向の濃度波','直交する濃度波']:['円形介在物','帯状領域','十字形領域']
const maps=pf?{c:'B 分率',mu:'化学ポテンシャル'}:{m:'方位の分率差',diff:'ひずみ差',sx:'軸応力',vm:'ミーゼス応力'}
const units={c:'',mu:'eV',m:'',diff:'%',sx:'MPa',vm:'MPa'}
const map=ref(pf?'c':'vm'),index=ref(0),probe=ref(-1),manual=ref(null)
const rows=shallowRef([]),row=computed(()=>rows.value[index.value])
const stats=computed(()=>row.value.stats),points=computed(()=>row.value.points)
const busy=ref(false),loading=ref(true),example=ref(true),paused=ref(false),playing=ref(false),error=ref('')
const chosen=computed(()=>{
 const last=points.value.length-1
 if(manual.value!==null)return Math.min(last,manual.value)
 if(!pf&&(probe.value<0||inactive.value))return last
 const x=pf?(probe.value<0?p.value.mean:row.value.maps.c[probe.value]):Math.abs(row.value.maps.diff[probe.value])
 return points.value.reduce((j,r,i)=>Math.abs(r.x-x)<Math.abs(points.value[j].x-x)?i:j,0)
})
const point=computed(()=>points.value[chosen.value])
const spinMap=computed(()=>rows.value.slice(0,index.value+1).flatMap(f=>f.fresh).find(([k])=>k===point.value.key)[1])
const inactive=computed(()=>!pf&&probe.value>=0&&!row.value.maps.active[probe.value])
const history=pf?[['std','組成の標準偏差',''],['total','相対自由エネルギー','eV/site'],['wave','卓越波長','nm'],['count','組成標本数','']]:
 [['sx','平均軸応力','MPa'],['avg','領域内の平均分率差',''],['stress','最大ミーゼス応力','MPa'],['count','代表領域の標本数','']]
const curves=pf?[['q','近接スピン相関',''],['f','接線を引いた自由エネルギー','eV/site']]:
 [['m','方位の分率差',''],['h','格子点の片寄りエネルギー','eV']]
const headline=pf?[['mean','平均組成',''],['std','組成の標準偏差',''],['curvature','平均組成での曲率','eV']]:
 [['load','軸ひずみ','%'],['sx','平均軸応力','MPa'],['avg','領域内の平均分率差','']]
const x= computed(()=>rows.value.map(f=>pf?f.step*p.value.interval:f.step))
let worker,wait,timer
function select(i){
 clearInterval(timer);playing.value=false
 index.value=i;manual.value=null
}
function play(){
 if(playing.value)return select(index.value)
 if(index.value===rows.value.length-1)index.value=0
 manual.value=null
 playing.value=true
 timer=setInterval(()=>{
   if(index.value===rows.value.length-1)select(index.value)
   else index.value++
 },220)
}
function stop(){
 worker?.terminate()
 worker=null
 wait=busy.value=paused.value=false
}
function pause(){
 paused.value=!paused.value
 if(!paused.value&&wait){wait=false;worker.postMessage(null)}
}
function fail(code){
 stop()
 error.value=code==='iteration'||code==='equilibrium'?'反復が収束しません。負荷か変態ひずみを下げ、反復回数を増やしてください。':
 code==='timestep'?'時間幅を短くするか時間分割数を増やしてください。':'計算条件と通信を確認してください。'
}
function run(){
 if(!valid(form.value)||busy.value||loading.value)return
 stop();select(0)
 p.value={...form.value};probe.value=-1;rows.value=[]
 busy.value=true;example.value=false;error.value=''
 try{
   const job=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
   worker=job
   job.onerror=()=>{if(worker===job)fail()}
   job.onmessage=({data})=>{
     if(worker!==job)return
     if(data.error)return fail(data.error)
     rows.value=[...rows.value,data.frame]
     index.value=data.frame.step
     if(index.value===p.value.blocks)return stop()
     if(paused.value)wait=true
     else job.postMessage(null)
   }
   job.postMessage({...p.value})
 }catch{fail()}
}
onMounted(async()=>{
 try{
   const res=await fetch(withBase('/tools/'+id+'.bin'))
   if(!res.ok)throw Error()
   const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   rows.value=unpack(new Uint8Array(bytes),defaults)
   index.value=defaults.blocks
 }catch{fail()}finally{loading.value=false}
})
onUnmounted(()=>{stop();clearInterval(timer)})
function download(which){
 const base=id+'-'+p.value.seed
 if(which==='json')return save(base+'.json',JSON.stringify(p.value,null,2),'application/json')
 let lines=[]
 if(which==='maps'){
   const a=row.value.maps,keys=Object.keys(a)
   lines.push(['x','y',...keys])
   for(let i=0;i<a[keys[0]].length;i++)lines.push([i%p.value.n,Math.floor(i/p.value.n),...keys.map(k=>a[k][i])])
 }else{
   const all=which==='mc'?points.value:rows.value.map(f=>({step:f.step,...f.stats}))
   const keys=Object.keys(all[0])
   lines=[keys,...all.map(o=>keys.map(k=>o[k]))]
 }
 save(base+'-'+which+'-'+index.value+'.csv',lines.map(r=>r.join(',')).join('\n'),'text/csv')
}
const {frontmatter}=useData()
</script>
<template>
<div class="physics-tool">
 <header class="tool-hero"><div class="tool-wrap">
  <a class="tool-label" :href="withBase('/tools/multiscale#'+id)">← <span>マルチスケール計算</span></a>
  <h1>{{frontmatter.title}}</h1>
  <p class="tool-desc">{{meta.description}}</p>
 </div></header>
 <main class="tool-wrap tool-body">
  <Reading :id="id"/>
  <form class="setup" @submit.prevent="run">
   <fieldset :disabled="busy">
    <div class="quick">
     <label>MC<select v-model.number="form.mc"><option v-for="n in [64,96,128]" :value="n">{{n}} × {{n}}</option></select></label>
     <label>{{kind.toUpperCase()}}<select v-model.number="form.n"><option v-for="n in grids[kind]" :value="n">{{n}} × {{n}}</option></select></label>
     <label>初期構造<select v-model.number="form.shape"><option v-for="(v,i) in shapes" :value="i">{{v}}</option></select></label>
     <label v-for="k in main" :key="k"><span>{{limits[k][0]}}</span><small>{{limits[k][4]}}</small>
       <input type="number" required :min="limits[k][1]" :max="limits[k][2]" :step="limits[k][3]" v-model.number="form[k]">
     </label>
    </div>
    <details class="config"><summary>相互作用・標本数・数値計算条件</summary>
     <div class="inputs">
      <label v-if="!pf">負荷経路<select v-model.number="form.path"><option v-for="(v,k) in ['単調引張','圧縮・引張・圧縮']" :value="k">{{v}}</option></select></label>
      <template v-for="k in inputs" :key="k">
       <label v-if="!main.includes(k)&&!(k==='waves'&&!form.shape)"><span>{{limits[k][0]}}</span> <small>{{limits[k][4]}}</small>
        <input type="number" required :min="limits[k][1]" :max="limits[k][2]" :step="limits[k][3]" v-model.number="form[k]">
       </label>
      </template>
     </div>
     <p class="caption">MC は各標本で初期化し、平衡化後のスイープだけを平均します。乱数と測定回数を変えてばらつきを確かめてください。</p>
    </details>
   </fieldset>
   <div class="runline">
    <span v-if="!valid(form)" role="alert">入力範囲と刻み幅を確認してください。</span>
    <span v-else>MC {{form.mc**2}} · {{kind.toUpperCase()}} {{form.n**2}} · {{form.blocks}} blocks</span>
    <div class="row">
     <template v-if="busy"><button type="button" @click="pause">{{paused?'再開':'一時停止'}}</button><button type="button" @click="stop">停止</button></template>
     <template v-else><button type="button" @click="form={...defaults}">初期設定</button><button class="launch" type="submit" :disabled="loading||!valid(form)">連成計算を実行</button></template>
    </div>
   </div>
   <div v-if="busy" class="progress"><progress :value="index" :max="p.blocks"/>{{index}} / {{p.blocks}}</div>
   <p v-if="error" role="alert">{{error}}</p><p v-if="loading">計算例を読み込み中</p>
  </form>
  <template v-if="row">
   <section class="analysis">
    <div class="runline">
     <b>{{example?'計算例':busy?'計算中':rows.length<=p.blocks?'途中結果':'計算結果'}}</b>
     <span>{{shapes[p.shape]}} · {{p.temperature}} K · MC {{p.mc}}² · {{kind.toUpperCase()}} {{p.n}}² · Seed {{p.seed}}</span>
     <div class="row">
      <button @click="download('history')">History CSV</button><button @click="download('mc')">MC CSV</button>
      <button @click="download('maps')">Map CSV</button><button @click="download('json')">JSON</button>
     </div>
    </div>
    <div class="timeline">
     <button :disabled="busy" @click="select(0)">|◀</button><button :disabled="busy" @click="play">{{playing?'停止':'再生'}}</button>
     <input :value="index" :disabled="busy" type="range" min="0" :max="rows.length-1" @input="select(+$event.target.value)" aria-label="連成ブロック">
     <button :disabled="busy" @click="select(rows.length-1)">▶|</button>
     <span>Block {{index}} / {{rows.length-1}}</span>
    </div>
    <div class="metrics"><section v-for="[k,label,unit] in headline" :key="k">
     <span>{{label}}</span><strong>{{fmt(stats[k])}} {{unit}}</strong>
    </section></div>
    <div class="interpret">
     <template v-if="pf">
      <span>組成の広がり</span> σ = {{fmt(rows[0].stats.std)}} → {{fmt(stats.std)}} ·
      <span>初期からの変化</span> {{fmt(100*(stats.std/rows[0].stats.std-1))}} %
     </template>
     <template v-else>
      <span>変態領域内の二方位の割合</span> ·
      +1 {{fmt(50*(1+stats.avg))}} % ／ −1 {{fmt(50*(1-stats.avg))}} %
     </template>
    </div>
    <div class="pairing">
     <div>
      <div class="row"><strong>MC</strong><span>{{pf?'スピン配置':'変態方位'}}</span>
       <select :value="chosen" @change="manual=+$event.target.value">
        <option v-for="(v,i) in points" :value="i">{{pf?'c':'|Δε|'}} = {{fmt(v.x)}} {{pf?'':'%'}}</option>
       </select>
      </div>
      <Grid :field="spinMap" :n="p.mc" :limits="[-1,1]" binary/>
      <div class="caption">{{pf?'⟨sᵢsⱼ⟩':'⟨s⟩'}} = {{fmt(pf?point.q:point.m)}} · {{pf?'|m|':'h'}} = {{fmt(pf?point.abs:point.h)}} {{pf?'':'eV'}}</div>
     </div>
     <div>
      <div class="row"><strong>{{kind.toUpperCase()}}</strong>
       <select v-model="map"><option v-for="(v,k) in maps" :key="k" :value="k">{{v}} {{units[k]}}</option></select>
       <button @click="probe=-1;manual=null">選択解除</button>
      </div>
      <Grid :field="row.maps[map]" :n="p.n" :active="map==='m'?row.maps.active:null" :selected="probe"
       :limits="map==='c'?[0,1]:map==='m'?[-1,1]:map==='vm'?[0,stats.stress]:null"
       @pick="probe=$event;manual=null"/>
      <div class="caption" v-if="probe>=0">
       ({{probe%p.n}}, {{Math.floor(probe/p.n)}}) · {{fmt(row.maps[map][probe])}} {{units[map]}}
       <span v-if="inactive">母材には対応する MC 標本がありません。</span>
       <span v-else-if="manual===null">最も近い標本を表示中</span>
      </div>
      <div class="caption" v-else>分布図の一点を選択すると、近い条件の MC 標本を表示します。</div>
     </div>
    </div>
    <p class="caption" v-if="pf">左図は最後のスピン配置、右図は組成または化学ポテンシャルです。初期と現在の濃淡を同じ色尺度の組成図で比較してください。</p>
    <p class="caption" v-else>分率差の灰色部は母材です。ひずみ差の絶対値で標本を共有し、負の領域では二方位を入れ替えて適用します。</p>
    <div class="pairing">
     <Plot v-for="[k,label,unit] in curves" :key="k" :x="points.map(r=>r.x)" :y="points.map(r=>r[k])"
      :selected="chosen" :title="label" :unit="unit" :axis="pf?'c':'|Δε| (%)'" color="#108d83" @pick="manual=$event"/>
    </div>
    <p class="caption"><span>MC 標本数</span> {{stats.count}} (+{{stats.added}}) · <span>前半と後半の平均の最大差</span> {{fmt(stats.split)}}</p>
   </section>
   <section class="analysis">
    <h2>連成履歴と収束の確認</h2>
    <div class="pairing">
     <Plot v-for="[k,label,unit] in history" :key="k" :x="x" :y="rows.map(r=>r.stats[k])"
      :selected="index" :title="label" :unit="unit" :axis="pf?'τ':'Block'" @pick="!busy&&select($event)"/>
    </div>
    <div class="plan" v-if="pf">
     <span><span>平均組成のずれ</span> {{fmt(stats.drift)}}</span><span>−ΔF {{fmt(stats.drop)}} eV/site</span>
     <span><span>区間の計算回数</span> {{stats.attempts}}</span>
    </div>
    <div v-else class="plan">
     <span><span>変態領域の要素数</span> {{stats.active}}</span><span><span>反復回数</span> {{stats.iter}}</span>
     <span><span>分率差の残差</span> {{fmt(stats.gap)}}</span><span><span>力の残差</span> {{fmt(stats.residual)}} MPa</span>
    </div>
   </section>
  </template>
  <section class="analysis theory">
   <h2>計算原理と適用範囲</h2>
   <p>{{meta.limit}}</p>
   <details><summary>格子の統計平均と連成手順</summary>
    <p>周期境界の正方格子で同じ向きの隣接対を確率的につなぎ、連結した集団の向きをまとめて更新します。</p>
    <p class="math">H = −J Σ⟨ij⟩ sᵢsⱼ − h Σᵢ sᵢ　·　sᵢ = ±1</p>
    <template v-if="pf">
     <p>組成に比例して交換相互作用を変えます。近接相関から求めた磁気項の微分を線形補間し、区間ごとに積分して理想混合と正則溶体の項に加えます。</p>
     <p class="math">J(c) = Jₐ + c (Jᵦ − Jₐ)　·　∂fₘ/∂c = −2 (Jᵦ − Jₐ) ⟨sᵢsⱼ⟩</p>
     <p>組成の平均値で接線を引いた自由エネルギーを使います。保存型の拡散方程式を半陰解法と二次元 FFT で解き、標本範囲を超えた区間は標本追加後に解き直します。</p>
     <p class="math">∂c/∂τ = M ∇² (∂f/∂c − κ ∇²c)</p>
     <p>曲率が負でも短波長のゆらぎは勾配項で減衰します。卓越波長は組成の構造因子を円環平均したピークから推定します。</p>
    </template>
    <template v-else>
     <p>変態方位ごとに符号が逆の固有ひずみを仮定します。要素中心のひずみを固定した弾性エネルギー差から、各方位の選ばれやすさを計算します。</p>
     <p class="math">Δε = εₓₓ − εᵧᵧ　·　h = V E ε₀ Δε / (1 + ν)　·　ε* = ⟨s⟩ ε₀ diag(1,−1)</p>
     <p>集団の格子点数を S とすると、向きの条件付き平均は tanh(Sh/kT) です。得られた分率差を補間し、四節点要素の平衡と分率の整合を同じ負荷で反復します。</p>
     <p>同じ弾性率の母材と変態領域で、横方向とせん断の平均応力をゼロにします。履歴や塑性を含まないため、往復時の差は収束と統計誤差を確認してください。</p>
    </template>
   </details>
   <details><summary>検証方法とデータ出力</summary>
    <p>{{meta.check}}</p><p>前半と後半の差は平衡化の目安です。標本間の相関があるため統計的な誤差幅を保証しません。</p>
    <p>履歴と標本は統計値、分布図は選択時点の格子値、JSON は実行条件です。計算例の分布図は保存用に十六ビットに量子化しています。</p>
   </details>
   <details><summary>先行研究とモデルの位置付け</summary>
    <p>以下は手法や現象の参考文献です。係数は現象観察用で、特定の実材料には合わせていません。</p>
    <p><a href="https://doi.org/10.1103/PhysRevLett.58.86">Swendsen &amp; Wang, Phys. Rev. Lett. 58, 86 (1987)</a></p>
    <p v-if="pf"><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5099793/">Phase-field modeling of microstructure evolutions in magnetic materials</a></p>
    <template v-else>
     <p><a href="https://doi.org/10.1103/PhysRevB.78.144103">Strain pseudospins with power-law interactions</a></p>
     <p><a href="https://www.sciencedirect.com/science/article/abs/pii/S0045782599002248">Feyel &amp; Chaboche, FE² multiscale approach (2000)</a></p>
    </template>
   </details>
  </section>
  <ToolFooter/>
 </main>
</div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
summary{cursor:pointer;font-weight:600}
details{margin-top:14px;padding:14px 0;border-top:1px solid var(--line)}
h2{font-size:19px;margin-bottom:12px}
.interpret{font-size:14px;line-height:1.7;margin:12px 0;font-variant-numeric:tabular-nums}
.metrics{margin-bottom:12px;font-size:14px}
.metrics strong{display:block;font-size:21px;margin-top:5px;color:var(--accent)}
.analysis .runline{border:0;padding:0;font-size:14px}
.row{min-height:44px}
.pairing .row{margin:0 auto 9px;max-width:480px}
.pairing>*{min-width:0}
.row strong,a{color:var(--accent)}
.theory p,.plan{font-size:14px;margin:14px 0;line-height:1.75}
.math{padding:10px;border-radius:8px;background:var(--vp-c-bg-soft)}
.caption{margin:10px 0 16px;line-height:1.6}
[role=alert]{color:var(--vp-c-danger-1)}
@media(max-width:740px){.metrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.metrics section{padding:6px}.metrics strong{font-size:14px;overflow-wrap:anywhere}}
</style>
