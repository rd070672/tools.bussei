<script setup>
import {ref,computed,shallowRef,watch,onBeforeUnmount,onMounted} from 'vue'
import LabPanel from './LabPanel.vue'
import {standard,mesh} from './magnetics.mjs'
import {evaluate,csv} from './analysis.mjs'
const p=ref({...standard}),frames=shallowRef([]),idx=ref(0),busy=ref(false),error=ref(''),canvas=ref()
function resolution(n){
 p.value.n=n
 if(!grid.value.error&&p.value.dt>grid.value.limit)p.value.dt=Math.floor(grid.value.limit*1e5)/1e5
}
let worker
const axes=['x','y','z'],fmt=v=>Number(v.toPrecision(5))
const fields=[['lx','幅 x (nm)'],['ly','高さ y (nm)'],['t','膜厚 (nm)'],['ms','飽和磁化 (kA/m)'],['A','交換定数 (pJ/m)'],['K','一軸異方性 (kJ/m³)'],['alpha','減衰定数 α'],['hx','μ₀Hₓ (mT)'],['hy','μ₀Hᵧ (mT)'],['hz','μ₀H𝓏 (mT)'],['dt','時間刻み (ps)'],['steps','ステップ数 (最大3000)']]
const grid=computed(()=>evaluate(()=>{
 const g=mesh(p.value)
 return {...g,rows:[['計算セル',g.nx+' × '+g.ny+' × 1',''],['セル寸法',fmt(g.dx)+' × '+fmt(g.dy)+' × '+p.value.t,'nm'],['交換長',g.ell,'nm']]}
}))
const current=computed(()=>frames.value[idx.value])
function stop(){worker?.terminate();worker=null;busy.value=false}
function clear(){stop();idx.value=0;frames.value=[];error.value=''}
watch(p,clear,{deep:true,flush:'sync'})
onBeforeUnmount(stop)
function run(){
 clear()
 if(grid.value.error)return
 const m=grid.value.initial,avg=[0,0,0]
 m.forEach((x,i)=>avg[i%3]+=x/(m.length/3))
 frames.value=[{m,step:0,time:0,avg,E:null}]
 busy.value=true
 const w=new Worker(new URL('./magnet.worker.mjs',import.meta.url),{type:'module'})
 worker=w
 w.onmessage=({data})=>{
  if(w!==worker)return
  if(data.error){error.value=data.error;stop();return}
  if(!data.step){frames.value=[data];return}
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
 const k=660/Math.max(p.value.lx,p.value.ly),len=.36*k*Math.min(g.dx,g.dy)
 c.width=Math.round(k*p.value.lx);c.height=Math.round(k*p.value.ly)
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,z=m[3*a+2]
  ctx.fillStyle='hsl('+(z>0?12:215)+' 80% '+(95-55*Math.abs(z))+'%)'
  ctx.fillRect(u-k*g.dx/2,v-k*g.dy/2,k*g.dx+.3,k*g.dy+.3)
 })
 g.cells.forEach(({x,y},a)=>{
  const u=c.width/2+x*k,v=c.height/2-y*k,dx=m[3*a]*len,dy=-m[3*a+1]*len
  ctx.strokeStyle=Math.abs(m[3*a+2])>.78?'white':'#132740';ctx.lineWidth=Math.max(1.5,.13*len)
  ctx.beginPath();ctx.moveTo(u-dx,v-dy);ctx.lineTo(u+dx,v+dy)
  for(const s of [-1,1]){ctx.moveTo(u+dx,v+dy);ctx.lineTo(u+.35*dx+s*.47*dy,v+.35*dy-s*.47*dx)}
  ctx.stroke()
 })
}
watch([grid,current,canvas],draw,{flush:'post'})
onMounted(draw)
function output(series){
 const conditions=Object.keys(standard),params=conditions.map(k=>p.value[k])
 const data=series?[['time_ps','mx','my','mz','energy_J_m3'],...frames.value.map(r=>[r.time,...r.avg,r.E])]:
 [['time_ps','x_nm','y_nm','mx','my','mz'],...grid.value.cells.map(({x,y},i)=>[current.value.time,x,y,...current.value.m.slice(3*i,3*i+3)])]
 csv(series?'trajectory':'magnetization',data.map((r,i)=>[...r,...(i?params:conditions)]))
}
function png(){const a=document.createElement('a');a.download='magnetization.png';a.href=canvas.value.toDataURL();a.click()}
</script>
<template>
 <LabPanel label="薄膜の計算条件" :result="grid" @reset="p={...standard}">
  <template #input>
   <div class="fields">
    <div class="wide">
     <label>計算格子（長辺の分割数）</label>
     <div class="switch"><button v-for="n in [32,64]" :key="n" :aria-pressed="p.n===n" @click="resolution(n)">最大 {{n}} × {{n}}</button></div>
     <p class="hint">縦横比に応じて短辺を分割します。ボタン選択時に必要なら時間刻みを短くします。</p>
    </div>
    <label>平面形状<select v-model="p.shape"><option value="box">長方形</option><option value="ellipse">楕円・円</option><option value="ring">リング</option></select></label>
    <label>初期磁化<select v-model="p.start"><option value="random">ランダム</option><option value="uniform">一様（+x）</option><option value="vortex">渦</option><option value="wall">180° 磁壁</option></select></label>
    <label v-for="[key,title] in fields" :key="key">{{title}}<input v-model.number="p[key]" type="number" step="any"></label>
    <label>長辺分割数（8～64）<input type="number" v-model.number="p.n" min="8" max="64"></label>
    <label>容易軸<select v-model="p.axis"><option v-for="a in axes" :key="a">{{a}}</option></select></label>
    <div v-if="p.start==='random'" class="wide seed">
     <label>シード値（3次元のランダム配向）<input type="number" min="0" max="4294967295" v-model.number="p.seed"></label>
     <button class="sample" @click="p.seed=(p.seed+1)>>>0">別の初期配置</button>
    </div>
   </div>
   <p class="hint">円は幅と高さを同じにします。リングの内径は外径の半分です。条件を変えると前の結果は消えます。</p>
   <p class="hint">初期値はパーマロイ（Ni–Fe系）を想定した軟磁性薄膜です。α = 0.25 は緩和を速めるための設定です。</p>
   <button class="sample" @click="p={...standard}">楕円のランダム磁化と y 方向 2 T</button><br>
   <button class="sample" @click="p={...standard,start:'vortex'}">楕円の渦と y 方向 2 T</button><br>
   <button class="sample" @click="p={...standard,shape:'ellipse',lx:96,ly:96,start:'vortex',hy:0,hx:25}">円盤の渦と横磁場の例を使う</button>
  </template>
  <template #output>
   <p v-if="Math.max(grid.dx,grid.dy,p.t)>grid.ell" class="warn">セル寸法が交換長を超えています。分割数を増やすか、寸法を見直してください。</p>
   <div class="run">
    <button v-if="busy" @click="stop">停止</button>
    <button v-else @click="run" :disabled="p.dt>grid.limit">計算開始</button>
    <span>{{current?fmt(current.time):0}} / {{fmt(p.steps*p.dt)}} ps</span>
   </div>
   <button v-if="p.dt>grid.limit" class="sample" @click="p.dt=Math.floor(grid.limit*1e5)/1e5">刻みが大きすぎます。{{Math.floor(grid.limit*1e5)/1e5}} ps に調整</button>
   <p v-if="error" role="alert">{{error}}</p>
   <canvas ref="canvas" aria-label="面内磁化の矢印と面外磁化の色分布"/>
   <div class="legend"><span>−z</span><i/><span>+z</span>　右 +x ／ 上 +y</div>
   <template v-if="current">
    <input v-model.number="idx" type="range" min="0" :max="frames.length-1" aria-label="表示時刻" :disabled="busy">
    <p>平均磁化 / Mₛ　{{current.avg.map(fmt).join(' , ')}}</p>
    <p v-if="current.E!=null">エネルギー密度　{{fmt(current.E/1000)}} kJ/m³</p>
    <svg v-if="frames.length>1" viewBox="0 0 420 137" aria-label="規格化平均磁化の時間変化">
     <path d="M32 12V116H408 M32 64H408" stroke="currentColor" opacity=".35" fill="none"/>
     <text x="5" y="17">+1</text><text x="5" y="116">−1</text>
     <polyline v-for="(color,i) in ['#009988','#cf6735','#9882eb']" :key="i" :stroke="color" stroke-width="2" fill="none" :points="frames.map(r=>(32+376*r.step/p.steps)+','+(64-52*r.avg[i])).join(' ')"/>
     <path :d="'M'+(32+376*current.step/p.steps)+' 12v104'" stroke="currentColor" stroke-dasharray="3 2"/>
     <text x="32" y="135">0</text><text x="408" y="135" text-anchor="end">{{fmt(p.steps*p.dt)}} ps</text>
    </svg>
    <p class="legend"><b style="color:#009988">mₓ</b><b style="color:#cf6735">mᵧ</b><b style="color:#9882eb">m𝓏</b></p>
    <div class="run"><button @click="output(false)">磁化分布CSV</button><button @click="output(true)">時系列CSV</button><button @click="png">PNG</button></div>
   </template>
  </template>
  <slot/>
 </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.seed{display:flex;align-items:end;flex-wrap:wrap;gap:8px}.seed label{flex:1 1 160px}.seed button{min-height:42px;margin:0}.fields label{min-width:0}.fields input,.fields select{width:100%}
canvas{display:block;max-width:100%;margin:20px auto 10px;max-height:420px;object-fit:contain}
.legend,.run{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:10px;font-size:14px}
.legend i{width:90px;height:10px;background:linear-gradient(90deg,#145cb8,#f7f7f7,#ba3814)}
.run{margin:16px 0}.run button{background:var(--accent);color:var(--vp-c-bg);padding:8px 12px;font-weight:650;border-radius:8px}
.sample,.warn{color:var(--accent);margin-top:14px;font-size:14px}
svg{width:100%;fill:currentColor;font-size:13px}input[type=range]{width:100%;margin:14px auto}
</style>
