<script setup>
import {ref,computed,shallowRef,onUnmounted,watch} from 'vue'
import {analyze,cellAt,displacement,examples,demo,parse} from './trajectory.mjs'
import {norm,rotate,sub} from './polytope.mjs'

const frames=shallowRef([]),source=ref(''),issue=ref(''),playing=ref(false),text=ref('')
const f=ref({})
let timer,drag
function stop(){clearInterval(timer);playing.value=false}
onUnmounted(stop)
function play(){
 if(playing.value)return stop()
 playing.value=true
 timer=setInterval(()=>{f.value.t=(f.value.t+1)%frames.value.length},145)
}
function use(input,name,cut){
 stop()
 try{
  const parsed=parse(input)
  const L=parsed[0].L
  if(L&&cut>=Math.min(...L)/2)cut=Number((.49*Math.min(...L)).toPrecision(4))
  frames.value=parsed
  source.value=name;issue.value=''
  f.value={cut,t:0,index:0,az:28,el:22,mode:'局所構造',a:'',b:'',box:'',radius:1,near:false}
  text.value=''
 }catch(e){issue.value=e.message}
}
function load(i){use(demo(i),examples[i][0],examples[i][1])}
load(0)
function inspect(data){
 stop()
 frames.value=data.frames;issue.value='';source.value=data.source||'MD'
 f.value={...f.value,cut:data.cut,t:data.frames.length-1,index:0,a:'',b:'',box:''}
}
defineExpose({inspect,reset:()=>load(0),stop})
async function read(e){
 const file=e.target.files?.[0]
 if(!file)return
 e.target.value=''
 if(file.size>32*1024*1024){issue.value='ファイルは32 MB以内にしてください。';return}
 try{use(await file.text(),file.name,3.1)}catch{issue.value='ファイルを読み込めませんでした。'}
}
const frame=computed(()=>frames.value[f.value.t])
const elements=computed(()=>[...new Set(frames.value[0].atoms.map(x=>x.el))])
const box=computed(()=>frames.value[0].L||(!f.value.box.trim()?null:f.value.box.trim().split(/[,\s]+/).map(Number)))
const valid=computed(()=>!box.value||box.value.length===3&&box.value.every(x=>x>0&&Number.isFinite(x)))
const stats=computed(()=>{
 try{
  if(!valid.value)throw Error('セルの3辺を正の数で入力してください。')
  const {cut,a,b}=f.value
  return analyze(frame.value.atoms,box.value,cut,a,b)
 }catch(e){return {error:e.message}}
})
watch(stats,v=>{if(v.error)stop()})
const motion=computed(()=>valid.value?displacement(frames.value,box.value):[])
const colors={FCC:'#3dc398',BCC:'#719fff',HCP:'#f88361',ICO:'#f1c24b',Other:'#9a9fab'}
const counts=computed(()=>stats.value.labels.reduce((a,k)=>{a[k]++;return a},Object.fromEntries(Object.keys(colors).map(k=>[k,0]))))
const solid=computed(()=>stats.value.error?null:cellAt(frame.value.atoms,box.value,f.value.index))
const shape=computed(()=>{
 const c=solid.value
 if(!c)return []
 const s=74/Math.max(...c.vertices.map(norm))
 return c.faces.map(face=>{
  const a=face.map(v=>rotate(v,f.value.az,f.value.el))
  return {depth:a.reduce((t,p)=>t+p[2],0)/a.length,xy:a.map(([x,y])=>[x*s,y*s].join(',')).join(' ')}
 }).sort((a,b)=>a.depth-b.depth)
})
const cloud=computed(()=>{
 const L=box.value
 const xyz=frame.value.atoms.map(({r})=>L?r.map((v,i)=>v-L[i]*Math.floor(v/L[i])):r)
 const lo=[0,1,2].map(i=>L?0:Math.min(...xyz.map(r=>r[i])))
 const hi=[0,1,2].map(i=>L?L[i]:Math.max(...xyz.map(r=>r[i])))
 const mid=lo.map((v,i)=>(v+hi[i])/2)
 const scale=466/(norm(sub(hi,lo))||1)
 return {xyz,lo,hi,mid,scale}
})
const view=computed(()=>{
 const {t,az,el,index,mode,near}=f.value,{xyz,lo,hi,mid,scale}=cloud.value
 const {adj,coord,labels}=stats.value
 const project=p=>rotate(sub(p,mid),az,el).map((v,i)=>v*scale+[290,248,0][i])
 const corners=Array.from({length:8},(_,j)=>project(lo.map((v,i)=>j&(1<<i)?hi[i]:v)))
 const edges=corners.flatMap(([x,y],j)=>[1,2,4].filter(k=>!(j&k)).map(k=>[x,y,...corners[j+k]]))
 const top=Math.max(1e-10,...motion.value[t].sq)
 const atoms=xyz.map((p,i)=>{
  const [x,y,z]=project(p),el=frame.value.atoms[i].el
  const color=mode==='局所構造'?colors[labels[i]]:mode==='元素'?'hsl('+137*elements.value.indexOf(el)+' 75% 62%)':mode==='配位数'?'hsl('+coord[i]*39+' 74% 60%)':'hsl('+220*(1-Math.sqrt(motion.value[t].sq[i]/top))+' 85% 65%)'
  return {i,x,y,z,color,el,dim:near&&i!==index&&!adj[index].has(i)}
 }).sort((u,v)=>u.z-v.z)
 return {atoms,edges,r:f.value.radius*Math.min(20,60/Math.cbrt(atoms.length))}
})
function grab(e){drag={x:e.clientX,y:e.clientY,az:f.value.az,el:f.value.el};e.currentTarget.setPointerCapture(e.pointerId)}
function move(e){
 if(!drag)return
 f.value.az=drag.az+(e.clientX-drag.x)*.55
 f.value.el=drag.el-(e.clientY-drag.y)*.55
}
function release(e){
 if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5){
  const hit=document.elementFromPoint(e.clientX,e.clientY)?.getAttribute('data-i')
  if(hit!=null)f.value.index=Number(hit)
 }
 drag=null
}
function plot(rows){
 const high=Math.max(...rows.map(r=>r[1]))||1
 return {high,end:rows.at(-1)[0],line:rows.map((r,i)=>[58+i*480/Math.max(rows.length-1,1),150-r[1]*130/high].join(',')).join(' ')}
}
const charts=computed(()=>[
 {...plot(stats.value.rdf),title:box.value?'動径分布関数 g(r)':'距離別の原子対数',unit:'距離 (Å)'},
 {...plot(motion.value.map((m,t)=>[t,m.msd])),title:'平均二乗変位 (Å²)',unit:'フレーム'}
])
function save(name,rows){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([typeof rows==='string'?rows:rows.map(r=>r.join(',')).join('\n')],{type:'text/plain'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function atomsCSV(){
 const {t}=f.value
 save('atoms.csv',[['step','id','species','x_A','y_A','z_A','coordination','CNA','displacement_A'],...frame.value.atoms.map(({key,el,r},i)=>[frame.value.step,key,el,...r,stats.value.coord[i],stats.value.labels[i],Math.sqrt(motion.value[t].sq[i])])])
}
</script>
<template>
 <div class="trajectory">
   <div class="workbench">
    <section class="editor">
     <h2>構造の例</h2>
     <div class="pills"><button v-for="([name],i) in examples" :key="name" :aria-pressed="source===name" @click="load(i)">{{name}}</button></div>
     <p>理想結晶に微小な変位を加えた例です。<button v-if="examples.some(a=>a[0]===source)" class="link" @click="save('examples.xyz',examples.map((a,i)=>source===a[0]?demo(i):'').join('')||demo(0))">例をXYZで保存</button></p>
     <h2>手元のデータ</h2>
     <label>XYZ / 拡張XYZ / LAMMPS dump<input type="file" @change="read"></label>
     <details><summary>座標を貼り付ける</summary><textarea v-model="text" rows="4" placeholder="XYZ または dump"></textarea><button class="action" @click="use(text,'貼り付け',3.1)">読み込む</button></details>
     <p v-if="issue" role="alert">{{issue}} 直前のデータを表示しています。</p>
     <p class="name">{{source}}　{{frame.atoms.length}} 原子・{{frames.length}} フレーム</p>
     <label v-if="!frame.L">周期セルの3辺 (Å)　空欄で非周期<input v-model="f.box" placeholder="12 12 12"></label>
     <p v-if="box&&valid">周期境界　{{box.map(x=>+x.toFixed(3)).join(' × ')}} Å</p>
     <label>近接原子のカットオフ (Å)<input type="number" v-model.number="f.cut" min="0" step="any"></label>
     <p v-if="frame.L&&Math.min(...frame.L)<=6.2" class="hint">小さな周期セルでは、近接距離を最短辺の半分未満に制限します。最近接原子が範囲外になる場合は、より大きなスーパーセルの軌跡を使ってください。</p>
     <p v-if="stats.error" role="alert">{{stats.error}}</p>
     <template v-else>
      <div class="pair"><label>色分け<select v-model="f.mode"><option v-for="m in ['局所構造','元素','配位数','変位']" :key="m">{{m}}</option></select></label>
       <label>原子の表示倍率<input type="range" v-model.number="f.radius" min=".3" max="1.6" step=".05"></label></div>
      <label><input type="checkbox" v-model="f.near"> 選択原子と近接原子を強調</label>
      <button class="link" @click="atomsCSV">原子ごとの結果をCSVで保存</button>
     </template>
    </section>
    <section class="answers" v-if="!stats.error">
     <div class="bar"><h2>原子配置</h2><span>Step {{frame.step}}</span></div>
     <svg class="scene" viewBox="0 0 580 496" aria-label="回転可能な原子配置" @pointerdown="grab" @pointermove="move" @pointerup="release" @pointercancel="drag=null">
      <g v-if="box" stroke="#a9b9e4" stroke-width="1.4" opacity=".65"><line v-for="([x,y,u,v],j) in view.edges" :key="j" :x1="x" :y1="y" :x2="u" :y2="v"/></g>
      <circle v-for="p in view.atoms" :data-i="p.i" :key="p.i" :cx="p.x" :cy="p.y" :r="view.r" :fill="p.color" :opacity="p.dim ? .09 : 1" :stroke="f.index===p.i?'#fff':'#142031'" :stroke-width="f.index===p.i?4:1"><title>{{p.el}} #{{frame.atoms[p.i].key}} · {{stats.labels[p.i]}} · 配位数 {{stats.coord[p.i]}}</title></circle>
     </svg>
     <div class="player"><button @click="play" :disabled="frames.length<2">{{playing?'停止':'再生'}}</button><input type="range" aria-label="フレーム" min="0" :max="frames.length-1" v-model.number="f.t"><span>{{f.t+1}} / {{frames.length}}</span></div>
     <div class="legend" v-if="f.mode==='局所構造'"><span v-for="(n,key) in counts" :key="key"><i :style="{background:colors[key]}"></i>{{key}} {{n}}</span></div>
     <p v-else-if="f.mode==='変位'">青から赤へ、変位 0 ～ {{Math.sqrt(Math.max(...motion[f.t].sq)).toPrecision(3)}} Å</p>
     <p>ドラッグで回転、タップで原子を選択。# は原子IDです。</p>
     <div class="atom"><div>
      <label>選択（表示順）<select v-model.number="f.index"><option v-for="(a,i) in frame.atoms" :value="i" :key="a.key">{{i+1}}　{{a.el}} #{{a.key}}</option></select></label>
      <b>{{stats.labels[f.index]}}　配位数 {{stats.coord[f.index]}}</b>
      <p>変位 {{Math.sqrt(motion[f.t].sq[f.index]).toPrecision(4)}} Å</p>
     </div>
     <svg v-if="solid" viewBox="-85 -85 170 170" aria-label="選択原子のボロノイ多面体"><polygon v-for="(face,j) in shape" :key="j" :points="face.xy" fill="#8373df" stroke="#958aff" :fill-opacity="face.depth>0 ? .68 : .12"/></svg></div>
     <h2>ボロノイ多面体</h2>
     <template v-if="solid"><p>体積 {{solid.volume.toFixed(4)}} Å³　表面積 {{solid.area.toFixed(3)}} Å²</p>
     <div class="legend"><span v-for="(n,k) in solid.counts" :key="k">{{k}}角形 × {{n}}</span></div></template>
     <p v-else>非周期系の外側に開いた、または十分に閉じない領域です。</p>
    </section>
   </div>
   <div v-if="!stats.error" class="plots">
    <section v-for="(g,j) in charts" :key="j">
     <h2>{{g.title}}</h2>
     <div v-if="!j" class="pair"><label v-for="k in ['a','b']" :key="k">元素 {{k.toUpperCase()}}<select v-model="f[k]"><option value="">すべて</option><option v-for="el in elements" :key="el">{{el}}</option></select></label></div>
     <p v-else>初期配置からの変位を全原子で平均。選択中のフレームは {{motion[f.t].msd.toPrecision(4)}} Å² です。</p>
     <p v-if="!j&&!stats.pairs">該当する原子対はありません。</p>
     <svg v-else viewBox="0 0 570 205">
      <path d="M58 19V150H536" fill="none" stroke="currentColor"/>
      <polyline :points="g.line" stroke="var(--accent)" stroke-width="2.5" fill="none"/>
      <circle v-if="j" :cx="58+480*f.t/Math.max(1,frames.length-1)" :cy="150-130*motion[f.t].msd/g.high" r="5" fill="#e7823c"/>
      <g fill="currentColor" text-anchor="middle" font-size="18"><text x="62" y="15">{{+g.high.toPrecision(3)}}</text><text x="58" y="175">{{j?0:+stats.rdf[0][0].toPrecision(2)}}</text><text x="525" y="175">{{+g.end.toPrecision(4)}}</text><text x="290" y="190">{{g.unit}}</text></g>
     </svg>
     <button v-if="!j" class="link" :disabled="!stats.pairs" @click="save('pairs.csv',[['r_A',box?'g_r':'pairs'],...stats.rdf])">距離分布をCSVで保存</button>
     <button v-else class="link" @click="save('msd.csv',[['step','MSD_A2'],...motion.map(m=>[m.step,m.msd])])">MSDをCSVで保存</button>
    </section>
   </div>
   <div class="vp-doc notes"><slot/></div>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
h2{font-size:19px;font-weight:650}p,label,details{display:block;margin-block:12px;font-size:14px;line-height:1.75}
summary{cursor:pointer}.name{font-weight:700;overflow-wrap:anywhere}input,select,textarea{margin-top:5px;min-width:0;max-width:100%}textarea{width:100%;border:1px solid var(--line)}input[type=checkbox]{width:auto;height:auto}input[type=range]{padding:0;accent-color:var(--accent);height:28px}
.link,[role=alert]{color:var(--accent);font-size:14px}.pills,.legend,.player{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px;margin-top:12px}
.pills button,.player button{padding:7px 12px;border-radius:7px;background:var(--vp-c-bg-soft);border:1px solid var(--line)}
.pills [aria-pressed=true]{color:var(--accent);border-color:currentColor}
.player input{flex:1}.scene{background:#131d30;cursor:grab;border-radius:14px;touch-action:none;user-select:none;max-height:485px}svg{width:100%;display:block}
.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
.atom,.pair,.plots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:center}.atom svg{max-height:165px}
.plots{align-items:stretch;margin:25px 0}.plots section{padding:22px;border:1px solid var(--line);border-radius:14px;min-width:0}
@media(max-width:760px){.plots{grid-template-columns:1fr}.plots section{padding:14px}.legend{font-size:12px}}
</style>
