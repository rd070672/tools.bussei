<script setup>
import ElementField from './ElementField.vue'
import {computed,onBeforeUnmount,ref,shallowRef,watch} from 'vue'
import {loadFavorites} from './crystal-ai/favorites.mjs'
import {formula,subscript} from './crystal-ai/analysis.mjs'
import {samples,localModel} from './rietveld-data.mjs'
const props=defineProps({data:Object,sample:Object,low:Number,high:Number,busy:Boolean,problem:String})
const emit=defineEmits(['file','refine'])
const elements=ref('')
const savedOnly=ref(false),running=ref(false),progress=ref(0),error=ref('')
const result=shallowRef(),selected=ref(0)
const current=computed(()=>result.value?.top[selected.value])
const points=curve=>Array.from(curve,(y,i)=>(800*i/(curve.length-1)).toFixed(2)+','+(104-y).toFixed(2)).join(' ')
let worker
function stop(){
  worker?.terminate()
  worker=null
  running.value=false
}
function reset(){
  stop()
  result.value=null
  progress.value=selected.value=0
  error.value=''
}
watch(()=>[props.data,props.low,props.high,props.sample.wave,savedOnly.value,elements.value],reset)
onBeforeUnmount(stop)
function search(){
  reset()
  const failed=code=>{
    stop()
    error.value=code==='range'?'照合範囲を 5° 以上にしてください。':code==='flat'?'背景を除いたピークがありません。':code==='empty'?'照合できる構造がありません。':'照合できませんでした。入力データをご確認ください。'
  }
  try{
    let favorites=[]
    try{
      favorites=loadFavorites(window.localStorage).map(({model,seed})=>({...model,
        name:model.name||subscript(formula(model))+' · Seed '+seed}))
    }catch{if(savedOnly.value)return failed('empty')}
    const filter=elements.value.trim().split(/[\s,、]+/).filter(Boolean)
    running.value=true
    worker=new Worker('/tools/crystal/phase.worker.mjs?v='+__TOOLS_VERSION__,{type:'module'})
    worker.onerror=()=>failed()
    worker.onmessage=({data})=>{
      if(data.count){progress.value=data.count;return}
      if(data.error){failed(data.error);return}
      result.value=data.result
      stop()
    }
    worker.postMessage({data:{x:props.data.x,y:props.data.y},low:props.low,high:props.high,
      wave:props.sample.wave,samples:samples.map(localModel),favorites,onlySaved:savedOnly.value,filter})
  }catch{failed()}
}
</script>
<template>
<section id="identify">
  <div class="heading">
    <h2>粉末XRDの相同定</h2>
    <span v-if="data">{{data.file||sample.name}}　λ = {{sample.wave}} Å</span>
  </div>
  <p>既知の相を選ぶ前に、実測図を収録構造やお気に入りの計算図と照合できます。{{sample.base?'構造の引き継ぎ時は表示中の波長を使用します。':'手元のデータは Cu Kα 用です。'}}</p>
  <div class="actions">
    <label class="upload">測定データを開く
      <input type="file" aria-label="測定ファイルを選択" accept=".xy,.csv,.dat,.txt,.raw" @change="emit('file',$event)">
    </label>
    <div>構成元素<ElementField v-model="elements" label="構成元素" multiple/></div>
    <label><input type="checkbox" v-model="savedOnly"> お気に入りのみ</label>
    <button v-if="running" class="search" @click="stop">中止</button>
    <button v-else class="search" :disabled="!data||busy" @click="search">相候補を検索</button>
  </div>
  <details><summary>対応ファイルと測定点の条件</summary><p>先頭2列が 2θ（度・昇順）と強度の XY・CSV・DAT・TXT に対応します。100〜30,000 点、2 MB 以下です。LaB₆ の原本 RAW も読み込めます。3〜150° 内に 10° 以上の測定範囲が必要です。</p></details>
  <p>元素欄が空なら全組成を調べます。周期表で複数選ぶか「Hf O」のように入力すると、構成元素が一致する候補だけを照合します。</p>
  <label v-if="data?.file&&!sample.base" class="manual">精密化モデルを直接選択
    <select :disabled="busy" value="" @change="emit('refine',Number($event.target.value));$event.target.value=''">
      <option value="" disabled>モデルを選ぶ</option>
      <option v-for="(s,i) in samples" :key="s.id" :value="i">{{s.name}} · {{s.group}}</option>
    </select>
  </label>
  <p v-if="running" role="status">照合中　{{progress}}</p>
  <p v-if="data&&sample.archive&&!data.file">放射光の実測例には圧力校正用の Au も含まれます。狭い角度域のため、別の相でも高い類似度を示すことがあります。</p>
  <p v-if="error||problem" role="alert">{{error||problem}}</p>
  <template v-if="result">
    <div class="summary"><b>実測（背景補正後）</b><b>{{current.name}}</b>
      <span>{{result.count}} <span>件を照合</span> · {{result.skipped}} <span>件を除外</span></span>
    </div>
    <svg viewBox="0 0 800 108" preserveAspectRatio="none" role="img" aria-label="実測と相候補の比較">
      <polyline :points="points(result.curve)" stroke="var(--accent)"/>
      <polyline :points="points(current.curve)" stroke="var(--ref)"/>
    </svg>
    <div class="ticks"><span v-for="i in 6" :key="i">{{(result.low+(i-1)*(result.high-result.low)/5).toFixed(1)}}°</span></div>
    <div class="center">2θ（°）</div>
    <div class="scroll"><table>
      <thead><tr><th>順位</th><th>相候補</th><th>最強ピーク</th><th>伸縮前</th><th>類似度</th><th>格子の伸縮</th><th>精密化</th></tr></thead>
      <tbody><tr v-for="(item,i) in result.top" :key="i" :class="{active:selected===i}">
        <td>{{i+1}}</td>
        <td><button :aria-pressed="selected===i" @click="selected=i">{{item.favorite?'★ '+item.favorite+'　':''}}{{item.name}}</button></td>
        <td>{{item.max.toFixed(2)}}°</td><td>{{item.raw.toFixed(3)}}</td><td><b>{{item.score.toFixed(3)}}</b></td><td>{{((item.scale-1)*100).toFixed(2)}}%</td>
        <td><button v-if="!sample.base&&item.index!=null&&(data.file||sample.id===samples[item.index].id)" :disabled="busy" @click="emit('refine',item.index)">精密化へ</button><span v-else>照合のみ</span></td>
      </tr></tbody>
    </table></div>
    <p>相候補を押すと伸縮前の回折図を重ねます。類似度は平滑化した強度のコサイン類似度で、格子長を ±2% まで伸縮した最大値です。単相を仮定した候補順位で、相の確定や定量には使えません。</p>
    <p>精密化に進めるのは対応する構造モデルがある場合です。その他の候補は照合のみです。</p>
  </template>
