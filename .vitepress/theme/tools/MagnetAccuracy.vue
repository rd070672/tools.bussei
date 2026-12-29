<script setup>
import {computed,ref} from 'vue'
const props=defineProps({frames:Array,report:Object})
const component=ref(0)
const fmt=x=>Number(x.toPrecision(4))
const duration=computed(()=>props.frames.at(-1).time)
const x=t=>62+418*t/duration.value
const y=v=>99-68*v
const curve=key=>props.frames.map(r=>x(r.time)+','+y(r[key][component.value])).join(' ')
const upper=computed(()=>props.report.maxField||1)
const rmsY=v=>134-105*v/upper.value
</script>
<template>
 <section class="accuracy">
  <h3>反磁場サロゲートの検証結果</h3>
  <p>同じ初期磁化から通常計算と高速計算を行い、同じ保存時刻で平均磁化を比較します。</p>
  <div class="charts">
   <div>
    <div class="legend">
     <label>平均磁化
      <select v-model="component" aria-label="比較する磁化成分">
       <option v-for="(s,i) in ['mₓ','mᵧ','m𝓏']" :key="s" :value="i">{{s}}</option>
      </select>
     </label>
     <span class="direct">通常計算</span><span class="fast">サロゲート</span>
    </div>
    <svg viewBox="0 0 500 221" role="img" aria-label="平均磁化の時間変化と予測">
     <g v-for="v in [-1,0,1]" :key="v">
      <text x="52" :y="y(v)+5" text-anchor="end">{{v}}</text>
      <path :d="'M62 '+y(v)+'H480'"/>
     </g>
     <polyline :points="curve('reference')" stroke="#118a83"/>
     <polyline :points="curve('avg')" stroke="#e27525" stroke-dasharray="6 4"/>
     <text x="62" y="190">0</text><text x="480" y="190" text-anchor="end">{{fmt(duration)}}</text>
     <text x="270" y="212" text-anchor="middle">時間 (ps)</text>
    </svg>
    <p><span>平均磁化の最大ベクトル誤差</span>　<b>{{fmt(report.maxMag)}}</b></p>
   </div>
   <div>
    <strong>反磁場のベクトル誤差（RMS）</strong>
    <template v-if="report.samples.length">
     <svg viewBox="0 0 500 221" role="img" aria-label="反磁場の予測誤差の時間変化">
      <text x="62" y="19">μ₀ΔH (mT)</text>
      <path d="M62 29V134H480M62 29H480"/>
      <text x="57" y="34" text-anchor="end">{{upper.toExponential(1)}}</text>
      <text x="54" y="139" text-anchor="end">0</text>
      <circle v-for="r in report.samples" :key="r.time" :cx="x(r.time)" :cy="rmsY(r.rms)" r="3" fill="#9474d9">
       <title>{{fmt(r.time)}} ps · {{fmt(r.rms)}} mT</title>
      </circle>
      <text x="62" y="158">0</text><text x="480" y="158" text-anchor="end">{{fmt(duration)}}</text>
      <text x="270" y="180" text-anchor="middle">時間 (ps)</text>
     </svg>
     <p><span>検証点数</span>　{{report.samples.length}}　<span>最大 RMS</span>　<b>{{fmt(report.maxField)}} mT</b></p>
     <p><span>反磁場の相対 L² 誤差</span>　<b>{{report.relative==null?'—':fmt(report.relative)+'%'}}</b></p>
    </template>
    <p v-else>予測を使える時点がなく、全て通常計算で評価しました。</p>
   </div>
  </div>
  <p>反磁場の誤差は予測を使った時点から最大 100 点を抽出し、同じ磁化分布を通常計算に入力して求めます。</p>
  <p>計算時間は反磁場を含む LLG 全体の値です。誤差検証用の追加評価、通信、描画は除きます。</p>
 </section>
</template>
<style scoped>
.accuracy{margin:18px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.7}
.charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.charts>div{padding:12px;border:1px solid var(--line);border-radius:10px}
.legend,.legend label,.legend span{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.legend select{width:auto;padding:4px 8px;min-height:30px;font-size:15px}
.legend span:before{content:'';width:21px;border-top:3px solid #118a83}
.legend .fast:before{border-top:3px dashed #e27525}
svg{display:block;width:100%;margin:8px 0}
text{fill:currentColor;font:15px sans-serif}
path{fill:none;stroke:currentColor;opacity:.3}
polyline{fill:none;stroke-width:2.3;stroke-linejoin:round}
p{margin:8px 0}
@media(max-width:850px){.charts{grid-template-columns:1fr}}
</style>
