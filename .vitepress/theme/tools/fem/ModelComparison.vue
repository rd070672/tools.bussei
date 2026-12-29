<script setup>
import {computed,ref,watch} from 'vue'
import examples from './comparison-examples.json'
import {fieldStats} from './comparison.mjs'
import {fmt} from './view.mjs'

const props=defineProps({mode:String,shape:String,comparison:Object,busy:Boolean,available:Boolean,progress:Number,issue:String})
defineEmits(['compare'])
const data=computed(()=>props.comparison||examples[props.mode][props.shape==='notch'?'custom':props.shape])
const field=ref('mises'),step=ref(0)
const rows=computed(()=>data.value.history)
const delta=([,fem,pred])=>pred-fem
const largest=computed(()=>rows.value.reduce((best,row,i)=>
 Math.abs(delta(row))>=Math.abs(delta(rows.value[best]))?i:best,0))
watch(data,()=>{field.value='mises';step.value=largest.value},{immediate:true})
const row=computed(()=>rows.value[step.value])
const units=computed(()=>field.value==='plastic'?'%':'MPa')
const stats=computed(()=>fieldStats(data.value[field.value]))
const tick=x=>Number(x.toPrecision(3))
function upper(x){
 if(!x)return 1
 const step=10**(Math.floor(Math.log10(x))-1)
 return Math.ceil(x/step)*step
}
const stressTop=computed(()=>upper(Math.max(...rows.value.flatMap(r=>r.slice(1)))))
// Avoid magnifying roundoff when the two linear solutions coincide.
const errorTop=computed(()=>Math.max(1e-9,Math.abs(delta(rows.value[largest.value]))))
const lastStrain=computed(()=>rows.value.at(-1)[0])
const X=r=>76+332*r[0]/lastStrain.value
const Y=y=>157-133*y/stressTop.value
const D=r=>222-29*delta(r)/errorTop.value
const curve=map=>rows.value.map(r=>X(r)+','+map(r)).join(' ')
const fem=computed(()=>curve(r=>Y(r[1])))
const prediction=computed(()=>curve(r=>Y(r[2])))
const difference=computed(()=>curve(D))
function selectStep(event){
 const m=event.currentTarget.getScreenCTM()
 if(!m)return
 const x=new DOMPoint(event.clientX,event.clientY).matrixTransform(m.inverse()).x
 step.value=rows.value.reduce((best,r,i)=>Math.abs(X(r)-x)<Math.abs(X(rows.value[best])-x)?i:best,0)
}
// Both axes use the same interval. One SVG path keeps large meshes inexpensive.
const limit=computed(()=>upper(stats.value.peak))
const dots=computed(()=>{
 const [direct,predicted]=data.value[field.value],s=224/limit.value
 return Array.from(direct,(v,i)=>'M'+(76+v*s).toFixed(2)+' '+(248-predicted[i]*s).toFixed(2)+'h.01').join('')
})
</script>