</section>
</template>
<style scoped>
section{--ref:#bf581b;border:1px solid var(--line);border-radius:14px;padding:18px;margin:0 0 20px;scroll-margin-top:90px;font-size:14px}
.dark section{--ref:#ffba7c}
h2{font-size:19px;font-weight:650;margin:0}
.heading,.actions,.summary,.ticks,label{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.heading,.ticks{justify-content:space-between}
.heading span{overflow-wrap:anywhere}
p,.ticks,.center{font-size:13px;color:var(--muted);line-height:1.6;margin:8px 0}
.actions{gap:12px 20px;margin:14px 0}
summary{cursor:pointer;color:var(--accent)}
.actions>div{width:min(100%,250px)}
select{background:var(--vp-c-bg);border:1px solid var(--line);padding:6px 9px;border-radius:7px;color:inherit}
.manual{margin:12px 0}
button,.upload{cursor:pointer;color:var(--accent);font-weight:600;padding:6px 10px;border-radius:8px;background:var(--vp-c-brand-soft)}
button:disabled{opacity:.45;cursor:default}
.upload{position:relative}
.upload input{opacity:0;position:absolute;inset:0;width:100%;cursor:pointer}
.upload:focus-within{outline:2px solid var(--accent)}
.search{background:var(--accent);color:var(--vp-c-bg);padding:9px 16px}
.summary{margin-top:14px;color:var(--accent)}
.summary b+b{color:var(--ref)}
.summary>span{margin-left:auto;color:var(--muted)}
.center{text-align:center}
svg{width:100%;height:170px;border-bottom:1px solid var(--line);margin-top:10px}
polyline{fill:none;stroke-width:1.5;vector-effect:non-scaling-stroke}
.scroll{overflow:auto}
table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:6px 10px;text-align:right;border-bottom:1px solid var(--line)}
td:nth-child(2),th:nth-child(2){text-align:left}
tr.active{background:var(--vp-c-brand-soft)}
td button{background:transparent;padding:3px;text-align:left}
[role=alert]{color:var(--vp-c-danger-1)}
</style>
