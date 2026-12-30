<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref} from 'vue'
import {sameGroup,recordLink} from './sun.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'
const props=defineProps({assessment:Object,group:Number,records:Array,failed:Boolean,running:Object,disabled:Boolean})
defineEmits(['retry','rescan','stop','verify'])
const mesh=ref(2)
const comparison=computed(()=>props.assessment.comparison)
const errors={
  memory:'必要なメモリーがブラウザー内の DFT 計算上限を超えます。',
  shape:'計算セルが DFT の対応範囲外です。',
  geometry:'原子の重なりまたは異常な座標を確認してください。',
  size:'元素数または相数が計算上限を超えます。',
  pure:'単体相が不足しています。',
  scf:'SCF が収束しませんでした。',
  relax:'力または応力が収束しませんでした。',
  dataset:'構造データを取得または検証できませんでした。'
}
function reason(code){
  return String(code).startsWith('element:')?'DFT の未対応元素を含みます。':errors[code]??'計算または構造照合が完了しませんでした。'
}
function download(){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(comparison.value,null,2)],{type:'application/json'}))
  link.download='sun-mp20.json'
  downloadResult(link)
  setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}

const limit=ref(5)
const ordered=computed(()=>[...(props.records??[])].sort((a,b)=>Number(sameGroup(b.sg,props.group))-Number(sameGroup(a.sg,props.group))))
const fields=[
 ['gap','バンドギャップ','eV'],['formation','形成エネルギー','eV/atom'],['above','凸包からの距離','meV/atom'],
 ['mag','磁気モーメント','μB/atom'],['moment','磁気モーメント','μB/f.u.'],['order','磁気秩序',''],
 ['density','密度','g/cm³'],['bulk','体積弾性率','GPa'],['shear','せん断弾性率','GPa'],['young','ヤング率','GPa'],
 ['poisson','ポアソン比',''],['epsilon','静的比誘電率',''],['piezo','圧電係数','C/m²'],['a','a','Å'],['c','c','Å']
]
const status=(flag,yes,no)=>flag===null?'判定不可':flag?yes:no
</script>
<template>
 <section class="sun">
  <h3>安定性・一意性・新規性 <strong v-if="assessment.sun">SUN 候補</strong></h3>
  <div class="checks">
   <span><b>S</b> {{status(assessment.stable,'凸包上','凸包より高い')}}</span>
   <span><b>U</b> {{status(assessment.unique,'今回の候補内で重複なし','同等構造あり')}}</span>
   <span><b>N</b> {{status(assessment.novel,'収録範囲で未登録','既存構造と一致')}}</span>
  </div>
  <p v-if="!comparison" role="status">周期構造を照合中です。</p>
  <p v-else-if="comparison.error" role="alert">{{reason(comparison.error)}} <button @click="$emit('rescan')">再試行</button></p>
  <template v-else>
   <p class="hint"><b>{{comparison.hull?'緩和後の構造':'生成時の構造'}}</b> · <span>同じ組成の照合数</span> {{comparison.compared}} (MP-20)</p>
   <p v-if="comparison.duplicates.length"><span>重複候補</span> #{{comparison.duplicates.join(', #')}}</p>
   <p v-if="comparison.matches.length"><span>座標一致</span> <a v-for="id in comparison.matches" :key="id" :href="'https://materialsproject.org/materials/'+id" target="_blank" rel="noopener noreferrer"> {{id}} ↗ </a></p>
   <p v-else-if="assessment.novel===null&&records?.length" class="hint">座標未収録の同組成データがあるため、新規性は未判定です。</p>
   <p v-if="!comparison.hull" class="hint">S は構造緩和と競合相の DFT 計算後に判定します。物性モデルの予測値は判定に使いません。</p>
   <template v-else>
    <p><b>ΔE<sub>hull</sub> {{comparison.hull.above.toPrecision(5)}} meV/atom</b>
     · {{comparison.results.length}} <span>計算相</span></p>
    <p class="hint">PBE · {{comparison.settings.cut.toFixed(2)}} Ry · k {{comparison.settings.mesh}}³ · Fmax {{comparison.results[0].force.toExponential(2)}} eV/Å · σmax {{Math.max(...comparison.results[0].stress.map(Math.abs)).toFixed(3)}} GPa</p>
    <button data-bs-export @click="download">計算条件と全相の結果を保存</button>
   </template>
   <p class="hint">最大 4 元系。計算負荷が高く、完了まで長時間かかる場合があります。 <a href="#sun-check">判定基準と収録範囲</a></p>
   <div class="checks">
    <label>k <select v-model="mesh" :disabled="!!running"><option v-for="k in [2,3,4,6,8]" :value="k" :key="k">{{k}} × {{k}} × {{k}}</option></select></label>
    <button v-if="!running" class="run" :disabled="disabled" @click="$emit('verify',mesh)">構造緩和と DFT 凸包計算を実行</button>
    <button v-else class="run" @click="$emit('stop')">計算を中止</button>
   </div>
   <p v-if="running" role="status">{{running.total?(running.i+1)+' / '+running.total+' · '+running.phase+' · SCF '+running.calls+' · '+running.it+' · '+running.residual.toExponential(2):'競合相を確認中です。'}}</p>
   <p v-if="assessment.failure" role="alert">{{assessment.failure.phase}} {{reason(assessment.failure.error)}} <span>S は未判定です。</span></p>
  </template>
  <p v-if="failed" role="alert">照合データを読み込めませんでした。 <button @click="$emit('retry')">再試行</button></p>
  <p v-else-if="!records">データベースを照合中です。</p>
  <p v-else-if="!records.length">同じ組成の登録がないため、以下に生成構造の予測値を示します。</p>
  <template v-else>
   <h4><span>データベース・文献の参照値</span> ({{records.length}})</h4>
   <p class="hint">同じ組成の情報です。空間群が一致しても原子配置は異なる場合があります。</p>
   <div class="entry" v-for="r in ordered.slice(0,limit)" :key="r.src+r.id">
    <div><a :href="recordLink(r)" target="_blank" rel="noopener noreferrer">{{r.src}} · {{r.id}} ↗</a>
     <span v-if="r.sg">　{{spaceSymbol(r.sg)}} <small v-if="typeof r.sg==='number'">No. {{r.sg}}</small></span>
     <strong v-if="sameGroup(r.sg,group)">空間群一致</strong>
    </div>
    <div class="facts"><template v-for="[k,label,unit] in fields" :key="k"><span v-if="r[k]!=null">{{label}} {{typeof r[k]==='number'?+r[k].toPrecision(5):r[k]}} {{unit}}</span></template></div>
   </div>
   <button v-if="ordered.length>limit" @click="limit+=10">さらに表示</button>
  </template>
 </section>
</template>
<style scoped>
.sun{margin:16px 0;border:1px solid var(--line);padding:14px;border-radius:12px;background:var(--vp-c-bg)}
.sun h3,.sun h4{font-size:16px;margin:0 0 10px}
.sun h4{margin-top:14px}
.checks,.facts{display:flex;gap:6px 14px;flex-wrap:wrap}
.checks span,.entry{font-size:14px}
.checks b,.sun button,.sun a{color:var(--vp-c-brand-1);font-weight:650}
.sun strong{font-size:12px;padding:3px 7px;border-radius:6px;margin-left:6px;background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1)}
.entry{padding:9px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.facts{font-size:13px;margin-top:4px}
.sun .hint{font-size:13px;color:var(--muted);margin:7px 0}
.sun .run,.sun select{padding:6px 10px;border:1px solid var(--line);border-radius:8px;font-size:14px}
.sun .run{background:var(--vp-c-brand-soft)}
.sun button:disabled{opacity:.5;cursor:default}
.sun [role=alert]{font-size:14px;color:var(--vp-c-danger-1)}
</style>