<template>
 <section class="agreement">
  <div class="source">
   <strong>{{comparison?'入力条件での比較':'検証例（固定条件）'}}</strong>
   <button v-if="!comparison" :disabled="busy||!available" @click="$emit('compare')">
    <span v-if="busy">計算中</span><span v-else>入力条件で比較する</span>
    <span v-if="busy"> {{Math.round(progress*100)}}%</span>
   </button>
  </div>
  <template v-if="!comparison">
   <p v-if="issue" role="alert">{{issue}}</p>
   <p v-else-if="!available" role="alert">入力条件がサロゲートの適用範囲外です。</p>
   <p class="conditions">
    <span v-if="shape==='neck'">幅減少率 30% の絞り付き板。</span>
    <span v-else-if="shape==='circle'">中央に半径 4 mm の円孔を設けた板。</span>
    <span v-else-if="shape==='plain'">穴や絞りのない平板。</span>
    <span v-else-if="shape==='dumbbell'">平行部が長さ 16 mm、幅 10 mm のダンベル形。</span>
    <span v-else-if="shape==='pair'">中心間距離 16 mm、半径 2.6 mm の円孔 2 個を設けた板。</span>
    <span v-else-if="shape==='slot'">全長 15.2 mm、幅 5.2 mm の長穴板。</span>
    <span v-else-if="shape==='diamond'">対角線が 12 mm と 5.2 mm のひし形孔を設けた板。</span>
    <span v-else>上辺中央に深さ 5 mm の切欠きと、半径 2.6 mm の円孔 2 個を設けた板。</span>
    <span>40 × 20 × 1 mm、長さ方向 32 分割、20 増分。E = 200 GPa、ν = 0.30。</span>
    <span v-if="mode==='plastic'">初期降伏応力 250 MPa、硬化係数 2 GPa。0.30% までの応答から 0.23% までを予測しました。</span>
    <span v-else-if="shape==='neck'">多項式の作成に使っていない条件で 0.05% までを予測しました。</span>
    <span v-else>0.025% の弾性解から 0.05% までを換算しました。</span>
   </p>
  </template>
  <div class="charts">
   <div class="chart">
    <h4>公称応力と公称ひずみ</h4>
    <div class="legend"><span>直接 FEM</span><span>サロゲート予測</span></div>
    <svg class="history" viewBox="0 0 442 308" role="img" aria-label="公称応力と予測誤差の履歴" @click="selectStep">
     <text x="76" y="14">σ (MPa)</text>
     <text x="76" y="184">Δσ (MPa)</text>
     <g v-for="t in [0,.25,.5,.75,1]" :key="t">
      <path class="grid" :d="'M76 '+Y(t*stressTop)+'h332 M'+(76+332*t)+' 24v133m0 36v58'"/>
      <text x="68" :y="Y(t*stressTop)+5" text-anchor="end">{{tick(t*stressTop)}}</text>
      <text :x="76+332*t" y="273" text-anchor="middle">{{tick(t*lastStrain)}}</text>
     </g>
     <path d="M76 24V157H408 M76 193V251 M76 222H408" class="axis"/>
     <text x="68" y="227" text-anchor="end">0</text>
     <template v-if="errorTop">
      <text x="68" y="198" text-anchor="end">{{tick(errorTop)}}</text>
      <text x="68" y="256" text-anchor="end">{{-tick(errorTop)}}</text>
     </template>
     <text x="242" y="300" text-anchor="middle">ε (%)</text>
     <polyline :points="fem" class="direct"/>
     <polyline :points="prediction" class="pred"/>
     <polyline :points="difference" class="diff"/>
     <path class="cursor" :d="'M'+X(row)+' 24V251'"/>
     <circle :cx="X(row)" :cy="Y(row[1])" r="5" fill="var(--direct)"/>
     <circle :cx="X(row)" :cy="Y(row[2])" r="3" fill="var(--pred)"/>
     <circle :cx="X(row)" :cy="D(row)" r="4" fill="var(--accent)"/>
    </svg>
    <label class="slider">ε = {{fmt(row[0])}}% <input type="range" v-model.number="step" min="0" :max="rows.length-1" aria-label="比較する負荷ステップ"></label>
    <div class="stat"><span>直接 FEM</span><b>{{fmt(row[1])}} MPa</b></div>
    <div class="stat"><span>サロゲート予測</span><b>{{fmt(row[2])}} MPa</b></div>
    <div class="stat"><span>予測 − FEM</span><b>{{fmt(delta(row))}} MPa</b></div>
   </div>
   <div class="chart">
    <h4>最終ステップの要素別比較</h4>
    <div v-if="mode==='plastic'" class="switch">
     <button :aria-pressed="field==='mises'" @click="field='mises'">ミーゼス応力</button>
     <button :aria-pressed="field==='plastic'" @click="field='plastic'">相当塑性ひずみ</button>
    </div>
    <div v-else class="quantity">ミーゼス応力</div>
    <svg class="parity" viewBox="0 0 348 308" role="img" aria-label="直接 FEM と予測値の散布図">
     <text x="76" y="15"><tspan>予測値</tspan> ({{units}})</text>
     <g v-for="t in [0,.25,.5,.75,1]" :key="t">
      <path class="grid" :d="'M76 '+(248-224*t)+'h224 M'+(76+224*t)+' 24v224'"/>
      <text x="68" :y="253-224*t" text-anchor="end">{{tick(t*limit)}}</text>
      <text :x="76+224*t" y="271" text-anchor="middle">{{tick(t*limit)}}</text>
     </g>
     <path d="M76 24V248H300" class="axis"/>
     <path d="M76 248L300 24" class="identity"/>
     <path class="dots" :d="dots"/>
     <text x="188" y="300" text-anchor="middle">FEM ({{units}})</text>
    </svg>
    <div class="stat"><span>要素数</span><b>{{stats.count}}</b></div>
    <div class="stat"><span>相対 L² 誤差</span><b>{{stats.relative===null?'—':fmt(stats.relative)+'%'}}</b></div>
    <div class="stat"><span>最大絶対誤差</span><b>{{fmt(stats.maxError)}} {{field==='plastic'?'%pt':'MPa'}}</b></div>
    <p v-if="stats.relative===null">FEM 解が全要素でゼロのため、相対誤差は定義できません。</p>
   </div>
  </div>
 </section>
