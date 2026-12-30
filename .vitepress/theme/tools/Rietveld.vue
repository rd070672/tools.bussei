<script setup>
import {downloadResult} from '../measure.mjs'
import {computed, onMounted, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {importedModel,refinedCIF} from './imported-model.mjs'
import {openStructure} from './structure-transfer.mjs'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import PhaseSearch from './PhaseSearch.vue'
import RietveldPlot from './RietveldPlot.vue'
import {samples,sourceUrl,fetchExample,verifyExample,localModel,initialSettings} from './rietveld-data.mjs'

const index=ref(0),unassigned=ref(false),bench=ref(),comparison=ref()
const imported=shallowRef(null)
const reading={
  lab6:['doublet','二重線の間隔','Doublet separation'],
  y2o3:['yttria','波長と残差の関係','Wavelengths and residuals'],
  dsmo:['perovskite','33.1° 付近の反射','Reflections near 33.1°'],
  fe:['iron','Fe と Au の重なり','Fe and Au overlap'],
  fe4n:['iron','Fe₄N と Au の見分け方','Distinguishing Fe₄N from Au']
}
const exampleNote=computed(()=>!imported.value&&!unassigned.value&&!data.value?.file&&reading[sample.value.id])
const sample=computed(()=>imported.value??(data.value?.file?localModel(samples[index.value]):samples[index.value]))
function attach(text,settings){
  const model=importedModel(text,settings)
  stop()
  if(!data.value?.file)data.value=null
  result.value=null
  imported.value=model
  unassigned.value=false
  problem.value=''
  defaults()
}
async function readCell(e){
  const file=e.target.files?.[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>1000000)throw Error('構造は 1 MB までです。')
    attach(await file.text())
  }catch(e){problem.value=e.message}
}
function sendCell(target){
  try{openStructure(target,refinedCIF(sample.value,result.value.p),'rietveld')}
  catch{problem.value='構造を転送できません。CIF で保存して結晶構造Viewerで開いてください。'}
}
const config=ref(), data=shallowRef(null), result=shallowRef(null), plot=ref()
const message=ref(''), problem=ref(''), loading=ref(false), running=ref(false)
const cache=new Map(), en=ref(false)
let worker, controller, generation=0
const labels={aAu:'a Au (Å)',H:'H (°)',HAu:'H Au (°)',a:'a (Å)',b:'b (Å)',c:'c (Å)',B:'B (Å²)',zero:'ゼロ点 (°)',U:'U (°²)',V:'V (°²)',W:'W (°²)',eta:'混合率 η'}
const name=k=>en.value?({zero:'Zero (°)',eta:'Mixing η',pos:['B site x','Y2 site x','Dy/Sr y'][index.value]}[k]??labels[k]):k==='pos'?sample.value.coord:labels[k]
const busy=computed(()=>loading.value||running.value)
const fmt=v=>+v.toFixed(6)
const keys=computed(()=>Object.keys(sample.value.initial))
const strongest=computed(()=>[...(result.value?.ticks??[])].sort((a,b)=>b.area-a.area).slice(0,15))
const signature=computed(()=>JSON.stringify(config.value))
const changed=computed(()=>result.value&&result.value.signature!==signature.value)
function defaults(){
  config.value=initialSettings(sample.value)
  if(imported.value)config.value.ratio=0
  if(data.value?.file){
    const low=Math.max(3,data.value.x[0]),high=Math.min(150,data.value.x.at(-1))
    const [a,b]=sample.value.range
    Object.assign(config.value,imported.value&&Math.min(b,high)-Math.max(a,low)>=10?
      {low:Math.max(a,low),high:Math.min(b,high)}:{low,high})
  }
}
defaults()
function stop(){
  generation++
  controller?.abort();controller=null
  worker?.terminate();worker=null
  running.value=loading.value=false
  message.value=''
}
function cancel(){stop();message.value='中止しました。'}
function fit(mode='standard'){
  if(!data.value||busy.value)return
  const args=JSON.parse(signature.value)
  if(mode==='linear')args.steps=0
  if(mode==='auto')args.auto=true
  const token=++generation, stamp=signature.value
  running.value=true
  problem.value=''
  message.value='構造因子を計算中…'
  const fail=error=>{if(token===generation){stop();problem.value=error}}
  try{
    const url='/tools/crystal/rietveld.worker.mjs?v='+__TOOLS_VERSION__
    worker=new Worker(url,{type:'module'})
    worker.onerror=()=>fail('計算処理を読み込めません。最新のブラウザでページを再読み込みしてください。')
    worker.onmessage=({data:reply})=>{
      if(generation!==token)return
      if(reply.update){
        const {stage,attempted,total,iteration,rwp}=reply.update
        if(stage==='grid'){
          message.value=(en.value?'Scanning initial values':'初期値を探索中')+' '+attempted+' / '+total
        }else{
          const label=stage==='alternative'?(en.value?'After search':'探索後'):(en.value?'Standard':'通常')
          message.value=(args.auto?label+' · ':'')+(en.value?'Iteration ':'反復 ')+iteration+'　Rwp '+rwp.toFixed(2)+'%'
        }
        return
      }
      if(reply.error)return fail(reply.error)
      result.value={...reply.result,signature:stamp,args}
      stop()
      if(args.auto)requestAnimationFrame(()=>{
        const box=comparison.value
        if(box&&box.getBoundingClientRect().top<120)box.scrollIntoView({block:'start'})
      })
    }
    worker.postMessage({...args,sample:sample.value,data:data.value})
  }catch(e){fail(e.message)}
}
async function select(i,force=false){
  stop()
  imported.value=null
  index.value=i
  unassigned.value=false
  data.value=result.value=null
  defaults()
  problem.value=''
  const s=sample.value, token=generation
  loading.value=true
  message.value=s.archive?'Zenodo から実測データを取得中…':'GitHub から実測データを取得中…'
  controller=new AbortController()
  try{
    const loaded=!force&&cache.has(s.id)?cache.get(s.id):await fetchExample(s,controller.signal)
    if(token!==generation)return
    cache.set(s.id,loaded)
    data.value=loaded
    loading.value=false
    fit()
  }catch(e){if(token===generation){stop();problem.value=e.message}}
}
function refineMatch(i){
  if(!data.value||busy.value)return
  if(data.value.file){
    imported.value=null
    index.value=i
    unassigned.value=false
    result.value=null
    defaults()
  }
  fit()
  requestAnimationFrame(()=>bench.value?.scrollIntoView({block:'start'}))
}
async function local(e){
  const file=e.target.files?.[0]
  if(!file)return
  e.target.value=''
  stop()
  const token=generation
  problem.value=''
  try{
    if(file.size>2_000_000)throw Error('ファイルは 2 MB 以下にしてください。')
    loading.value=true
    message.value='測定点を確認中…'
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(token!==generation)return
    let xy
    if(/\.raw$/i.test(file.name)){
      xy=await verifyExample(samples[0],bytes)
      if(token!==generation)return
    }else{
      const x=[],y=[]
      for(const line of new TextDecoder().decode(bytes).split(/\r?\n/)){
        const row=line.trim()
        if(!row||/^[#!;]/.test(row))continue
        const fields=row.split(/[,\s]+/)
        if(!x.length&&/^"?(2[ _-]?theta|two[ _-]?theta|angle|2θ|回折角)/i.test(row))continue
        const [a,v]=fields.map(Number)
        if(fields.length<2||!Number.isFinite(a)||!Number.isFinite(v)||v<0||a<0||a>180||(x.length&&a<=x.at(-1)))
          throw Error('2θ（昇順、度）と非負の強度を空白かカンマで区切ってください。')
        x.push(a);y.push(v)
      }
      if(x.length<100||x.length>30000)throw Error('100〜30,000 点の測定データを選んでください。')
      xy={x,y}
    }
    const low=Math.max(3,xy.x[0]),high=Math.min(150,xy.x.at(-1))
    if(high-low<10)throw Error('3〜150° の範囲で 10° 以上のデータが必要です。')
    result.value=null
    unassigned.value=!imported.value&&!/\.raw$/i.test(file.name)
    if(!unassigned.value)index.value=0
    data.value={...xy,via:'ローカル',file:file.name}
    defaults()
    loading.value=false
    message.value=''
    if(!unassigned.value&&!imported.value)fit()
  }catch(e){if(token===generation){stop();problem.value=e.message}}
}
function download(kind){
  const r=result.value,s=sample.value
  let body
  if(kind==='cif')body=refinedCIF(s,r.p)
  else if(kind==='json'){
    body=JSON.stringify({model:s.id,base:s.base,crystal:s.group,sites:s.sites,
      source:data.value.file??sourceUrl(s),via:data.value.via,sha256:data.value.file?undefined:s.hash,
      archive:s.archive,measurement:data.value.file??s.path,wave1:s.wave,wave2:r.args.ratio?1.54439:null,
      calibrant:s.calibrant?{name:'Au',...s.calibrant,scale:r.coeff.at(-2)}:undefined,
      settings:r.args,search:r.search,values:r.p,backgroundChebyshev:r.coeff.slice(0,r.args.degree+1),
      scale:r.coeff.at(-1),uncertainty:r.uncertainty,RpPercent:r.rp,RwpPercent:r.history,status:r.status,limits:r.atLimit},null,2)
  }else if(kind==='hkl'){
    body=[r.calibrant?'phase,h,k,l,two_theta_deg,d_A,FWHM_deg,relative_area':s.base?'h,k,l,two_theta_deg,d_A,FWHM_deg,relative_area':'h,k,l,two_theta_Ka1_deg,d_A,FWHM_deg,relative_area_Ka1',
      ...r.ticks.map(t=>[...(t.phase?[t.phase]:[]),...t.hkl.split(' '),t.angle,t.d,t.H,t.area/strongest.value[0].area*100].join(','))].join('\n')
  }else{
    body=['two_theta_deg,observed,calculated,background,observed_minus_calculated'+(r.calibrant?',sample,Au':''),
      ...r.x.map((v,i)=>[v,r.y[i],r.calc[i],r.background[i],r.diff[i],
        ...(r.calibrant?[r.calc[i]-r.background[i]-r.calibrant[i],r.calibrant[i]]:[])].join(','))].join('\n')
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([body],{type:kind==='json'?'application/json':'text/csv'}))
  a.download='rietveld-'+s.id+(kind==='hkl'?'-hkl.csv':'.'+kind)
  downloadResult(a)
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function useValues(){config.value.params={...result.value.p}}
watch(signature,()=>{if(!busy.value)problem.value=''})
onMounted(()=>{
  en.value=document.documentElement.lang==='en'
  const query=new URLSearchParams(location.search)
  if(!['crystal','xrd','tem','crystal-ai'].includes(query.get('from'))){
    const id=query.get('example')
    select(Math.max(0,samples.findIndex(s=>s.id===id)))
    return
  }
  unassigned.value=true
  try{
    const key='bussei:rietveld:',text=sessionStorage.getItem(key+'input')
    const settings=sessionStorage.getItem(key+'settings')
    sessionStorage.removeItem(key+'input')
    sessionStorage.removeItem(key+'settings')
    if(!text)throw Error('引き継ぐ構造がありません。CIF を指定するか元の画面から開き直してください。')
    attach(text,settings?JSON.parse(settings):{})
  }catch(e){problem.value=e.message}
})
onBeforeUnmount(()=>{stop();cache.clear();data.value=result.value=null})
</script>

<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <p class="tool-label">Tools</p>
    <h1>相同定・リートベルト解析</h1>
    <p class="tool-desc">実測した回折図から格子定数とピーク形状を精密化し、計算で説明できない部分を差曲線で調べます。</p>
  </div></header>
  <main class="tool-wrap tool-body">
    <ToolGuide @reset="data?.file||imported?defaults():select(index)"/>
    <div class="model-input">
      <label class="action">構造を開く（CIF・POSCAR）<input type="file" aria-label="構造ファイルを選択" @change="readCell" :disabled="busy"/></label>
      <template v-if="imported">
        <b>{{imported.name}}　{{imported.sites.length}} サイト</b>
        <p>λ = {{imported.wave}} Å　2θ = {{imported.range.join('–')}}°　半値全幅 {{imported.width}}°</p>
        <p>{{data?.file?'解析区間を確認し、精密化を実行してください。':'次に実測データを開いてください。'}} 格子の軸比・角度・分率座標・占有率は固定し、a に合わせて全軸を一様に伸縮します。</p>
        <details><summary>解析範囲と初期幅の扱い</summary><p class="hint">実測範囲と重なる 3〜150° を使用します。重なりが 10° 未満の場合は測定範囲を優先します。半値全幅の初期値は最大 2° です。</p></details>
      </template>
    </div>
    <PhaseSearch :data="data" :sample="sample" :low="config.low" :high="config.high" :busy="busy" :problem="problem"
      @file="local" @refine="refineMatch"/>
    <details :open="!imported&&!data?.file"><summary>公開実測データで精密化（測定データと構造を切り替えます）</summary>
    <div class="choices" aria-label="実測データの選択">
      <button v-for="(s,i) in samples" :key="s.id" :aria-pressed="index===i" @click="select(i)">
        <strong>{{s.name}}</strong><span>{{s.label}}</span><small>{{en?(s.id==='dsmo'?'Orthorhombic':'Cubic'):s.system}} · {{s.group}}</small>
      </button>
    </div>
    </details>
    <div v-if="!unassigned&&data" class="source">
      <div><b><span>{{data?.file?'手元のデータ':'公開実測データ'}}</span>　<span>{{data?.file||sample.instrument}}</span></b>
        <div v-if="!data?.file"><a :href="sample.paper">{{sample.credit}}</a> ・ <a :href="sourceUrl(sample)">測定ファイル</a>
          <div v-if="sample.archive">{{sample.archive}} / {{sample.path}} · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
          <span v-if="data">　{{data.via}} <span>で取得・原本照合済み</span></span>
        </div>
        <div v-else>選択中の構造と波長を適用。ファイルは送信しません。</div>
      </div>
      <button v-if="!data?.file" class="action" @click="select(index,true)">実測例を再取得</button>
    </div>
    <div v-if="!unassigned&&(!imported||data)" ref="bench" class="workbench" style="scroll-margin-top:90px">
      <div class="editor">
        <div class="bar"><h2>精密化の条件</h2><button class="action" :disabled="busy" @click="defaults">初期値に戻す</button></div>
        <fieldset :disabled="busy">
          <div class="fields">
            <label>開始 2θ (°)<input type="number" step="any" v-model.number="config.low"></label>
            <label>終了 2θ (°)<input type="number" step="any" v-model.number="config.high"></label>
            <template v-if="sample.archive">
              <label>波長成分<input readonly value="0.434 Å"></label>
              <label>重み<input readonly :value="en?'Equal weights':'等重み'"></label>
            </template>
            <template v-else>
            <label v-if="imported&&Math.abs(sample.wave-1.54056)>.00005">単色X線<input readonly :value="sample.wave+' Å'"></label>
            <label v-else>波長成分<select v-model="config.ratio"><option :value=".5">Kα₁ ＋ Kα₂</option><option :value="0">Kα₁ のみ</option></select></label>
            <label>重み<select v-model="config.weight"><option value="counts">強度の逆数</option><option value="equal">等重み</option></select></label>
            </template>
            <label>背景の次数<input type="number" min="0" max="8" step="1" v-model.number="config.degree"></label>
            <label>反復上限<input type="number" min="1" max="80" step="1" v-model.number="config.steps"></label>
          </div>
          <p v-if="sample.archive" class="hint">放射光単色X線。試料と圧力校正用の Au を同時に精密化します。H は半値全幅です。</p>
          <p v-else class="hint">{{imported&&!config.ratio?'単色X線':'Cu Kα₁'}} {{sample.wave.toFixed(5)}} Å<span v-if="config.ratio">、Kα₂ 1.54439 Å（強度比 0.5）</span></p>
          <p class="hint" v-if="data">{{en?'Range':'取得範囲'}} {{fmt(data.x[0])}}–{{fmt(data.x.at(-1))}}° ・ {{data.x.length.toLocaleString()}} {{en?'points':'点'}}</p>
<details class="tool-fold settings" data-fold-settings><summary>精密化する変数と初期値<small>選択中 {{config.free.length}} 項目</small></summary>
          <div class="head"><span>変化させる量</span><span>初期値</span><span>計算結果</span></div>
          <div class="param" v-for="k in keys" :key="k">
            <label><input type="checkbox" :value="k" v-model="config.free">{{name(k)}}</label>
            <input type="number" :aria-label="name(k)+' の初期値'" step="any" v-model.number="config.params[k]">
            <output>{{result?fmt(result.p[k]):'—'}}</output>
          </div>
</details>

        </fieldset>
        <p class="hint">チェックした量を精密化します。背景とスケール因子は毎回計算します。</p>
        <p class="hint">自動精密化では初期値を探索し、通常の精密化と比べて Rwp が小さい方を採用します。</p>
        <div class="controls refine-controls">
          <button v-if="busy" class="run" @click="cancel">中止</button>
          <template v-else>
            <button class="run" :disabled="!data||!config.free.length" @click="fit('auto')">自動精密化</button>
            <button class="run" :disabled="!data" @click="fit()">精密化を実行</button>
            <button class="action" :disabled="!data" @click="fit('linear')">背景・スケールのみ</button>
            <button class="action" :disabled="!result" @click="useValues">結果を初期値に</button>
          </template>
        </div>
        <p v-if="running" class="hint">{{message}}</p>
        <a class="action" href="#identify">測定データの読込・相同定へ</a>
      </div>
      <section class="answers">
        <div class="bar"><h2>回折図と差曲線</h2><span>{{sample.name}} ・ {{sample.group}}</span></div>
        <nav class="reading" aria-label="Bussei Notes">
          <a v-if="exampleNote" :href="'https://notes.bussei.jp/exp/xrd-rietveld#'+exampleNote[0]" target="_blank" rel="noopener">Notes｜{{exampleNote[en?2:1]}} ↗</a>
          <a v-else href="https://notes.bussei.jp/exp/xrd-rietveld#identify" target="_blank" rel="noopener">{{en?'Notes | Phase identification':'Notes｜相同定から精密化へ'}} ↗</a>
          <a href="https://notes.bussei.jp/exp/xrd-rietveld#difference" target="_blank" rel="noopener">{{en?'Reading the difference curve':'差曲線と残差の読み方'}} ↗</a>
        </nav>
        <p v-if="message" role="status">{{message}}</p>

        <p v-if="!data&&!busy">実測例の再取得、または手元のファイルの読み込みをお試しください。</p>
        <p v-if="changed||result&&busy||result&&problem" class="problem">前回の計算結果を表示しています。</p>
        <template v-if="result">
          <div v-if="result.search" ref="comparison" class="comparison">
            <strong>自動精密化</strong>
            <span>{{en?'Valid trials':'有効な試行'}} {{result.search.valid}} / {{result.search.attempted}}</span>
            <div>
              {{en?'Standard':'通常'}} Rwp {{result.search.standardRwp==null?(en?'unavailable':'計算不可'):result.search.standardRwp.toFixed(3)+'%'}}
              ・ {{en?'After search':'探索後'}} Rwp {{result.search.alternativeRwp.toFixed(3)}}%
            </div>
            <b v-if="result.search.selected==='standard'">通常の精密化を採用</b>
            <b v-else>探索後の精密化を採用</b>
            <details>
              <summary>探索で選んだ初期値</summary>
              <div v-for="k in result.args.free" :key="k">{{name(k)}}　{{fmt(result.search.seed[k])}}</div>
            </details>
          </div>
          <div class="metrics">
            <div><small>初期 Rwp</small><b>{{result.history[0].toFixed(2)}}%</b></div>
            <div><small>結果 Rwp</small><b>{{result.history.at(-1).toFixed(2)}}%</b></div>
            <div><small>Rp</small><b>{{result.rp.toFixed(2)}}%</b></div>
            <div><small>更新回数</small><b>{{result.history.length-1}}</b></div>
          </div>
          <p class="hint">{{en?({'残差変化が微小':'Small change','線形項のみ':'Linear fit','反復上限':'Iteration limit','改善停止':'No improvement'}[result.status]):result.status}} ・ {{result.x.length.toLocaleString()}} {{en?'points · Scale':'点 ・ スケール'}} {{result.coeff.at(-1).toExponential(4)}}</p>
          <p v-if="result.calibrant" class="hint">Au · {{result.coeff.at(-2).toExponential(4)}}</p>
          <p v-if="result.atLimit.length" class="problem">設定範囲の端に達した量　{{result.atLimit.map(name).join('、')}}</p>
          <details v-if="result.refined"><summary>精密化パラメータの標準誤差と相関</summary>
            <template v-if="result.uncertainty">
             <p class="hint">最終点での局所線形近似。自由度 {{result.uncertainty.dof}}。独立な残差を仮定し、系統誤差は含みません。未収束時は参考値です。</p>
             <div style="overflow:auto"><table><thead><tr><th>変数</th><th>標準誤差</th><th v-for="k in result.uncertainty.keys">{{name(k)}}</th></tr></thead>
             <tbody><tr v-for="(k,i) in result.uncertainty.keys"><th>{{name(k)}}</th><td>{{result.uncertainty.sd[i].toPrecision(4)}}</td>
             <td v-for="(r,j) in result.uncertainty.corr[i]" :style="{background:i!==j&&Math.abs(r)>.9?'#ee953544':''}">{{r.toFixed(3)}}</td></tr></tbody></table></div>
             <small>橙色は |r| &gt; 0.9。片方の変数を固定した結果とも比較してください。</small>
            </template><p v-else>境界値、特異な相関、残差または自由度の不足により推定を保留しました。</p>
          </details>
          <RietveldPlot ref="plot" :title="sample.name+' ・ '+(en?(data.file?'Local data':'Measured example'):(data.file?'手元の測定':'公開実測例'))" :result="result"/>
          <p v-if="!data.file">{{sample.tip}}</p>
          <details>
            <summary v-if="result.calibrant">反射を拡大（試料・Au）</summary>
            <summary v-else>主な反射を拡大</summary>
            <div class="peaks"><button v-for="t in strongest.slice(0,6)" :key="(t.phase||'')+t.hkl" :class="{gold:t.phase==='Au'}" @click="plot.range(t.angle)">{{t.phase}} ({{t.hkl}})　{{t.angle.toFixed(2)}}°</button></div>
          </details>
          <details>
            <summary>反射位置と半値全幅</summary>
            <div class="scroll"><table>
              <thead><tr><th>h k l</th><th>2θ (°)</th><th>d (Å)</th><th>幅 (°)</th><th>面積比</th></tr></thead>
              <tbody><tr v-for="t in result.ticks" :key="(t.phase||'')+t.hkl">
                <td><button @click="plot.range(t.angle)">{{t.phase}} {{t.hkl}}</button></td><td>{{t.angle.toFixed(3)}}</td>
                <td>{{t.d.toFixed(4)}}</td><td>{{t.H.toFixed(4)}}</td><td>{{(100*t.area/strongest[0].area).toFixed(2)}}</td>
              </tr></tbody>
            </table></div>
          </details>
            <button class="action" @click="sendCell('crystal')">結晶構造Viewerで開く ↗</button>
            <button class="action" @click="sendCell('feff')">精密化後の構造を XAFS へ ↗</button>
          <details class="condition-fold"><summary>結果を保存（PNG・CSV・CIF・JSON）</summary>

          <div class="controls">
            <button class="action" @click="plot.png()">回折図 PNG</button>
            <button data-bs-export class="action" @click="download('csv')">実測・計算・差 CSV</button>
            <button data-bs-export class="action" @click="download('hkl')">反射 CSV</button>
            <button data-bs-export class="action" @click="download('cif')">精密化後の CIF</button>

            <button data-bs-export class="action" @click="download('json')">条件・結果 JSON</button>
          </div>
          </details>
        </template>
        <details>
          <summary>構造モデルと占有率</summary>
          <div class="scroll"><table>
            <thead><tr><th>元素</th><th>x</th><th>y</th><th>z</th><th>占有率</th></tr></thead>
            <tbody><tr v-for="(site,i) in sample.sites" :key="i">
              <td v-for="(v,j) in site.slice(0,4)" :key="j">{{v==='pos'?fmt(result?.p.pos??Number(config.params.pos)):v}}</td><td>{{site[4]??1}}</td>
            </tr></tbody>
          </table></div>
          <p class="hint">非対称単位の分率座標です。計算後は結果の座標を表示します。</p>
        </details>
      </section>
    </div>
    <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details>
    <ToolFooter/>
  </main>
</div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.model-input{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0 0 16px}.reading{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;margin:6px 0 12px}
.reading a{color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.model-input p{font-size:14px}.model-input label{cursor:pointer;position:relative}.model-input input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}.model-input label:focus-within{outline:2px solid var(--accent)}summary{cursor:pointer;font-weight:600;margin:12px 0}
.choices,.metrics,.fields,.peaks{display:grid;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))}
.choices{grid-template-columns:repeat(5,minmax(0,1fr))}
.choices button{display:grid;text-align:left;border-radius:12px;padding:12px 18px;line-height:1.6;border:1px solid var(--line);background:var(--vp-c-bg);font-size:14px}
.choices strong{font-size:21px;color:var(--accent)}
.choices [aria-pressed=true]{background:var(--vp-c-brand-soft);border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.source,.controls{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0}
.source{justify-content:space-between;font-size:14px;line-height:1.8;overflow-wrap:anywhere}
.source a,td button{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.editor,.answers{padding:22px}
.fields{grid-template-columns:repeat(2,minmax(0,1fr))}
fieldset{min-width:0;border:0;margin:0;padding:0}
.head,.param{display:grid;align-items:center;grid-template-columns:1.35fr minmax(0,1fr) 1fr;gap:5px;font-size:13px;margin:5px 0;text-align:right;font-variant-numeric:tabular-nums}
.head{border-top:1px solid var(--line);padding-top:14px;margin-top:16px;color:var(--muted)}
.head span:first-child{text-align:left}
.param label{display:flex;align-items:center;gap:6px;text-align:left;font-size:13px;margin:0}
.param input{padding:0 4px;height:37px}.param output{overflow-wrap:anywhere}.param input[type=number]{appearance:textfield}.param input::-webkit-inner-spin-button{appearance:none}
input[type=checkbox]{width:17px;height:17px;flex:none;appearance:auto;accent-color:var(--accent)}
input[type=file]{padding:6px;margin-top:8px;font-size:13px}
.run{padding:9px 16px;border-radius:20px;font-weight:650;background:var(--vp-button-brand-bg);color:var(--vp-button-brand-text);font-size:14px}
.refine-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.comparison{scroll-margin-top:120px;padding:10px 14px;margin-bottom:10px;border-radius:9px;background:var(--vp-c-brand-soft);font-variant-numeric:tabular-nums}
.comparison details{margin-top:4px;border:0;padding:0}
.comparison summary{font-size:13px;font-weight:500}
.comparison span{margin-left:10px;font-size:13px}
.comparison b{color:var(--accent)}
.metrics{grid-template-columns:repeat(4,1fr);gap:6px}
.metrics div{background:var(--vp-c-bg);padding:9px;border-radius:9px;text-align:center}
.metrics b{display:block;color:var(--accent);font-size:20px;overflow-wrap:anywhere}.metrics div,.param>*{min-width:0}
small{font-size:12px;color:var(--muted)}
.answers{font-size:14px;line-height:1.7}
.answers p{margin:8px 0}
details,h3{margin-top:16px;border-top:1px solid var(--line);padding-top:12px}
summary,h3{font-weight:600;font-size:14px}
summary{cursor:pointer}
.peaks{margin-top:8px;grid-template-columns:repeat(auto-fit,minmax(134px,1fr));gap:6px}
.peaks button.gold{border:1px solid #af842b;color:var(--vp-c-text-1)}
.answers:has(.gold) .peaks{grid-template-columns:repeat(auto-fit,minmax(182px,1fr))}
.peaks button{background:var(--vp-c-bg);padding:7px;border-radius:6px;color:var(--accent);font-size:13px}
.scroll{overflow:auto;max-height:240px}
table{width:100%;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13px}
td,th{text-align:right;border-bottom:1px solid var(--line);padding:6px}
@media(max-width:1120px){.choices{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:970px){.editor,.answers{padding:14px}.metrics b{font-size:16px}.metrics div{padding:6px 2px}}
@media(max-width:840px){
  .workbench{grid-template-columns:minmax(0,1fr)}
  .answers{grid-row:1;border-left:0;border-bottom:1px solid var(--line)}
  .choices{gap:5px}.choices button{padding:9px}.choices strong{font-size:17px}
}
@media(max-width:560px){
  .choices{grid-template-columns:minmax(0,1fr)}
  .choices button{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center;gap:4px;padding:9px 12px}
  .choices span{order:3;width:100%;font-size:12px}
  .editor,.answers{padding:12px}.param label{font-size:12px}.source{font-size:13px}
  .metrics b{font-size:15px}.metrics small{font-size:11px}
}
</style>
