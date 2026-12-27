<script setup>
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import ElementPicker from './ElementPicker.vue'
import {standard} from '../../../../src/public/tools/crystal/cell.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'
import {cspSteps} from '../../../../src/public/chemeleon2/csp.mjs'
import {subscript} from './analysis.mjs'
import {discoveryTargets,searchProperties,validateTargets} from './formula.mjs'

defineProps({busy:Boolean})
const emit=defineEmits(['generate'])
const marks=ref({26:'must',52:'must'}),size=ref(3),group=ref(194),maximum=ref(20),units=ref(0)
const substitute=ref(false),pattern=ref('Fe3XTe2'),seed=ref(43),steps=ref(64),count=ref(2)
const targets=ref(discoveryTargets()),guide=ref(false)
const scan=shallowRef(null),loading=ref(false),error=ref(''),filter=ref(''),only=ref(false),page=ref(0),panel=ref(null)
const pageSize=8
const filtered=computed(()=>{
  const q=filter.value.trim()
  const records=scan.value?.records??[]
  const matches=only.value?records.filter(r=>r.match):records
  return q?matches.filter(r=>r.formula.includes(q)||subscript(r.formula).includes(q)):matches
})
const visible=computed(()=>filtered.value.slice(page.value*pageSize,(page.value+1)*pageSize))
const batch=computed(()=>count.value===0?filtered.value.length:Math.min(count.value,filtered.value.length))
let worker
function cancel(){
  worker?.terminate()
  worker=null
  loading.value=false
}
onBeforeUnmount(cancel)
watch([filter,only],()=>page.value=0)
watch([marks,size,group,maximum,units,substitute,pattern,seed,targets],()=>{
  scan.value=null;error.value='';page.value=0
  if(!substitute.value&&count.value===0)count.value=2
},{deep:true})
const errors={
  limits:'元素数・式数と原子数の上限を確認してください。',
  elements:'必須元素と使用可能な元素を確認してください。指定した元素数に合いません。',
  pattern:'X を含む化学式を入力し、X を含めた元素数を指定してください。',
  empty:'該当する組成がありません。空間群、式数、元素、原子数の上限を見直してください。'
}
function search(){
  error.value='';scan.value=null;filter.value='';only.value=false;page.value=0
  if(!Number.isInteger(seed.value)||seed.value<0||seed.value>4294967295){
    error.value='乱数シードは 0～4294967295 の整数で指定してください。'
    return
  }
  let settings
  try{
    settings={marks:{...marks.value},size:size.value,group:group.value,maximum:maximum.value,units:units.value,
      pattern:substitute.value?pattern.value:null,targets:validateTargets(targets.value,true),seed:seed.value}
  }catch(e){error.value=e.message;return}
  const fail=()=>{cancel();error.value='組成候補を検索できませんでした。ページを再読み込みしてください。'}
  try{
    worker??=new Worker(new URL('./joint.worker.mjs',import.meta.url),{type:'module'})
    loading.value=true
    worker.onerror=fail
    worker.onmessage=({data})=>{
      loading.value=false
      if(data.error){
        if(errors[data.error])error.value=errors[data.error]
        else fail()
        return
      }
      scan.value={...data,settings}
      panel.value?.scrollIntoView({block:'nearest'})
    }
    worker.postMessage({scan:settings})
  }catch{fail()}
}
function generate(rows){
  if(!rows.length)return
  const {settings}=scan.value
  if(settings.seed+rows.length-1>4294967295){
    error.value='乱数シードは生成数を含めて 0～4294967295 の整数で指定してください。'
    return
  }
  const plans=rows.map(({formula,z,unit})=>({formula,z,atom:Array(z).fill(unit).flat().sort((a,b)=>unit.indexOf(a)-unit.indexOf(b))}))
  emit('generate',{plans,group:settings.group,prototype:guide.value,steps:steps.value,count:plans.length,
    seed:settings.seed,targets:settings.targets.length?settings.targets:undefined,settings})
}
function download(){
  const csv=['formula,Z,atoms,space_group,composition_gap_eV,composition_abs_mag_density_muB_A3,composition_bulk_GPa,composition_density_g_cm3,within_composition_targets',
    ...filtered.value.map(r=>[r.formula,r.z,r.z*r.unit.length,group.value,...r.values,scan.value.screened?r.match:''].join(','))].join('\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
  a.download='compositions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
</script>

<template>
<div class="discover">
  <section class="pane">
    <h2>探索条件</h2>
    <fieldset :disabled="busy||loading">
      <div class="switch">
        <button type="button" :aria-pressed="!substitute" @click="substitute=false">組成比を探索</button>
        <button type="button" :aria-pressed="substitute" @click="substitute=true">X を置換</button>
      </div>
      <template v-if="substitute">
        <label>置換する元素を X で指定<input id="discovery-pattern" v-model.trim="pattern" maxlength="90" placeholder="Fe3XTe2" spellcheck="false"></label>
        <p class="hint">X には化学式に含まれない元素を順に入れます。同じ式の X は同一元素です。</p>
      </template>
      <ElementPicker v-model="marks"/>
      <div class="pair">
        <label>元素数<select id="discovery-size" v-model="size"><option :value="2">二元系</option><option :value="3">三元系</option><option :value="4">四元系</option></select></label>
        <label>空間群<select id="discovery-group" v-model="group"><option v-for="g in standard" :key="g.n" :value="g.n">No. {{g.n}}　{{spaceSymbol(g.n)}}</option></select></label>
        <label>原子数の上限<input type="number" id="discovery-max" min="2" max="20" v-model.number="maximum"></label>
        <label>式数 Z<select id="discovery-z" v-model="units"><option :value="0">自動（最小）</option><option v-for="i in 20" :key="i" :value="i">{{i}}</option></select></label>
      </div>
      <details open>
        <summary>物性条件（任意）</summary>
        <p class="hint">空欄は制限なし。形成エネルギーと凸包からの距離は構造生成後に判定します。</p>
        <div class="limits"><span></span><b>下限（以上）</b><b>上限（以下）</b></div>
        <div class="limits" v-for="t in targets" :key="t.key">
          <span>{{searchProperties[t.key].label}}<small>{{searchProperties[t.key].unit}}</small></span>
          <input v-for="key in ['lower','upper']" :key="key" v-model.number="t[key]" type="number" step="any" :min="t.key===4?undefined:0"
            :aria-label="searchProperties[t.key].label+' '+(key==='lower'?'≥':'≤')" placeholder="—">
        </div>
      </details>
      <label>乱数シード<input type="number" v-model.number="seed" min="0" max="4294967295"></label>
      <button class="main" @click="search">組成候補を検索</button>
    </fieldset>
    <button v-if="loading" class="action" @click="cancel">検索を中止</button>
    <p v-if="error" class="problem" role="alert">{{error}}</p>
  </section>
  <section class="pane list" ref="panel">
    <h2>組成候補</h2>
    <p v-if="loading" role="status">ワイコフ位置の多重度と組成を照合しています。</p>
    <template v-else-if="!scan">
      <p>必須元素を含む組成のうち、指定した空間群で原子数を満たせる候補を探します。</p>
      <p>例えば Fe と Te を必須にして三元系を選ぶと、第三元素と組成比を探索します。Fe₃XTe₂ の第三元素だけを変えるには「X を置換」を選びます。</p>
      <p class="hint">候補が 10,000 件を超える場合は、シードを使って 10,000 件を抽出します。</p>
    </template>
    <template v-else>
      <p class="summary"><strong>{{filtered.length}} / {{scan.records.length}} 件</strong>
        <button class="action" :disabled="!filtered.length" @click="download">組成 CSV</button></p>
      <p v-if="scan.total>scan.records.length" class="hint"><span>抽出前の候補数</span> {{scan.total.toLocaleString()}} · <span>抽出数</span> {{scan.records.length.toLocaleString()}}</p>
      <p class="hint">表の値は組成からの予測です。構造生成後の値と空間群を改めて確認します。</p>
      <fieldset :disabled="busy">
        <input type="search" v-model="filter" aria-label="組成候補を絞り込む" placeholder="化学式で絞り込み　Fe3GaTe2">
        <label v-if="scan.screened" class="guide"><input type="checkbox" v-model="only">組成からの予測が条件を満たす候補のみ表示</label>
        <div class="scroll">
          <table>
            <thead><tr><th>化学式</th><th>Z</th><th>ギャップ<br>eV</th><th>磁気モーメント密度<br>μB/Å³</th><th></th></tr></thead>
            <tbody><tr v-for="r in visible" :key="r.formula">
              <td><strong>{{subscript(r.formula)}}</strong></td><td>{{r.z}}</td>
              <td>{{r.values[0].toFixed(2)}}</td><td>{{r.values[1].toFixed(4)}}</td>
              <td><button class="action" @click="generate([r])">構造を生成</button></td>
            </tr></tbody>
          </table>
        </div>
        <div class="pages">
          <button class="action" :disabled="!page" @click="page--">前へ</button>
          <span>{{filtered.length?page+1:0}} / {{Math.ceil(filtered.length/pageSize)}}</span>
          <button class="action" :disabled="(page+1)*pageSize>=filtered.length" @click="page++">次へ</button>
        </div>
        <div class="pair">
          <label>生成数<select v-model="count"><option v-for="n in [1,2,4,8,16,32]" :key="n" :value="n">{{n}}</option><option v-if="substitute" :value="0">全件</option></select></label>
          <label>拡散ステップ<select v-model="steps"><option v-for="k in cspSteps" :key="k" :value="k">{{k}}</option></select></label>
        </div>
        <label class="guide"><input type="checkbox" v-model="guide">収録例と一致するときは文献の原子配置を使う</label>
        <p class="hint">対象は Fe₃GaTe₂ と Cu₂ZnSnS₄ の収録条件です。それ以外はワイコフ位置を自動で探します。</p>
        <button class="main" :disabled="!batch" @click="generate(filtered.slice(0,batch))"><span>一括生成</span> ({{batch}})</button>
        <p class="hint">絞り込んだ一覧の先頭から順に生成します。多数の候補は計算に時間がかかります。</p>
      </fieldset>
    </template>
  </section>
</div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.discover{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.52fr);gap:18px;margin:0 0 18px}
.pane{padding:20px;border:1px solid var(--line);border-radius:14px;background:var(--vp-c-bg);min-width:0}
.list{background:var(--vp-c-bg-soft)}
h2{font-size:19px;margin:0 0 16px}
fieldset{padding:0;margin:0;min-width:0;border:0}
.switch{margin-bottom:14px}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}
label{min-width:0}
input,select{width:100%;min-width:0;margin-top:4px}
details{margin:16px 0}
summary{cursor:pointer;font-size:15px;font-weight:650}
.limits{display:grid;grid-template-columns:minmax(0,1.45fr) repeat(2,minmax(0,1fr));gap:6px;align-items:center;font-size:13px;margin-top:6px}
.limits small{display:block;color:var(--muted)}
.limits input{padding:6px;margin:0;height:36px}
.limits b{text-align:center;font-size:12px}
.main{width:100%;background:var(--accent);color:var(--vp-c-bg);border-radius:8px;padding:10px 8px;font-weight:650;font-size:15px;margin:10px 0}
.summary,.pages,.guide{display:flex;gap:10px;align-items:center;justify-content:space-between}
.guide{justify-content:flex-start;cursor:pointer}
.guide input{width:16px;height:16px;accent-color:var(--accent);flex:none}
.scroll{overflow:auto;margin:12px 0}
table{width:100%;border-collapse:collapse;text-align:center;font-size:14px;white-space:nowrap}
th,td{padding:6px 4px;border-bottom:1px solid var(--line)}
th{font-size:12px;line-height:1.4;color:var(--muted)}
td:first-child{text-align:left}
td button{padding:5px 10px}
@media(max-width:820px){.discover{grid-template-columns:minmax(0,1fr)}.pane{padding:14px}table{font-size:12px}th{font-size:10px;white-space:normal}td button{padding:4px 6px}}
</style>
