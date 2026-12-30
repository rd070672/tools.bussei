<script setup>
import Milestones from '../Milestones.vue'
import {ref,computed,shallowRef,watch,onMounted,onUnmounted,toRaw} from 'vue'
import {initial,valid,compatible,options,crystal,response} from './hop.mjs'
import {fmt} from '../front/labels.mjs'
import {save} from '../front/io.mjs'
import Plot from '../front/Plot.vue'

// Keep SVG definitions in the client-created branch of the VitePress page.
const spheres={'al-sphere':['#ecfbff','#89b9d4','#43657e'],'hop-sphere':['#fff5bb','#ffaa40','#c95c15']}
const marks=[['A',167,253],['B',278,144],['Al (001) · [110]',15,27]]
const labels={
 cells:'MD 単位胞数 / 軸',temperature:'初期運動温度 (K)',seed:'乱数シード',
 steps:'MD ステップ数',dt:'時間刻み (fs)',spring:'誘導ばね定数 (eV/Å²)',
 delay:'誘導開始 (%)',finish:'誘導終了 (%)',a:'格子定数 (Å)',
 cut:'カットオフ (Ry)',mesh:'各軸の k 点数',smear:'電子スメアリング (eV)',parts:'半経路の分割数'
}
const p=ref(initial()),rows=shallowRef([]),path=shallowRef([]),busy=ref(false),error=ref(''),progress=ref(''),playing=ref(false)
const index=ref(0),count=ref(0),advanced=ref(false)
const d=computed(()=>p.value.a/Math.SQRT2)
const refPos=computed(()=>crystal(p.value))
const frames=computed(()=>rows.value.filter(r=>r.r))
const row=computed(()=>frames.value[index.value]),s=computed(()=>row.value?.stats)
const times=computed(()=>rows.value.map(r=>r.stats.time))
const values=key=>rows.value.map(r=>r.stats[key])
const selected=computed(()=>Math.max(0,Math.min(200,Math.round(s.value.progress*200))))
const curve=computed(()=>{
 const h=d.value/(path.value.length-1)
 const x=Array.from({length:201},(_,i)=>d.value*i/200)
 const y=x.map(q=>response(path.value,q,h).energy)
 return {x,y,points:path.value.slice(0,p.value.parts+1).map(v=>[v.q,v.energy]),barrier:Math.max(...y)}
})
const project=(r,i)=>[228+(r[3*i]-refPos.value[0]-.25*p.value.a)*102/p.value.a,194-(r[3*i+1]-refPos.value[1]-.25*p.value.a)*102/p.value.a]
const atoms=computed(()=>{
 const a=refPos.value,out=[]
 for(let i=1;i<a.length/3;i++){
   if(Math.abs(a[i*3+2]-a[2])>.01)continue
   const [x,y]=project(row.value.r,i)
   if(x>0&&x<456&&y>0&&y<388)out.push({x,y})
 }
 return out
})
const trace=computed(()=>frames.value.slice(0,index.value+1).map(t=>project(t.r,0).join(',')).join(' '))
const site=computed(()=>{
 const r=row.value.r,a=refPos.value[0],x=r[0]-a,y=r[1]-a,z=r[2]-a,b=p.value.a/2
 if(Math.hypot(x-b,y-b,z)<.4*d.value&&s.value.next===1&&!s.value.old)return '空孔は A に移動'
 if(Math.hypot(x,y,z)<.4*d.value&&s.value.old===1&&!s.value.next)return '空孔は B に存在'
 return '移動中・占有未確定'
})
let worker,timer
function stop(){
 worker?.terminate();worker=null;busy.value=false
 clearInterval(timer);playing.value=false
}
function clear(){stop();rows.value=[];path.value=[];error.value='';index.value=count.value=0}
watch(p,clear,{deep:true,flush:'sync'})
function pick(i){clearInterval(timer);playing.value=false;index.value=Number(i)}
function play(){
 if(playing.value)return pick(index.value)
 if(index.value===frames.value.length-1)index.value=0
 playing.value=true
 timer=setInterval(()=>{if(index.value<frames.value.length-1)index.value++;else pick(index.value)},48)
}
function seek(k){
 const a=frames.value
 pick(a.reduce((i,r,j)=>Math.abs(r.stats.step-k)<Math.abs(a[i].stats.step-k)?j:i,0))
}
function execute(){
 clear()
 if(!valid(p.value))return
 busy.value=true;progress.value='DFT'
 const job=worker=new Worker(new URL('./hop.worker.mjs',import.meta.url),{type:'module'})
 const fail=()=>{if(worker===job){stop();error.value='計算を完了できませんでした。電子状態の収束、計算規模、時間刻みを確認してください。'}}
 job.onerror=fail
 job.onmessage=({data:t})=>{
   if(job!==worker)return
   if(t.error)return fail()
   if(t.progress)progress.value='SCF · '+t.progress.it+' · '+fmt(t.progress.res)
   if(t.point)count.value++
   if(t.path)path.value=t.path
   if(t.step!=null)progress.value='MD · '+t.step+' / '+p.value.steps
   if(t.rows){rows.value=t.rows;stop();index.value=frames.value.length-1}
 }
 job.postMessage(toRaw(p.value))
}
onMounted(execute)
onUnmounted(stop)
function csv(pathOnly){
 const list=pathOnly?path.value:rows.value.map(r=>r.stats)
 const keys=Object.keys(list[0])
 save(pathOnly?'Al-path.csv':'Al-MD.csv',[keys.join(','),...list.map(r=>keys.map(k=>r[k]).join(','))].join('\n'),'text/csv')
}
</script>
<template>
<section class="hop">
 <section class="setup">
  <div class="bar"><h2>Al の空孔移動</h2>
   <div class="row"><button @click="p=initial();execute()" :disabled="busy">誘導移動の例</button>
    <button @click="p={...p,spring:0};execute()" :disabled="busy||!valid(p)">誘導なしで実行</button></div>
  </div>
  <p>FCC Al の (001) 面で、橙色の原子が A から隣の空孔 B に移ると、空孔は逆向きに移動します。既定では移動するばねで原子を誘導します。</p>
  <fieldset :disabled="busy">
   <div class="inputs">
    <label>原子間ポテンシャル<select v-model="p.method"><option value="eam">EAM</option><option value="nep">NEP89</option></select></label>
    <label v-for="k in ['temperature','spring','steps']" :key="k">{{labels[k]}}
     <input type="number" :id="'hop-'+k" v-model.number="p[k]" :min="options[k][0]" :max="options[k][1]" step="any"></label>
   </div>
   <div class="row settings">
    <button @click="advanced=!advanced" :aria-expanded="advanced">DFT と MD の詳細条件 {{advanced?'−':'＋'}}</button>
    <label class="reuse"><input type="checkbox" v-model="p.reuse">一致する DFT 標本を再利用</label>
   </div>
   <div class="inputs" v-if="advanced">
    <label>DFT セルの占有原子数<select v-model="p.size"><option :value="7">7 / 8</option><option :value="3">3 / 4</option></select></label>
    <label v-for="k in ['cells','seed','dt','delay','finish','a','cut','mesh','smear','parts']" :key="k">{{labels[k]}}
     <input type="number" :id="'hop-'+k" v-model.number="p[k]" :min="options[k][0]" :max="options[k][1]" step="any"></label>
   </div>
  </fieldset>
  <p v-if="!valid(p)" class="problem">入力範囲と整数指定を確認してください。</p>
  <div class="runline">
   <div class="plan"><b>Al · {{4*p.cells**3-1}} atoms</b><span>DFT · {{p.size}} Al · {{p.cut}} Ry · {{p.mesh}}³ k</span>
    <span>MD · {{fmt(p.steps*p.dt)}} fs</span><span>{{p.spring?'誘導あり':'誘導なし'}}</span></div>
   <button class="launch" :disabled="!valid(p)" @click="busy?stop():execute()">{{busy?'停止':'連成計算を実行'}}</button>
  </div>
  <p v-if="!p.reuse||!compatible(p)||p.parts!==4">新しい DFT 標本の計算には数分以上かかる場合があります。</p>
  <div class="row" v-if="busy"><progress></progress> DFT {{count}} / {{p.parts+1}} · {{progress}}</div>
  <p v-if="error" class="problem">{{error}}</p>
 </section>
 <template v-if="row">
  <section class="timeline">
   <button @click="play">{{playing?'Ⅱ':'▶'}} <span>{{playing?'停止':'再生'}}</span></button>
   <input type="range" min="0" :max="frames.length-1" :value="index" @input="pick($event.target.value)" aria-label="MD">
   <b>{{fmt(s.time)}} fs</b><span class="status">{{site}}</span>
  </section>
  <Milestones id="vacancy" :rows="frames" :index="index" :p="p" @pick="pick"/>
  <div class="pairing visual">
   <section class="analysis">
    <h3>原子と空孔の位置</h3>
    <svg viewBox="0 0 456 388" role="img" aria-label="Al (001)" class="lattice">
     <defs>
      <radialGradient v-for="(palette,id) in spheres" :key="id" :id="id" cx=".33" cy=".25" r=".78">
       <stop v-for="(color,j) in palette" :key="j" :offset="[0,.55,1][j]" :stop-color="color"/>
      </radialGradient>
     </defs>
     <circle v-for="(a,i) in atoms" :key="i" :cx="a.x" :cy="a.y" r="21" fill="url(#al-sphere) #89b9d4"/>
     <path d="M202.5 219.5L253.5 168.5" stroke="#eff" stroke-dasharray="3 3" fill="none"/>
     <polyline :points="trace" fill="none" stroke="#ffca62" stroke-width="3"/>
     <circle v-for="i in [0,1]" :key="'site'+i" :cx="202.5+51*i" :cy="219.5-51*i" r="27" fill="none" stroke="#64f8e6" stroke-width="2.2" stroke-dasharray="5 4"/>
     <circle :cx="project(row.r,0)[0]" :cy="project(row.r,0)[1]" r="22" fill="url(#hop-sphere) #ffaa40"/>
     <text v-for="[label,x,y] in marks" :key="label" :x="x" :y="y" fill="white" font-size="16" font-weight="600">{{label}}</text>
     <path d="M22 354h102" :aria-label="p.a+' Å'" stroke="white" stroke-width="3"/><text x="22" y="376" fill="white">{{p.a}} Å</text>
    </svg>
    <p>初期の同一原子層を投影し、破線で格子点を示します。</p>
    <b>A · {{s.old}}　B · {{s.next}}　q = {{fmt(s.q)}} Å</b>
   </section>
   <section class="analysis">
    <h3>固定格子の DFT 移動経路</h3>
    <Plot :x="curve.x" :y="curve.y" :points="curve.points" :selected="selected" title="ΔF" axis="q (Å)" unit="eV"/>
    <p>固定経路の障壁 <b>{{fmt(curve.barrier)}} eV</b> · 再利用した標本 {{path.slice(0,p.parts+1).filter(a=>a.cached).length}} / {{p.parts+1}}</p>
    <Plot :x="times" :y="values('q')" :other="p.spring?values('target'):undefined" :selected="s.step" title="誘導中心 / 原子変位" axis="MD (fs)" unit="Å" @pick="seek"/>
    <p>上図の点は経路前半の DFT 標本です。後半は対称性を使っています。</p>
   </section>
  </div>
  <section class="analysis">
   <div class="bar"><h2>移動方向の力とエネルギー収支</h2>
    <div class="row"><button @click="csv(true)">経路 CSV</button><button @click="csv(false)">履歴 CSV</button></div>
   </div>
   <div class="pairing">
    <Plot :x="times" :y="values('correction')" :other="values('raw')" :selected="s.step" title="基礎ポテンシャルの力 / DFT 補正力" axis="MD (fs)" unit="eV/Å" @pick="seek"/>
    <Plot :x="times" :y="values('energy')" :other="values('work')" :selected="s.step" title="W / ΔE" axis="MD (fs)" unit="eV" @pick="seek"/>
   </div>
   <p>T = {{fmt(s.temperature)}} K · ΔE − W = {{fmt(1000*s.drift)}} meV · 誘導力 {{fmt(s.pull)}} eV/Å</p>
  </section>
 </template>
 <details class="method" open>
  <summary>空孔移動の判定と適用範囲</summary>
  <p>初期格子点 A と B の周囲で最近接距離の 0.4 倍以内にある原子数を数えます。追跡原子が B に入り、A が空になった時点を移動と判定します。通過後に戻ることもあります。</p>
  <p>ばね定数を 0 にすると誘導力は消えます。短時間に空孔が移動しないこともあります。誘導した軌跡から自発的な移動頻度や拡散係数は求められません。</p>
 </details>
 <details class="method">
  <summary>第一原理の経路補正と原子運動</summary>
  <p>FCC Al の周期セルに空孔を一つ設け、他の原子を固定して [110] 方向の経路を標本化します。PBE・GTH による電子自由エネルギーと力を Hermite 補間し、同じ変位での基礎ポテンシャルの固定格子応答との差を使います。</p>
  <p class="equation">U(R,t) = U₀(R) + ΔFᴰᶠᵀ(q) − ΔU₀(q) + k [q − λ(t)]² / 2</p>
  <p>q は周囲の平均並進を除いた移動原子の変位です。各 MD ステップで q に応じて力を補正し、反力を他の原子に等分します。ばね中心 λ は三次関数で移動させます。W は誘導力を λ で積分した仕事です。</p>
  <p>電子系は小さな高空孔濃度のセル、MD はより大きな周期セルを使います。固定経路の障壁は格子緩和を許した最小エネルギー経路の障壁とは異なります。全原子の毎ステップの SCF、空孔形成自由エネルギー、多段ジャンプは対象外です。</p>
  <a href="https://doi.org/10.1103/PhysRevLett.100.215901">Mantina et al., First-Principles Calculation of Self-Diffusion Coefficients (2008)</a>
 </details>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.hop{font-size:14px}
.hop p{line-height:1.8;margin:10px 0}
.hop h3{font-size:16px;font-weight:650;margin:0 0 12px}
.lattice{display:block;width:100%;background:radial-gradient(ellipse at center,#1b3c5b,#071424);border-radius:12px}
.hop .settings{margin:12px 0}
.hop .settings .reuse{display:flex;align-items:center;gap:6px;font-size:14px;margin:0}
.hop .settings .reuse input{width:16px;height:16px;min-height:0;padding:0;margin:0;appearance:auto}
.hop select{appearance:auto;width:100%}
.hop section{min-width:0}
.status{color:var(--vp-c-brand-1);font-weight:700}
.method{border-top:1px solid var(--vp-c-divider);padding:16px 0}
.method summary{cursor:pointer;font-size:16px;font-weight:600}
.method a{color:var(--vp-c-brand-1)}
.equation{background:var(--vp-c-bg-soft);padding:12px;font-size:17px}
</style>