</template>

<style scoped>
.agreement{--direct:#05766c;--pred:#cd5317;line-height:1.6;font-size:14px;color:var(--vp-c-text-1);font-variant-numeric:tabular-nums}
:global(.dark .fem .agreement){--direct:#52d8c8;--pred:#ffa46a}
.source,.stat,.switch,.legend,.slider{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.source,.stat{justify-content:space-between}
.source{margin:16px 0 8px}.source strong{color:var(--accent)}
.conditions{font-size:13px;color:var(--muted);margin:0 0 12px}
.conditions span+span{margin-left:.3em}
.charts{display:grid;grid-template-columns:minmax(0,1.26fr) minmax(0,1fr);gap:14px;margin-top:12px}
.chart{min-width:0;border:1px solid var(--line);border-radius:14px;padding:16px;background:var(--vp-c-bg)}
h4{margin:0;font-size:16px;line-height:1.4}
button{background:var(--vp-c-brand-soft);color:var(--accent);font-size:13px;font-weight:600;padding:6px 10px;border-radius:8px}
button[aria-pressed=true]{background:var(--vp-c-brand-3);color:white}
button:disabled{opacity:.6}
.legend,.quantity,.switch{margin:8px 0;min-height:34px;font-size:13px}
.legend span:before{content:'';display:inline-block;width:24px;border-top:3px solid var(--direct);vertical-align:middle;margin-right:6px}
.legend span+span:before{border-top:3px dashed var(--pred)}
svg{display:block;width:100%;margin:6px auto 12px;overflow:visible}
.history{cursor:crosshair;max-width:520px}.parity{max-width:410px}
text{fill:currentColor;font:14px sans-serif}
path,polyline{fill:none;stroke:currentColor}
.grid{opacity:.12}.axis{opacity:.5}.cursor{stroke-dasharray:3 4;opacity:.55}
.direct{stroke:var(--direct);stroke-width:3.5}.pred{stroke:var(--pred);stroke-width:2.5;stroke-dasharray:7 5}
.diff{stroke:var(--accent);stroke-width:2}
.identity{stroke:var(--pred);stroke-dasharray:6 4;stroke-width:2}
.dots{stroke:var(--direct);stroke-linecap:round;stroke-width:4;opacity:.8}
.slider{font-size:13px;margin:0 0 8px}.slider input{flex:1;min-width:72px;width:110px;accent-color:var(--accent)}
.stat{border-top:1px solid var(--line);padding:5px 0;font-size:13px}
.stat b{color:var(--accent)}
@media(max-width:840px){.charts{grid-template-columns:1fr}.chart{padding:12px}.history text{font-size:16px}}
</style>
