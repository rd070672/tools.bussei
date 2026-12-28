<script setup>
import ResultViews from './ResultViews.vue'
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect} from 'vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import SimulationFiles from './SimulationFiles.vue'
import {file,jsonFile,canvasPng,plotFile} from './simulation-files.mjs'
import {defaults, geometry, measure, targetTime, fraction} from './nano.mjs'
import {paint, labels, npy, range} from './nano-image.mjs'
import {report, summary} from './nano-report.mjs'

const p=ref({...defaults}), model=shallowRef(null), canvas=ref(null)
const busy=ref(true), error=ref(''), playing=ref(false), progress=ref(1), duration=ref(6)
const initialGoal=20
const placement=ref(null)
const stop=ref('fraction'), goal=ref(initialGoal), seconds=ref(8)
const view=ref('id'), markers=ref('off'), edges=ref(true), selected=ref(0), series=ref('d')
const nano=computed(()=>p.value.mode==='nano')
const round=computed(()=>['circle','ellipse'].includes(p.value.shape))
const square=computed(()=>['square','circle'].includes(p.value.shape))
const views={id:'結晶粒',phase:'相分布',gray:'グレースケール',angle:'面内方位',d:'円相当径',v:'成長速度',birth:'核生成時刻',edges:'粒界'}
const units={d:'nm',v:'nm/s',birth:'s'}
const fmt=n=>Number(n.toPrecision(4)).toString()
const pct=n=>(100*n/model.value.area).toFixed(2)+'%'
const valid=computed(()=>!nano.value||(stop.value==='fraction'
  ?Number.isFinite(goal.value)&&goal.value>=0&&goal.value<=100
  :Number.isFinite(seconds.value)&&seconds.value>=0&&seconds.value<=1e10))
const limit=computed(()=>{
  const m=model.value
  if(!m||!valid.value)return 0
  if(!nano.value)return m.end
  return stop.value==='fraction'?targetTime(m,goal.value):Math.min(seconds.value,m.end)
})
const time=computed(()=>progress.value===0||limit.value<0?-1:progress.value*limit.value)
function pickTime(e){
 const m=timePlot.value.getScreenCTM()
 if(!m||limit.value<=0)return
 const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()).x
 pause()
 progress.value=Math.max(0,Math.min(1,(x-41)/309*model.value.end/limit.value))
}
const stats=computed(()=>model.value&&valid.value?measure(model.value,time.value):null)
const probe=computed(()=>stats.value?.grains.find(s=>s.id===selected.value))
const scale=computed(()=>{
  const w=model.value.g.w
  const base=10**Math.floor(Math.log10(w*.23))
  return [5,2,1].find(n=>n*base<=w*.23)*base
})

