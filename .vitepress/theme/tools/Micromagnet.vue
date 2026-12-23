<script setup>
import {ref,computed,shallowRef,watch,onBeforeUnmount,onMounted} from 'vue'
import LabPanel from './LabPanel.vue'
import {standard,disk,materials,mesh,flipStep} from './magnetics.mjs'
import {evaluate,csv} from './analysis.mjs'
const defaults={...disk,boundary:'free'}
const p=ref({...defaults}),frames=shallowRef([]),idx=ref(0),busy=ref(false),error=ref(''),canvas=ref()
const component=ref(0),playing=ref(false),arrows=ref(true)
const axes=['x','y','z'],names=['mₓ','mᵧ','m𝓏'],colors=['#008778','#d3612e','#9474d9']
const fmt=v=>Number(v.toPrecision(5))
const baseTerms=[['exchange','交換相互作用'],['demag','反磁場'],['crystal','磁気異方性'],['zeeman','外部磁場（ゼーマン）']]
const options=[['elastic','磁気弾性'],['dmi','界面DMI'],['surface','界面垂直異方性']]
const strains=[['exx','εxx'],['eyy','εyy'],['ezz','εzz'],['exy','εxy'],['eyz','εyz'],['ezx','εzx']]
const grid=computed(()=>evaluate(()=>{
 const g=mesh(p.value)
 const rows=[['計算セル',g.nx+' × '+g.ny+' × 1',''],['セル寸法',fmt(g.dx)+' × '+fmt(g.dy)+' × '+p.value.t,'nm']]
 if(g.ell)rows.push(['交換長',g.ell,'nm'])
 return {...g,rows}
}))
const current=computed(()=>frames.value[idx.value])
const range=computed(()=>Math.max(1,...frames.value.map(r=>Math.abs(r.mechanical?.strain[component.value]||0)*1e6)))
const flip=computed(()=>flipStep(p.value))
const fitDt=()=>{if(!grid.value.error&&p.value.dt>grid.value.limit)p.value.dt=Math.floor(grid.value.limit*1e5)/1e5}
function material(key){
 p.value={...p.value,material:key,...materials[key]}
 fitDt()
}
function example(preset){
 p.value={...preset}
 component.value=0;arrows.value=true
}
let worker,timer
function pause(){clearInterval(timer);playing.value=false}
function play(){
 if(playing.value){pause();return}
 if(idx.value>=frames.value.length-1)idx.value=0
 playing.value=true
 timer=setInterval(()=>{
  if(idx.value<frames.value.length-1)idx.value++
  if(idx.value===frames.value.length-1)pause()
 },75)
}
function stop(){worker?.terminate();worker=null;busy.value=false}
function clear(){pause();stop();idx.value=0;frames.value=[];error.value=''}
watch(p,clear,{deep:true,flush:'sync'})
onBeforeUnmount(clear)
function run(){
 clear()
 if(grid.value.error||p.value.dt>grid.value.limit)return
 const w=new Worker(new URL('./magnet.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){error.value=data.error;stop();return}
  frames.value=[...frames.value,data];idx.value=frames.value.length-1
  if(data.step===p.value.steps)stop()
 }
 w.onerror=()=>{if(worker===w){error.value='計算を開始できません。再読み込みしてください。';stop()}}
 w.postMessage({...p.value})
}
function draw(){
 const c=canvas.value,g=grid.value
 if(!c||g.error)return
 const m=current.value?.m||g.initial,ctx=c.getContext('2d')
 const k=960/Math.max(p.value.lx,p.value.ly),len=.38*k*Math.min(g.dx,g.dy)
 c.width=Math.round(k*p.value.lx);c.height=Math.round(k*p.value.ly)
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,w=m[3*a+component.value]
  ctx.fillStyle='hsl('+(w>0?12:215)+' 80% '+(95-55*Math.abs(w))+'%)'
  ctx.fillRect(u-k*g.dx/2,v-k*g.dy/2,k*g.dx+.3,k*g.dy+.3)
 })
 if(!arrows.value)return
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,dx=m[3*a]*len,dy=-m[3*a+1]*len
  ctx.strokeStyle=Math.abs(m[3*a+component.value])>.65?'white':'#132740';ctx.lineWidth=Math.max(1.8,.13*len)
  ctx.beginPath();ctx.moveTo(u-dx,v-dy);ctx.lineTo(u+dx,v+dy)
  for(const s of [-1,1]){ctx.moveTo(u+dx,v+dy);ctx.lineTo(u+.35*dx+s*.47*dy,v+.35*dy-s*.47*dx)}
  ctx.stroke()
 })
}
watch([grid,current,canvas,component,arrows],draw,{flush:'post'})
onMounted(draw)
function output(series){
 const conditions=Object.keys(standard),params=conditions.map(k=>p.value[k])
 const coupled=!!current.value.mechanical
 const columns=coupled?['strain_ppm','stress_MPa','free_strain_ppm'].flatMap(label=>strains.map(([key])=>key.slice(1)+'_'+label)):[]
 const values=r=>coupled?[...r.mechanical.strain.map(e=>e*1e6),...r.mechanical.stress.map(s=>s/1e6),...r.mechanical.spontaneous.map(e=>e*1e6)]:[]
 const data=series?[['time_ps','mx','my','mz','energy_J_m3','applied_Bx_mT',...columns],...frames.value.map(r=>[r.time,...r.avg,r.E,r.hx,...values(r)])]:
 [['time_ps','x_nm','y_nm','mx','my','mz','applied_Bx_mT'],...grid.value.cells.map(({x,y},i)=>[current.value.time,x,y,...current.value.m.slice(3*i,3*i+3),current.value.hx])]
 csv(series?'trajectory':'magnetization',data.map((r,i)=>[...r,...(i?params:conditions)]))
}
function png(){const a=document.createElement('a');a.download='magnetization-m'+axes[component.value]+'-'+current.value.step+'.png';a.href=canvas.value.toDataURL();a.click()}
</script>
<template>
 <LabPanel label="薄膜の計算条件" :result="grid" @reset="example(defaults)">
  <template #input>
   <details class="examples"><summary>計算例を選ぶ（磁化反転・磁歪・渦）</summary>
   <div class="samples">
    <button class="action" @click="example({...standard,...materials.Fe,material:'Fe',elastic:true,boundary:'free',start:'uniform',hy:800,dt:.02,steps:2000,n:24})">Fe 自由膜の磁化回転と磁歪</button>
    <button class="action" @click="example(defaults)">円盤の磁化反転（x 方向）</button>
    <button class="action" @click="example(standard)">楕円のランダム磁化と y 方向 2 T</button>
    <button class="action" @click="example({...standard,start:'vortex'})">楕円の渦と y 方向 2 T</button>
    <button class="action" @click="example({...standard,ly:96,start:'vortex',hy:0,hx:25})">円盤の渦と横磁場の例を使う</button>
   </div>
   </details>
   <div class="fields">
    <label class="wide">材料定数のプリセット
     <select :value="p.material" @change="material($event.target.value)">
      <option value="Py">パーマロイ（Ni–Fe）</option><option value="Fe">Fe（bcc）</option><option value="Ni">Ni（fcc）</option>
     </select>
    </label>
    <label>飽和磁化 Mₛ (kA/m)<input type="number" v-model.number="p.ms" step="any"></label>
    <label>減衰定数 α<input type="number" v-model.number="p.alpha" step="any"></label>
   </div>
   <p class="hint">材料を選ぶと Mₛ・A・異方性・B₁・B₂ を設定します。α は緩和を観察するための設定値です。</p>
   <button class="sample" @click="material(p.material)">材料定数を戻す</button>
   <fieldset>
    <legend>自由エネルギーの選択</legend>
    <div class="terms">
     <label v-for="[key,label] in baseTerms" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
    </div>
    <div class="terms optional">
     <label v-for="[key,label] in options" :key="key"><input type="checkbox" v-model="p[key]">{{label}}</label>
    </div>
   </fieldset>
   <div class="fields">
    <label v-if="p.exchange">交換定数 A (pJ/m)<input type="number" v-model.number="p.A" step="any"></label>
    <template v-if="p.crystal">
     <label>磁気異方性<select v-model="p.anisotropy"><option value="uniaxial">一軸</option><option value="cubic">立方晶</option></select></label>
     <label>{{p.anisotropy==='cubic'?'K₁':'Kᵤ'}} (kJ/m³)<input v-model.number="p.K" type="number" step="any"></label>
     <label v-if="p.anisotropy==='uniaxial'">異方性軸<select v-model="p.axis"><option v-for="a in axes" :key="a">{{a}}</option></select></label>
    </template>
    <label v-if="p.dmi">界面DMI D (mJ/m²)<input type="number" v-model.number="p.D" step="any"></label>
    <label v-if="p.surface">界面異方性 Kₛ (mJ/m²)<input type="number" v-model.number="p.Ks" step="any"></label>
    <p class="wide hint" v-if="p.dmi||p.surface">D と Kₛ は界面に依存します。初期値は比較用の例です。</p>
    <template v-if="p.elastic">
     <label class="wide">力学的境界条件<select v-model="p.boundary" @change="fitDt">
      <option value="free">自由膜（平均応力ゼロ）</option>
      <option value="film">基板拘束（面内ひずみ固定）</option>
      <option value="fixed">全ひずみ固定（片方向）</option>
     </select></label>
     <p class="wide hint" v-if="p.boundary!=='fixed'">各時刻の磁化から膜全体の一様ひずみを求め、有効磁場に反映します。弾性波は扱いません。</p>
     <label>B₁ (MJ/m³)<input type="number" v-model.number="p.B1" step="any"></label>
     <label>B₂ (MJ/m³)<input type="number" v-model.number="p.B2" step="any"></label>
     <p class="wide hint" v-if="!p.B1&&!p.B2">磁気弾性係数がともにゼロです。Fe・Ni を選ぶか係数を入力してください。</p>
     <template v-if="p.boundary!=='fixed'">
      <label v-for="k in ['C11','C12','C44']" :key="k">{{k}} (GPa)<input type="number" v-model.number="p[k]" step="any"></label>
      <p class="wide hint" v-if="p.material==='Py'">パーマロイの弾性定数は Ni の仮値です。試料の値を指定してください。</p>
     </template>
     <template v-if="p.boundary!=='free'">
     <p class="wide hint">拘束ひずみ（%）。せん断成分は工学せん断ひずみの半分です。</p>
     <label v-for="[key,label] in strains.filter(([k])=>p.boundary==='fixed'||['exx','eyy','exy'].includes(k))" :key="key">{{label}} (%)<input type="number" v-model.number="p[key]" step="any"></label>
     </template>
    </template>
   </div>
   <template v-if="p.zeeman">
    <h3 class="sub">外部磁場</h3>
    <div class="fields">
     <label class="wide">印加方法<select v-model="p.reverse"><option :value="true">x 方向の磁場を反転</option><option :value="false">一定磁場</option></select></label>
     <label>μ₀Hₓ (mT)<input v-model.number="p.hx" type="number" step="any"></label>
     <label v-if="p.reverse">切替時点 (%)<input v-model.number="p.switchAt" type="number" min="1" max="99" step="any"></label>
     <label>μ₀Hᵧ (mT)<input v-model.number="p.hy" type="number" step="any"></label>
     <label>μ₀H𝓏 (mT)<input v-model.number="p.hz" type="number" step="any"></label>
    </div>
    <p class="hint" v-if="flip!==null">μ₀Hₓ = {{-p.hx}} → {{p.hx}} mT　 ({{fmt(flip*p.dt)}} ps)</p>
   </template>
   <h3 class="sub">形状と初期磁化</h3>
   <div class="fields">
    <label>平面形状<select v-model="p.shape"><option value="box">長方形</option><option value="ellipse">楕円・円</option><option value="ring">リング</option></select></label>
    <label>初期磁化<select v-model="p.start"><option value="random">ランダム</option><option value="uniform">一様（+x）</option><option value="vortex">渦</option><option value="wall">180° 磁壁</option></select></label>
    <label>幅 x (nm)<input type="number" v-model.number="p.lx" step="any"></label>
    <label>高さ y (nm)<input type="number" v-model.number="p.ly" step="any"></label>
    <label>膜厚 (nm)<input type="number" v-model.number="p.t" step="any"></label>
    <label>長辺分割数（8～64）<input type="number" v-model.number="p.n" min="8" max="64" @change="fitDt"></label>
    <div v-if="p.start==='random'" class="wide seed">
     <label>シード値（3次元のランダム配向）<input type="number" min="0" max="4294967295" v-model.number="p.seed"></label>
     <button class="sample" @click="p.seed=(p.seed+1)>>>0">別の初期配置</button>
    </div>
   </div>
   <p class="hint">円は幅と高さを同じにします。リングの内径は外径の半分です。条件を変えると前の結果は消えます。</p>
   <div class="switch">
    <button v-for="n in [24,32,64]" :key="n" :aria-pressed="p.n===n" @click="p.n=n;fitDt()">{{n}} × {{n}}</button>
   </div>
   <p class="hint">縦横比に応じて短辺を分割します。材料・分割数の選択時に必要なら時間刻みを短くします。</p>
   <h3 class="sub">時間積分</h3>
   <div class="fields">
    <label>時間刻み (ps)<input type="number" v-model.number="p.dt" step="any"></label>
    <label>ステップ数 (最大20000)<input type="number" v-model.number="p.steps" min="1" max="20000"></label>
   </div>
  </template>
  <template #output>
   <p v-if="grid.ell&&Math.max(grid.dx,grid.dy,p.t)>grid.ell" class="warn">セル寸法が交換長を超えています。分割数を増やすか、寸法を見直してください。</p>
   <div class="run">
    <button v-if="busy" @click="stop">停止</button>
    <button v-else @click="run" :disabled="p.dt>grid.limit">計算開始</button>
    <span>{{current?fmt(current.time):0}} / {{fmt(p.steps*p.dt)}} ps</span>
   </div>
   <button v-if="p.dt>grid.limit" class="sample" @click="fitDt"><span>時間刻みを調整</span> → {{Math.floor(grid.limit*1e5)/1e5}} ps</button>
   <p v-if="error" role="alert">{{error}}</p>
   <div class="legend">
    <b>色で示す成分</b>
    <div class="switch"><button v-for="(name,i) in names" :key="i" :aria-pressed="component===i" @click="component=i">{{name}}</button></div>
    <label class="arrow"><input type="checkbox" v-model="arrows">面内の矢印</label>
   </div>
   <canvas ref="canvas" aria-label="磁化分布" :aria-description="names[component]"/>
   <div class="legend"><span>−1</span><i/><span>+1</span><b>{{names[component]}}</b>　右 +x ／ 上 +y</div>
   <template v-if="current">
    <div class="run">
     <button :disabled="busy||frames.length<2" @click="play">{{playing?'一時停止':'再生'}}</button>
     <input v-model.number="idx" type="range" min="0" :max="frames.length-1" aria-label="表示時刻" :disabled="busy" @input="pause">
    </div>
    <p v-if="p.zeeman">μ₀Hₓ = {{fmt(current.hx)}} mT</p>
    <p><span>平均磁化 / Mₛ</span>　{{current.avg.map(fmt).join(' , ')}}</p>
    <p><span>エネルギー密度</span>　{{fmt(current.E/1000)}} kJ/m³</p>
    <svg v-if="frames.length>1" viewBox="0 0 420 137" aria-label="規格化平均磁化の時間変化">
     <path d="M32 12V116H408 M32 64H408" stroke="currentColor" opacity=".35" fill="none"/>
     <text x="5" y="17">+1</text><text x="5" y="116">−1</text>
     <path v-if="flip!==null" :d="'M'+(32+376*flip/p.steps)+' 12v104'" stroke="#e78c25" stroke-width="2" stroke-dasharray="4 3"/>
     <polyline v-for="(color,i) in colors" :key="i" :stroke="color" :stroke-width="component===i?2.8:1.5" fill="none" :points="frames.map(r=>(32+376*r.step/p.steps)+','+(64-52*r.avg[i])).join(' ')"/>
     <path :d="'M'+(32+376*current.step/p.steps)+' 12v104'" stroke="currentColor" stroke-dasharray="3 2"/>
     <text x="32" y="135">0</text><text x="408" y="135" text-anchor="end">{{fmt(p.steps*p.dt)}} ps</text>
    </svg>
    <p class="legend"><b v-for="(color,i) in colors" :key="i" :style="{color}">{{names[i]}}</b><span v-if="flip!==null" class="marker">磁場切替</span></p>
    <section v-if="current.mechanical" class="mechanics">
     <h3>磁歪と弾性応答</h3>
     <p class="hint">自由磁歪は拘束がない場合の平均値です。基板拘束では面内の実ひずみが固定され、応力が変化します。</p>
     <table><thead><tr><th>成分</th><th>自由磁歪<br>ppm</th><th>実ひずみ<br>ppm</th><th>平均応力<br>MPa</th></tr></thead>
     <tbody><tr v-for="([key],i) in strains" :key="key"><td>{{key.slice(1)}}</td>
     <td>{{+(current.mechanical.spontaneous[i]*1e6).toFixed(3)}}</td>
     <td>{{+(current.mechanical.strain[i]*1e6).toFixed(3)}}</td>
     <td>{{+(current.mechanical.stress[i]/1e6).toFixed(4)}}</td></tr></tbody></table>
     <p>実ひずみ {{strains[component][1]}} の時間変化（ppm）</p>
     <svg viewBox="0 0 420 132" aria-label="実ひずみの時間変化">
      <path d="M52 12V116H408 M52 64H408" stroke="currentColor" opacity=".35" fill="none"/>
      <text x="0" y="16">{{fmt(range)}}</text><text x="0" y="117">{{-fmt(range)}}</text>
      <polyline :stroke="colors[component]" stroke-width="2.4" fill="none" :points="frames.map(r=>(52+356*r.step/p.steps)+','+(64-52*r.mechanical.strain[component]*1e6/range)).join(' ')"/>
      <path :d="'M'+(52+356*current.step/p.steps)+' 12v104'" stroke="currentColor" stroke-dasharray="3 2"/>
      <text x="52" y="130">0</text><text x="408" y="130" text-anchor="end">{{fmt(p.steps*p.dt)}} ps</text>
     </svg>
    </section>
    <div class="run"><button @click="output(false)">磁化分布CSV</button><button @click="output(true)">時系列CSV</button><button @click="png">PNG</button></div>
   </template>
  </template>
  <slot/>
 </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.examples{margin-bottom:12px}.examples summary{color:var(--accent);cursor:pointer;font-weight:600}.samples{margin-top:10px}
