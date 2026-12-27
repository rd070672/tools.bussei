<script setup>
import {computed,ref} from 'vue'
import {sameGroup,recordLink} from './sun.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'
const props=defineProps({assessment:Object,group:Number,records:Array,failed:Boolean,above:Number})
defineEmits(['retry'])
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
   <span><b>S</b> {{status(assessment.stable,'安定候補','安定条件外')}} <small v-if="Number.isFinite(above)">{{above.toFixed(2)}} meV/atom</small></span>
   <span><b>U</b> {{status(assessment.unique,'今回の候補内で重複なし','類似構造あり')}}</span>
   <span><b>N</b> {{status(assessment.novel,'収録範囲で未登録','同じ組成を収録')}}</span>
  </div>
  <p class="hint">未緩和構造での簡易判定です。新物質の発見を保証するものではありません。 <a href="#sun-check">判定基準と収録範囲</a></p>
  <p v-if="failed" role="alert">照合データを読み込めませんでした。 <button @click="$emit('retry')">再試行</button></p>
  <p v-else-if="!records">データベースを照合中です。</p>
  <p v-else-if="!records.length">同じ組成の登録がないため、以下に生成構造の予測値を示します。</p>
  <template v-else>
   <h4>データベース・文献の参照値 ({{records.length}})</h4>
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
</style>