let worker,timer,animation
function pause(){
  playing.value=false
  cancelAnimationFrame(animation)
}
function replay(){
  if(playing.value){pause();return}
  if(progress.value>=1)progress.value=0
  playing.value=true
  const start=performance.now()-progress.value*duration.value*1000
  function tick(now){
    progress.value=Math.min(1,Math.max(0,(now-start)/(duration.value*1000)))
    if(progress.value===1)playing.value=false
    else animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
}
function cancel(){
  clearTimeout(timer)
  worker?.terminate()
  worker=null
  busy.value=false
}
function schedule(){
  pause();cancel()
  selected.value=0;progress.value=1;error.value='';model.value=null
  const config={...p.value}
  try{geometry(config)}catch(e){error.value=e.message;return}
  busy.value=true
  timer=setTimeout(()=>{
    try{
      worker=new Worker(new URL('./nano.worker.mjs',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>{
        cancel()
        if(data.error)error.value=data.error
        else model.value=data
      }
      worker.onerror=()=>{cancel();error.value='計算を実行できません。再読み込みするか解像度を下げてください。'}
      worker.postMessage(config)
    }catch(e){cancel();error.value=e.message}
  },180)
}
function reset(){
  placement.value.open=false
  p.value={...defaults};goal.value=initialGoal;stop.value='fraction';seconds.value=8
  view.value='id';markers.value='off';edges.value=true;series.value='d';duration.value=6
}
onMounted(schedule)
onBeforeUnmount(()=>{pause();cancel()})
watch(p,schedule,{deep:true})
watch([goal,stop,seconds],()=>{pause();progress.value=1})
watch(nano,()=>{series.value='d';view.value='id'})
watchEffect(()=>{
  if(stats.value&&canvas.value)paint(canvas.value,model.value,time.value,stats.value,view.value,markers.value,edges.value||view.value==='edges')
},{flush:'post'})
function inspect(event){
  const r=canvas.value.getBoundingClientRect(),m=model.value
  const x=Math.floor((event.clientX-r.left)*m.g.nx/r.width),y=Math.floor((event.clientY-r.top)*m.g.ny/r.height)
  const i=x+y*m.g.nx
  selected.value=m.arrival[i]<=time.value?m.owner[i]:0
}
const histogram=computed(()=>{
  const grains=stats.value.grains, key=series.value
  const max=range(grains,key)||1,bins=Array(14).fill(0)
  for(const s of grains)bins[Math.min(13,Math.floor(s[key]/max*14))]++
  return {bins,max,peak:Math.max(1,...bins)}
})
const curve=computed(()=>{
  const m=model.value
  return Array.from({length:101},(_,i)=>{
    const t=i*m.end/100
    return [t,fraction(m,t)]
  })
})
const name=computed(()=>'nano-'+p.value.mode+'-'+p.value.seed+'-'+fmt(Math.max(0,time.value)))
function imageCanvas(kind){
  let el=canvas.value
  if(kind==='report'){
    el=document.createElement('canvas')
    report(el,canvas.value,model.value,time.value,stats.value,{
      histogram:histogram.value,curve:curve.value,view:view.value,series:series.value,views,units,
      edges:edges.value,scale:scale.value,fmt,translate:window.busseiEnglish||((text)=>text)
    })
  }else if(kind==='core'){
    el=document.createElement('canvas')
    paint(el,model.value,time.value,stats.value,'binary','off',true)
  }
  return el
}
function settings(){
  const g=model.value.g
  return {...p.value,height:g.h,boundary:round.value?'open':p.value.boundary,stop:nano.value?stop.value:'fraction',
    goal:nano.value?goal.value:100,seconds:seconds.value,frame_s:Math.max(0,time.value),fraction:stats.value.filled/model.value.area,
    pixel_nm:[g.dx,g.dy],view:view.value,markers:markers.value,edges:edges.value}
 }
const histPlot=ref(null),timePlot=ref(null)
const files=computed(()=>{
 const base=name.value,g=model.value.g,h=histogram.value
 const label={d:'円相当径',v:'成長速度',birth:'核生成時刻'}[series.value]+' ('+units[series.value]+')'
 return [
  file(base+'-report.png','結果を保存 PNG',()=>canvasPng(imageCanvas('report'))),
  file(base+'.png','組織像 PNG',()=>canvasPng(canvas.value)),
  file(base+'-summary.csv','集計 CSV',()=>{
   const row=summary(model.value,time.value,stats.value)
   return [Object.keys(row),Object.values(row)]
  }),
  file(base+'-core.png','粒内の二値画像 PNG',()=>canvasPng(imageCanvas('core'))),
  file(base+'.csv','結晶粒 CSV',()=>[['id','x_nm','y_nm','area_nm2','core_nm2','diameter_nm','angle_deg','speed_nm_s','birth_s'],
   ...stats.value.grains.map(s=>[s.id,(s.x+.5)*g.dx,(s.y+.5)*g.dy,s.area,s.core,s.d,s.angle,s.v,s.birth])]),
  file(base+'-history.csv','時系列 CSV',()=>[['time_s','transformed_percent'],...curve.value.map(([t,f])=>[t,100*f])]),
  plotFile('history.png','時系列 PNG',()=>timePlot.value,'面積率の時間変化'),
  file('histogram.csv','粒度分布 CSV',()=>[[label+' 下限',label+' 上限','count'],...Array.from(h.bins,(n,i)=>[h.max*i/h.bins.length,h.max*(i+1)/h.bins.length,n])]),
  plotFile('histogram.png','粒度分布 PNG',()=>histPlot.value,label),
  file(base+'.npy','粒番号マップ NPY',()=>npy(labels(model.value,time.value),g)),
  jsonFile(base+'.json','条件 JSON',settings)
 ]
})
</script>
<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <p class="tool-label">Tools</p><h1>核生成・結晶成長シミュレーション</h1>
    <p class="tool-desc">アモルファス中の核生成と結晶成長を追い、ボロノイ多結晶と粒径分布を比較します。</p>
  </div></header>
  <main class="tool-wrap tool-body">
    <ToolGuide @reset="reset"/>
    <div class="workbench">
      <section class="editor" data-conditions>
        <div class="modes">
          <label v-for="[id,title] in [['nano','アモルファス・ナノ結晶'],['voronoi','ボロノイ多結晶']]" :key="id" :class="{active:p.mode===id}">
            <input type="radio" name="nano-mode" v-model="p.mode" :value="id" :aria-label="title"><span>{{title}}</span>
          </label>
        </div>
        <div class="params">
        <div class="bar"><h2>計算領域と核配置</h2><button class="action" data-parameter @click="p.seed=Math.floor(Math.random()*4294967296)">配置を変える</button></div>
        <div class="grid">
          <label>平面形状<select v-model="p.shape">
            <option value="square">正方形</option><option value="rect">長方形</option><option value="circle">円形</option><option value="ellipse">楕円形</option>
          </select></label>
          <label>長辺の画素数<select v-model="p.resolution"><option v-for="n in [128,256,512,1024,2048]" :key="n" :value="n">{{n}}</option></select></label>
          <label>横幅 (nm)<input type="number" min="1" max="100000" v-model.number="p.width"></label>
          <label>縦幅 (nm)<input v-if="square" type="number" disabled :value="p.width"><input v-else type="number" min="1" max="100000" v-model.number="p.height"></label>
          <label>核数<input type="number" min="1" max="10000" v-model.number="p.count"></label>
          <label>乱数シード<input type="number" min="0" max="4294967295" v-model.number="p.seed"></label>
          <label>境界条件<select v-if="!round" v-model="p.boundary"><option value="xy">縦横とも周期</option><option value="x">横方向のみ周期</option><option value="open">非周期</option></select><select v-else disabled><option>非周期</option></select></label>
          <label>粒界幅 (nm)<input type="number" min="0" step="0.1" v-model.number="p.band"></label>
        </div>
        <template v-if="nano">
        <h2>結晶成長</h2>
          <div class="grid">
            <label>平均速度 (nm/s)<input type="number" min="0.0001" step="0.0001" v-model.number="p.rate"></label>
            <label>速度分布<select v-model="p.distribution"><option value="fixed">一定</option><option value="log">対数正規分布</option><option value="normal">正規分布（正値）</option><option value="uniform">一様分布</option><option value="two">二峰性分布</option></select></label>
            <label v-if="p.distribution!=='fixed'">変動係数 (%)<input type="number" min="0" :max="p.distribution==='uniform'?57:p.distribution==='two'?99:100" v-model.number="p.cv"></label>
            <label>初期核半径 (nm)<input type="number" min="0" step=".1" v-model.number="p.radius"></label>
            <label>核生成<select v-model="p.birth"><option value="all">同時核生成</option><option value="continuous">連続核生成</option></select></label>
            <label v-if="p.birth==='continuous'">核生成期間 (s)<input type="number" min="0" step=".1" v-model.number="p.duration"></label>
            <label>成長形状<select v-model="p.habit"><option value="circle">円形</option><option value="ellipse">楕円形</option><option value="four">四回対称</option><option value="six">六回対称</option></select></label>
            <label v-if="p.habit==='ellipse'">長短軸比<input type="number" min="1" max="20" step=".1" v-model.number="p.ratio"></label>
            <label v-if="['four','six'].includes(p.habit)">異方性 (%)<input type="number" min="0" max="40" v-model.number="p.amplitude"></label>
            <label>停止条件<select v-model="stop"><option value="fraction">結晶化率</option><option value="time">時刻</option></select></label>
            <label v-if="stop==='fraction'">目標結晶化率 (%)<input type="number" min="0" max="100" step="0.1" v-model.number="goal"></label>
            <label v-else>停止時刻 (s)<input type="number" min="0" step=".1" v-model.number="seconds"></label>
          </div>
          <input v-if="stop==='fraction'" type="range" min="0" max="100" step=".1" v-model.number="goal" aria-label="目標結晶化率を調整">
        </template>
        <p v-else class="hint">全母点から同時に等速で成長させ、最も近い母点で領域を分けます。再生時の速度は 1 nm/s とします。</p>
        <details ref="placement" class="condition-fold"><summary>配置の調整・結晶方位<small>最小距離 {{p.spacing}} nm · Lloyd 緩和 {{p.relax}} 回</small></summary>
          <div class="grid">
            <label>初期最小距離 (nm)<input type="number" min="0" step=".1" v-model.number="p.spacing"></label>
            <label>Lloyd 緩和 (回)<input type="number" min="0" max="50" v-model.number="p.relax"></label>
            <label>面内方位<select v-model="p.alignment"><option value="random">ランダム</option><option value="fixed">一方向</option><option value="texture">正規分布</option></select></label>
            <label v-if="p.alignment!=='random'">基準方位 (°)<input type="number" min="0" max="360" v-model.number="p.direction"></label>
            <label v-if="p.alignment==='texture'">方位の標準偏差 (°)<input type="number" min="0" max="180" v-model.number="p.spread"></label>
          </div>
          <p class="hint">緩和を繰り返すと母点が各領域の重心に近づきます。最小距離は緩和前に適用します。</p>
        </details>
        <p v-if="error||!valid" class="problem" role="alert">{{error||'停止条件の範囲を確認してください。'}}</p>
        </div>
      </section>
      <section class="answers">
        <div class="bar">
          <h2>組織像</h2>
          <select v-model="view" aria-label="表示モード">
            <option v-for="(title,key) in views" :key="key" :value="key">{{title}}</option>
          </select>
        </div>
        <div v-if="!stats" class="pending" role="status">
          <template v-if="busy">組織を計算中… <button class="action" @click="cancel();error='計算を中止しました。'">中止</button></template>
          <template v-else>{{error||'停止条件の範囲を確認してください。'}}<button v-if="error" class="action" @click="schedule">再計算</button></template>
        </div>
        <template v-else>
          <div class="stage">
            <div class="section-map" :style="{width:Math.min(100,100*model.g.w/model.g.h)+'%',maxWidth:520*Math.min(1,model.g.w/model.g.h)+'px'}">
              <canvas ref="canvas" aria-label="二次元の結晶粒分布" @click="inspect"></canvas>
              <div class="ruler" :style="{width:100*scale/model.g.w+'%'}">{{fmt(scale)}} nm</div>
            </div>
          </div>
          <div class="legend">
            <template v-if="units[view]||view==='angle'">0 <i :class="view==='angle'?'wheel':'gradient'"></i> {{view==='angle'?'360°':fmt(range(stats.grains,view))+' '+units[view]}}</template>
            <template v-else-if="view==='phase'"><i class="core"></i>粒内 <i v-if="edges" class="band"></i><span v-if="edges">粒界</span><i class="matrix"></i>{{nano?'アモルファス':'未充填'}}</template>
            <template v-else>{{model.g.nx}} × {{model.g.ny}} px　{{fmt(model.g.dx)}} nm/px</template>
          </div>
          <div class="playback">
            <button class="run" :disabled="limit<0" @click="replay">{{playing?'一時停止':progress>=1?'最初から再生':'再生'}}</button>
            <input type="range" min="0" max="1" step=".001" aria-label="表示時刻" v-model.number="progress" @input="pause">
            <output>{{fmt(Math.max(0,time))}} s</output>
          </div>
          <div class="metrics">
            <div><span>{{nano?'結晶化率':'充填面積率'}}</span><b>{{pct(stats.filled)}}</b></div>
            <div><span>平均粒径</span><b>{{stats.count?fmt(stats.mean):'—'}} nm</b></div>
            <div><span>結晶粒数</span><b>{{stats.count}}</b></div>
          </div>
<details class="tool-fold frame-files" ><summary>表示中の結果を保存</summary>
          <h3 class="save-heading" id="frame-save">表示中の結果を保存</h3>
          <SimulationFiles :name="name" :items="files.slice(0,3)" single-only/>
</details>

          <p class="hint save-tip">結果画像にはスケールバー、計算条件、集計値とグラフが入ります。</p>
          <div class="options">
            <select v-model="markers" aria-label="核の表示"><option value="off">印なし</option><option value="dot">核の位置</option><option value="id">粒番号</option></select>
            <select v-model.number="duration" :disabled="playing" aria-label="再生速度"><option :value="12">0.5×</option><option :value="6">1×</option><option :value="3">2×</option></select>
            <label><input type="checkbox" v-model="edges" :disabled="view==='edges'">粒界を表示</label>
          </div>
          <p class="hint" v-if="probe">ID {{probe.id}}　{{fmt(probe.d)}} nm　{{fmt(probe.v)}} nm/s　{{fmt(probe.angle)}}°</p>
          <p class="hint" v-else>粒を選ぶと粒番号・円相当径・成長速度・面内方位が表示されます。</p>
          <p class="hint warn" v-if="p.band>0&&p.band<2*Math.max(model.g.dx,model.g.dy)">粒界幅が2画素未満です。粒界が消える場合は解像度を上げてください。</p>
        </template>
      </section>
    </div>
    <template v-if="stats">
      <section class="results">
        <div class="bar"><h2>組織の定量評価</h2>
          <span>{{nano?'残留アモルファス':'未充填'}} {{pct(model.area-stats.filled)}}　粒内 {{pct(stats.filled-stats.edges)}}　粒界 {{pct(stats.edges)}}</span>
        </div>
       <ResultViews v-slot="{view:chart}" :options="[['time',nano?'結晶化率の変化':'充填面積率の変化'],['dist','粒度分布']]">
        <div class="plots single-plot">
         <div v-show="chart==='dist'">
            <div class="bar">
              <h3>分布（粒数）</h3>
              <select v-model="series" aria-label="分布の横軸"><option value="d">円相当径</option><option v-if="nano" value="v">成長速度</option><option v-if="nano" value="birth">核生成時刻</option></select>
            </div>
            <svg ref="histPlot" viewBox="0 0 360 145" role="img" aria-label="結晶粒のヒストグラム">
              <path d="M38 12V118H350" stroke="currentColor" fill="none" opacity=".45"/>
              <text x="33" y="17" text-anchor="end">{{histogram.peak}}</text>
              <rect v-for="(n,i) in histogram.bins" :key="i" :x="40+i*22" :y="118-106*n/histogram.peak" width="20" :height="106*n/histogram.peak" rx="2" fill="var(--accent)">
                <title>{{fmt(histogram.max*i/14)}} – {{fmt(histogram.max*(i+1)/14)}} {{units[series]}} · {{n}}</title>
              </rect>
              <text x="36" y="139">0</text><text x="350" y="139" text-anchor="end">{{fmt(histogram.max)}} {{units[series]}}</text>
            </svg>
            <p><span>粒径</span> {{fmt(stats.min)}} – {{fmt(stats.max)}} nm　<span>標準偏差</span> {{fmt(stats.sd)}} nm　CV {{stats.mean?(100*stats.sd/stats.mean).toFixed(1):'—'}}%</p>
          </div>
         <div v-show="chart==='time'">
            <div class="bar"><h3>{{nano?'結晶化率の時間変化':'充填面積率の時間変化'}}</h3></div>
            <svg @click="pickTime" style="cursor:crosshair" ref="timePlot" viewBox="0 0 360 145" role="img" aria-label="面積率の時間変化">
              <path d="M41 12V118H350" stroke="currentColor" fill="none" opacity=".45"/>
              <text x="0" y="17">100%</text><text x="12" y="119">0%</text>
              <text x="38" y="139">0</text><text x="350" y="139" text-anchor="end">{{fmt(model.end)}} s</text>
              <polyline fill="none" stroke="var(--accent)" stroke-width="2.5" :points="curve.map((a,i)=>[41+i*3.09,118-a[1]*106].join(',')).join(' ')"/>
              <circle :cx="41+309*Math.max(0,time)/(model.end||1)" :cy="118-stats.filled/model.area*106" r="5" fill="var(--vp-c-text-1)" stroke="var(--vp-c-bg)"/>
            </svg>
           <p>{{fmt(Math.max(0,time))}} s · {{fmt(100*stats.filled/model.area)}} %　曲線は全領域の充填まで、選べる時刻は停止条件の範囲内です。</p>
          </div>
        </div>
       </ResultViews>
       <details class="tool-fold"><summary id="data-save">計算結果を保存<small>画像・粒度分布・時系列・粒番号・計算条件</small></summary>
        <p class="hint save-tip" id="format-guide">PNG は画像、CSV は表データ、NPY は粒番号の配列、JSON は計算条件です。</p>
        <SimulationFiles :name="name" :items="files" aria-labelledby="data-save" aria-describedby="format-guide"/>
       </details>
      </section>
    </template>
<details class="tool-fold notes"><summary>計算原理・適用範囲</summary>
    <div class="vp-doc"><slot/></div>
</details><ToolFooter/>
  </main>
</div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.workbench{align-items:start;overflow:visible}
.editor{padding:22px 24px}.answers{border-radius:0 14px 14px 0;padding:22px 28px;position:sticky;top:var(--tool-sticky-top)}
.modes,.grid,.plots{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
.modes{gap:4px;padding:4px;background:var(--vp-c-bg-soft);border-radius:12px;margin-bottom:22px;grid-template-columns:1.3fr 1fr}
.modes label{position:relative;display:grid;place-items:center;text-align:center;line-height:1.4;padding:10px 4px;cursor:pointer;border-radius:9px;margin:0}
.modes .active,.run,.exports button:hover{background:var(--accent);color:var(--vp-c-bg)}
.modes span{color:inherit;font:inherit;text-wrap:balance}
.modes input{position:absolute;opacity:0;width:100%;height:100%;cursor:pointer}
.modes label:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.grid{gap:8px 14px}.grid input,.grid select{margin-top:4px;height:39px}
input:disabled,select:disabled{color:var(--muted);background:var(--vp-c-bg-soft)}
.bar{margin-bottom:12px}.bar select,.options select{width:auto;height:36px;font-size:14px}
h2,h3{font-weight:650}h2{font-size:18px}.bar h2{font-size:18px}
.grid+h2,details{border-top:1px solid var(--line);padding-top:16px;margin:12px 0}
summary{font-size:15px;cursor:pointer;color:var(--accent);font-weight:600}details .grid{margin-top:14px}
.stage,.pending{display:grid;place-items:center;border-radius:10px;overflow:hidden}
.pending{background:#101928}
.pending{aspect-ratio:1;color:#fff;padding:20px;text-align:center}.pending button{background:white;color:#332962}
.section-map{position:relative;overflow:hidden;border-radius:6px}
canvas{width:100%;height:auto;display:block;cursor:crosshair;image-rendering:pixelated}
.ruler{position:absolute;right:4%;bottom:4%;border-bottom:3px solid white;text-align:center;color:white;font-size:12px;font-weight:600;line-height:20px;white-space:nowrap;text-shadow:0 1px 3px black;box-shadow:0 2px 1px #0006;pointer-events:none}
.legend,.playback,.options,.exports,.options label{display:flex;gap:10px;align-items:center}
.legend{justify-content:center;min-height:36px;color:var(--muted);font-size:13px;flex-wrap:wrap}
.legend i{width:12px;height:12px;border-radius:3px}
.legend .gradient,.legend .wheel{width:40%;height:8px;background:linear-gradient(90deg,#3853bc,#33cace,#fdd753)}
.legend .wheel{background:linear-gradient(90deg,#e06060,#e0e060,#60e060,#60e0e0,#6060e0,#e060e0,#e06060)}
.core{background:#4dcdbf}.band{background:#fdc065}.matrix{background:#182336}
.run,.exports button{padding:8px 13px;font-size:14px;font-weight:600;border-radius:8px;white-space:nowrap}
input[type=range]{padding:0;height:30px;accent-color:var(--accent);cursor:pointer;border:none;background:transparent}
.playback input{flex:1}.playback output{font-size:14px;min-width:60px;text-align:right;font-variant-numeric:tabular-nums}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:14px 0}
.metrics div{background:var(--vp-c-bg);padding:10px;border:1px solid var(--line);border-radius:9px;text-align:center}
.metrics span{display:block;font-size:13px;color:var(--muted)}.metrics b{font-size:clamp(16px,1.7vw,21px);font-variant-numeric:tabular-nums}
.save-heading{margin:18px 0 8px;text-align:left;font-size:16px;line-height:1.5}
.quick-save{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.quick-save button{min-height:40px;border-radius:8px;flex:auto}
.hint.save-tip{margin:6px 0 14px}
.options,.exports{flex-wrap:wrap}.options label{margin:0 0 0 auto;gap:5px}.options input{width:16px;height:16px;accent-color:var(--accent)}
.hint{margin-top:10px}.warn{color:var(--vp-c-warning-1)}
.results{margin-top:28px;font-size:14px;line-height:1.7}
.plots{gap:20px}.plots>div{padding:18px;border:1px solid var(--line);border-radius:12px;min-width:0}
.plots .bar{min-height:36px}.plots p{color:var(--muted);font-size:13px;margin-top:10px}
svg{width:100%;display:block;font-size:12px;fill:currentColor}
.exports{margin:0 0 18px;gap:8px}.exports button{color:var(--accent);background:var(--vp-c-brand-soft)}
@media(max-width:950px){.editor,.answers{padding:16px}.options label{margin-left:0}}
@media(max-width:767px){
  .workbench,.plots{grid-template-columns:1fr}.editor{display:contents}.modes{margin:12px;grid-row:1}.params{padding:18px 14px;grid-row:3}
  .answers{position:static;border-radius:0;grid-row:2;padding:12px}.metrics div{padding:6px 2px}
  .bar select,.options select,.options label,.modes label{font-size:13px}.options{gap:6px}
  .run,.exports button{padding:7px 9px;font-size:13px}.playback{gap:6px}.playback output{min-width:48px;font-size:12px}
  .grid label{font-size:13px}.grid{gap:8px}.plots>div{padding:12px}.metrics b{font-size:15px}
  .quick-save{gap:6px}.quick-save button{font-size:12px;padding:6px}
}
@media(max-width:380px){.quick-save .run{flex-basis:100%}}
@media(max-width:350px){
  .modes{margin:10px 6px}.modes label{font-size:12px;padding-inline:2px}
}
</style>