.seed,.samples,.terms,.legend,.run,.arrow{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.seed{align-items:end}.seed label{flex:1 1 160px}.seed button{min-height:42px;margin:0}
.fields label{min-width:0}.fields input,.fields select{width:100%}
fieldset{border:1px solid var(--line);padding:12px;border-radius:12px;margin:14px 0;min-width:0}
legend{font-weight:650;padding:0 6px}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.optional{border-top:1px solid var(--line);padding-top:11px;margin-top:11px}
.terms label,.arrow{display:flex;align-items:center;gap:7px;cursor:pointer;margin:0;font-size:14px}
input[type=checkbox]{accent-color:var(--accent);width:17px;height:17px;min-height:0;flex:none;appearance:auto;cursor:pointer}
canvas{display:block;width:100%;max-height:430px;object-fit:contain;margin:20px auto 10px}
.legend,.run{justify-content:center;font-size:14px;gap:10px}
.legend i{width:110px;height:10px;background:linear-gradient(90deg,hsl(215 80% 40%),hsl(0 80% 95%),hsl(12 80% 40%))}
.marker{border-left:2px dashed #e78c25;padding-left:6px}
.switch{margin:10px 0}.legend .switch{margin:0;min-width:158px;background:var(--vp-c-bg)}
.run{margin:16px 0}.run button{background:var(--accent);color:var(--vp-c-bg);padding:8px 12px;font-weight:650;border-radius:8px}
.sample,.warn{color:var(--accent);margin-top:12px;font-size:14px}
svg{width:100%;fill:currentColor;font-size:13px}input[type=range]{flex:1;min-width:90px;accent-color:var(--accent)}
@media(max-width:420px){.terms{grid-template-columns:1fr}}
</style>
