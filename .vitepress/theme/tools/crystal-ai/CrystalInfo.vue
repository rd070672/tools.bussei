<script setup>
import {computed} from 'vue'
import {parameters,systemOf,systems} from '../../../../src/public/tools/crystal/cell.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'
import {volume,siteLabel} from './cellFacts.mjs'

const props=defineProps({model:Object,result:Object})
const tolerance=defineModel('tolerance')
const cells=computed(()=>{
  const list=[{base:props.model.base,count:props.model.atoms.length}]
  if(props.result?.number)list.push(props.result)
  return list.map(c=>({...c,params:parameters(c.base),volume:volume(c.base)}))
})
</script>
<template>
<section class="crystal-info">
  <div class="head">
    <h3>最終構造の解析</h3>
    <label>許容距離
      <select v-model="tolerance" aria-label="対称性の許容距離">
        <option v-for="x in [.01,.05,.1,.2]" :key="x" :value="x">{{x.toFixed(2)}} Å</option>
      </select>
    </label>
  </div>
  <div v-if="result?.number" class="group">
    <strong>{{spaceSymbol(result.number)}}</strong> No. {{result.number}}　{{systems[systemOf(result.number)]}}
    <small v-if="Math.abs(result.precision-tolerance)>1e-8"><span>実効許容距離</span> {{+result.precision.toPrecision(3)}} Å</small>
  </div>
  <p v-else-if="!result">対称性を解析中…</p>
  <p v-else-if="result.error==='species'">部分占有または元素未指定のため、空間群を推定できません。</p>
  <p v-else-if="result.error==='size'">空間群の推定は512原子以内のセルに対応しています。</p>
  <p v-else>空間群を推定できませんでした。許容距離を変えてください。</p>
  <div class="cells">
    <div v-for="(c,i) in cells" :key="i">
      <div class="cell-head"><b>{{i?'標準慣用胞':'最終セル'}}</b><span>{{c.count}} <span>原子</span> · {{c.volume.toFixed(2)}} Å³</span></div>
      <dl>
        <div v-for="(k,j) in ['a','b','c','α','β','γ']" :key="k">
          <dt>{{k}}</dt><dd>{{c.params[j].toFixed(j<3?3:2)}}{{j<3?' Å':'°'}}</dd>
        </div>
      </dl>
    </div>
  </div>
  <template v-if="result?.number">
    <details>
      <summary><b>ワイコフ位置（標準慣用胞）</b>　{{result.sites.map(siteLabel).join(' · ')}}</summary>
      <div v-for="(w,i) in result.sites" :key="i" class="site">
        <b>{{siteLabel(w)}}</b><span>サイト対称性</span> {{w.symmetry}}
      </div>
    </details>
    <p>空間群は最終構造から推定しています。標準慣用胞への変換は表示用で、保存・転送する構造は変わりません。</p>
  </template>
</section>
</template>
<style scoped>
.crystal-info{margin-top:18px;border-block:1px solid var(--line);padding:16px 0;font-size:14px;font-variant-numeric:tabular-nums}
.head,.group,.cell-head,.site,label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.head,.cell-head{justify-content:space-between}
h3{font-size:16px;font-weight:650;margin:0}
label{color:var(--muted);font-size:13px;margin:0}
select{width:auto;color:var(--vp-c-text-1);background:var(--vp-c-bg);padding:5px 9px;border:1px solid var(--line);border-radius:6px}
.group{margin:6px 0 10px}
.group strong{color:var(--accent);font-size:21px}
.cells{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,242px),1fr));gap:10px}
.cells>div{padding:10px 12px;border-radius:9px;background:var(--vp-c-bg)}
.cell-head{margin-bottom:8px;font-size:13px}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0}
dt,p,small,.site span{font-size:12px;color:var(--muted)}
dd{margin:0}
details{margin-top:12px;overflow-wrap:anywhere}
summary{cursor:pointer}
.site{margin-top:4px}
.site b{min-width:65px}
p{margin:8px 0 0;line-height:1.6}
</style>
