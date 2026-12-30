<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {computed,onBeforeUnmount,ref,shallowRef,watch} from 'vue'
import {singlePointSettings,energyResult,hullDistance,phaseKey} from './energy.mjs'

const props=defineProps({model:Object,results:Object,missing:Array,disabled:Boolean})
const mesh=ref(0),spin=ref('auto'),moment=ref(.5)
const result=computed(()=>props.results.get(props.model))
const running=ref(false),step=ref(0),failure=ref(''),settings=shallowRef(null)
const progress=shallowRef(null)
const entries=ref(''),phases=shallowRef(null),loading=ref(false),failed=ref(false)
const references=computed(()=>phases.value?.[phaseKey(props.model)]??[])
const formatGroup=s=>s.replace(/_(\d)/g,(_,n)=>'₀₁₂₃₄₅₆₇₈₉'[n])
const hull=computed(()=>{
  if(!entries.value.trim()||!result.value)return null
  try{return hullDistance(props.model,result.value.atom,entries.value)}
  catch(e){return {error:e.message}}
})
async function loadPhases(open){
  if(!open||phases.value||loading.value)return
  loading.value=true
  failed.value=false
  try{
    const r=await fetch('/chemeleon2/screen-v1/hull.json')
    if(!r.ok)throw Error()
    phases.value=await r.json()
  }catch{failed.value=true}
  finally{loading.value=false}
}
let worker,job=0
function stop(){meter.end();
  job++
  worker?.terminate()
  worker=null
  running.value=false
}
function fail(code){meter.end(code==='scf'?'unconverged':'error');
  failure.value=code
  stop()
}
watch(()=>props.model,()=>{
  stop()
  failure.value=''
  settings.value=null
  entries.value=''
})
onBeforeUnmount(stop)
async function run(){
  if(running.value||props.disabled||props.missing.length)return
  const id=++job
  failure.value=''
  settings.value=null
  step.value=0
  progress.value=null
  running.value=true
  try{
    const [{prepareStructure},{problem}]=await Promise.all([import('../dft/import.mjs'),import('../dft/analysis.mjs')])
    if(id!==job)return
    const p=singlePointSettings(prepareStructure(props.model),mesh.value,spin.value,moment.value)
    const error=problem(p)
    if(error)return fail(['moment','memory'].includes(error)?error:'limits')
    settings.value=p
    worker=new Worker(new URL('../dft/dft.worker.mjs',import.meta.url),{type:'module'})
    worker.onerror=()=>{if(id===job)fail('worker')}
    worker.onmessage=({data})=>{
      if(id!==job)return
      if(data.stage==='error')return fail('worker')
      if(data.stage==='scf')progress.value=data
      if(data.stage==='iteration')step.value=data.step.it
      if(data.stage==='result'){
        const value=energyResult(data.result,props.model.atoms.length)
        if(!value)return fail('scf')
        props.results.set(props.model,value);meter.end('complete');
        stop()
      }
    }
    meter.start();worker.postMessage({energyOnly:true,p})
  }catch{if(id===job)fail('limits')}
}
</script>
<template>
<section class="energies">
  <details class="single">
    <summary>全エネルギー · DFT で単点計算 <span v-if="running">計算中</span><span v-else-if="result">{{result.atom.toFixed(5)}} eV/atom</span></summary>
  <p v-if="missing.length" class="hint">DFT の未対応元素　{{missing.join('、')}}</p>
  <template v-else>
    <p class="hint">交換相関　PBE · 擬ポテンシャル　GTH-PBE（CP2K 配布データ）</p>
    <div class="energy-head">
      <label>k 点分割<select v-model="mesh" :disabled="running">
        <option :value="0">自動（構造に応じて設定）</option>
        <option v-for="n in 8" :key="n" :value="n">{{n}} × {{n}} × {{n}}{{n===1?'（Γ 点）':''}}</option>
      </select></label>
      <label>スピン<select v-model="spin" :disabled="running">
        <option value="auto">自動（元素に応じて設定）</option>
        <option value="off">非分極</option><option value="on">分極</option>
      </select></label>
      <label v-if="spin==='on'">初期磁気モーメント（μB / 計算セル）<input type="number" step="any" v-model.number="moment" :disabled="running"></label>
    </div>
    <button v-if="running" class="minor" @click="stop">計算を中止</button>
    <button data-bs-run v-else class="action" :disabled="disabled" @click="run">{{result?'再計算':'計算開始'}}</button>
    <p v-if="settings&&running" class="hint">実行中　k = {{settings.mesh}}³ · {{settings.spin?'スピン分極':'非分極'}}</p>
    <h4 v-if="result">直近の収束結果</h4>
    <div v-if="result" class="energy-row"><span>セル全体（{{model.atoms.length}} 原子）</span><strong>{{result.total.toFixed(4)}} eV</strong></div>
    <div v-if="result" class="energy-row"><span>原子当たり</span><strong>{{result.atom.toFixed(5)}} eV/atom</strong></div>
    <p v-if="running" role="status">
      <template v-if="settings">SCF　{{progress?.it??step}} / {{settings.iterations}}</template><template v-else>準備中</template>
      <span v-if="progress"> · k{{settings.spin?' × spin':''}}　{{progress.index}} / {{progress.count}}</span>
      <progress v-if="settings" :max="settings.iterations" :value="step"/>
    </p>
    <p v-if="failure" role="alert" class="problem">
      <template v-if="failure==='scf'">SCF が収束しなかったため、結果は更新していません。</template>
      <template v-else-if="failure==='moment'">初期磁気モーメントの絶対値を計算セルの価電子数未満にしてください。</template>
      <template v-else-if="failure==='memory'">計算用メモリまたは FFT 格子が上限を超えます。k 点分割を減らすか、DFT ツールでカットオフを調整してください。</template>
      <template v-else-if="failure==='limits'">セル形状・原子数・メモリなどが計算範囲外です。</template>
      <template v-else>計算できませんでした。DFT ツールで構造と条件を確認してください。</template>
    </p>
    <p v-if="result" class="hint">
      PBE · GTH　{{result.cut.toFixed(2)}} Ry　k = {{result.mesh}}³　σ = {{result.smear}} eV　
      {{result.spin?'スピン分極あり':'スピン分極なし'}}
      <template v-if="result"><span v-if="result.spin"> · 初期値 {{result.initialMoment}} μB</span>　SCF {{result.iterations}} 回（{{result.n}} 原子）</template>
    </p>
    <p v-if="result" class="hint">最終構造の単点計算です。同じ組成・同等の計算条件で原子当たりの値を比較してください。 <a href="#energy-method">計算条件と注意点</a></p>
    <p v-else class="hint">最終構造の格子と原子位置を固定して計算します。候補を切り替えると計算を中止します。</p>
  </template>

  </details>
  <details @toggle="loadPhases($event.target.open)">
    <summary>凸包からの距離 · 競合相から計算 <span v-if="hull&&!hull.error">{{hull.above.toFixed(2)}} meV/atom</span></summary>
    <p v-if="!result" class="hint">生成構造の値は未計算です。計算には単点エネルギーと、同じ条件で求めた競合相のエネルギーが必要です。</p>
    <template v-else>
      <label>競合相の化学式と全エネルギー（eV/atom）
        <textarea v-model="entries" rows="4" maxlength="32000" spellcheck="false" placeholder="Ge, …&#10;Te, …&#10;GeTe, …"/>
      </label>
      <p class="hint">各元素の単体相と競合する化合物を、1 行に 1 相ずつカンマで区切って入力します。単体相も同じ擬ポテンシャル・汎関数で計算してください。</p>
      <p v-if="hull?.error" role="alert" class="problem">
        <template v-if="hull.error==='pure'">すべての構成元素の単体相を入力してください。</template>
        <template v-else>化学式・構成元素・数値を確認してください。1 相 20 原子、最大 500 相です。</template>
      </p>
      <template v-else-if="hull">
        <div class="energy-row"><span>入力した相と候補から求めた距離</span><strong>{{hull.above.toFixed(2)}} meV/atom</strong></div>
        <p class="hint">競合相の最低エネルギー　{{hull.floor.toFixed(5)}} eV/atom</p>
        <p class="hint">原子数基準の相分率　{{hull.mixture.map(x=>x.name+' '+(x.fraction*100).toFixed(2)+'%').join(' + ')}}</p>
      </template>
      <p class="hint">競合相が不足すると過小評価になります。0 でも安定性は保証されません。 <a href="#energy-method">計算方法</a></p>
    </template>
    <h4>同じ組成の既知相（参考値）</h4>
    <p v-if="loading" class="hint">読み込み中</p>
    <p v-else-if="failed" class="hint">参照データを読み込めませんでした。</p>
    <template v-else-if="references.length">
      <p class="hint">Alex-MP-20 の収録値です。空間群が一致しても生成構造には代入できません。</p>
      <div class="known">
        <div class="energy-row" v-for="[sg,energy,id] in references" :key="id">
          <span>{{formatGroup(sg)}}　<small>{{id}}</small></span><strong>{{energy.toFixed(2)}} meV/atom</strong>
        </div>
      </div>
    </template>
    <p v-else class="hint">同じ組成の参照構造は未収録です。</p>
  </details>
</section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.energies{font-size:14px;margin-top:20px}
.single{border:0;padding:0}.single summary{font-size:16px}.energy-head label{flex:1 1 180px;min-width:0}.energy-head select,.energy-head input{display:block;margin-top:4px;min-width:0}
.energy-head,.energy-row,summary span{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
h3,h4{font-weight:650;font-size:16px;margin:0}
.energy-row{padding:8px 0;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
.energies .hint,.energies label{font-size:13px;line-height:1.65;margin:9px 0}
progress{display:block;accent-color:var(--accent);width:100%}
details{border-top:1px solid var(--line);padding:10px 0 0;margin-top:12px}
summary{cursor:pointer;font-weight:650;font-size:15px}
summary span{display:inline;margin-left:8px;color:var(--accent)}
h4{font-size:14px;margin:14px 0 6px}
textarea{display:block;width:100%;margin-top:6px;border:1px solid var(--line);border-radius:7px;background:var(--vp-c-bg);padding:8px;font:14px/1.5 monospace;resize:vertical}
.known{max-height:235px;overflow:auto}
small{color:var(--muted)}
</style>
