<script setup>
import {computed} from 'vue'
import {fmt} from './front/labels.mjs'
const props=defineProps({kind:String,p:Object,s:Object,cached:Boolean})
const emit=defineEmits(['change'])
const pf=props.kind==='front',alloy=props.kind==='alloy'
const key=pf?'autoHeat':alloy?'autoGradient':'autoElastic'
const auto=computed(()=>props.p[key])
const ml=computed(()=>!alloy&&(pf?props.p.nep:props.p.method==='nep'))
const set=values=>emit('change',{...props.p,...values})
</script>
<template>
 <div class="properties">
  <div class="switches">
   <label><input id="auto-properties" type="checkbox" :checked="!!auto" :disabled="!!p.eam" @change="set({[key]:$event.target.checked})">
    <span v-if="pf">固液の熱源係数を原子計算から推定</span>
    <span v-else-if="alloy">混合エネルギーから勾配係数を推定</span>
    <span v-else>梁の弾性定数を原子計算から算出</span>
   </label>
   <label v-if="ml"><span>NEP89 の力の評価間隔</span>
    <select id="outer" :value="p.outer||1" @change="set({outer:+$event.target.value})">
     <option :value="1">毎ステップ</option>
     <option v-for="n in [2,4,5]" :key="n" :value="n">{{n}} steps · EAM + ΔF</option>
    </select>
   </label>
   <button v-if="alloy" id="gradient-preset" type="button" @click="set({autoGradient:true,n:128,length:16,interval:p.method==='nep'?.02:.05,ell:0})">短波長用の設定</button>
  </div>
  <p v-if="pf&&p.eam">外部 EAM 表では熱源係数を直接指定してください。</p>
  <p v-if="cached">{{pf?'同じ固液参照計算を再利用できます。':'同じ開口履歴の結合力曲線を再利用できます。'}}</p>
  <div v-if="s" class="values">
   <template v-if="pf&&s.thermalK">
    <b>ΔU / (3kᵦ) = {{fmt(s.thermalK)}} K</b>
    <span>σ = {{fmt(s.thermalSD)}} K</span><span>ΔU = {{fmt(s.deltaU)}} eV/atom</span>
    <span>Qₛ / Qₗ = {{fmt(s.qCrystal)}} / {{fmt(s.qMelt)}}</span>
    <span>{{s.refN}} atoms · {{fmt(s.refT)}} K</span>
    <span v-if="s.refReused">参照計算を再利用</span>
   </template>
   <template v-if="!pf&&s.beamE">
    <b>E = {{fmt(s.beamE)}} GPa · ν = {{fmt(s.beamNu)}}</b>
    <span>a₀ = {{fmt(s.aEq)}} Å</span>
    <span>C₁₁ / C₁₂ / C₄₄ = {{fmt(s.c11)}} / {{fmt(s.c12)}} / {{fmt(s.c44)}} GPa</span>
    <span>Δ(K, G, C₄₄, E) ≈ {{fmt(100*s.elasticSpread)}} %</span>
   </template>
   <b v-if="s.gradientK">κ = {{fmt(s.gradientK)}} eV nm²</b>
   <span v-if="s.reused"><span>開口標本の再利用</span> {{s.reused}}</span>
   <span v-if="ml&&s.forceCalls!=null">NEP89 · MD × {{s.forceCalls+(s.refCalls||0)}}</span>
  </div>
  <details v-if="auto||ml">
   <summary>算出方法と近似の範囲</summary>
   <template v-if="pf&&auto">
    <p>同体積の結晶と融液を基準融点の 85% に調温し、8 時点の原子あたりのエネルギー差を平均します。古典固体の熱容量を仮定した熱源係数で、平衡融解熱や定圧熱容量の直接測定とは異なります。</p>
    <p>σ は時点間の標準偏差です。秩序差が 0.25 以下、または標準偏差が推定値の半分以上の場合は停止します。圧力とセルサイズへの依存性も確認してください。</p>
   </template>
   <template v-else-if="alloy&&auto">
    <p>ダイヤモンド構造の最近接対を仮定し、混合エネルギーの対称項と平均組成の格子定数から勾配係数を更新します。界面エネルギーの直接計算ではありません。</p>
    <p>κ = L₀ r₁² / 3 = L₀ a² / 16</p>
    <p>短波長用の設定では 16 nm を 128 分割し、時間刻みを短くして畳み込みを無効にします。移動度は入力値です。</p>
   </template>
   <template v-else-if="!pf&&auto">
    <p>無欠陥 FCC 結晶の静的エネルギーを最小化し、等方伸縮・直交伸縮・せん断から弾性定数を算出します。梁には多結晶の Hill 平均を用います。開口セルは指定格子定数のままです。</p>
    <p>0.5% と 1% のひずみで比較し、最大相対差が 15% 以上なら停止します。有限温度での弾性軟化は含みません。</p>
    <a href="https://docs.materialsproject.org/methodology/materials-methodology/elasticity" target="_blank" rel="noopener">Materials Project · Elasticity</a>
   </template>
   <template v-if="ml">
    <p>間隔が 2 以上のときは EAM で毎ステップを積分し、外側の区間の両端で NEP89 との力の差を半分ずつ反映します。調温時に区間を区切り、開口反力の平均区間では毎ステップ NEP89 を評価します。</p>
    <p>計算速度と誤差は系に依存します。毎ステップ評価でも再計算し、結果の感度を確認してください。</p>
    <a href="https://doi.org/10.1063/1.463137" target="_blank" rel="noopener">Tuckerman et al. · r-RESPA</a>
   </template>
  </details>
 </div>
</template>
<style scoped>
.properties{background:var(--vp-c-bg-soft);border-radius:10px;margin:12px 0;padding:10px 14px;font-size:13px;line-height:1.65}
.switches,.values,.switches label{display:flex;align-items:center;flex-wrap:wrap;gap:6px 18px}
.switches label{gap:7px;font-size:14px;margin:0;color:var(--vp-c-text-1)}
.switches input{width:16px;height:16px;accent-color:var(--vp-c-brand-1);margin:0}
.switches select,.switches button{font:inherit;padding:5px 10px;margin:0;min-height:32px;background:var(--vp-c-bg);border-radius:6px}
.values{font-variant-numeric:tabular-nums;margin-top:6px}
.values:empty{display:none}
.values b,.properties summary,.switches button,.properties a{color:var(--vp-c-brand-1)}
.properties details{margin:5px 0 0;padding:0;background:none;border:none}
.properties summary{cursor:pointer;padding:0;font-size:13px}
.properties p{margin:5px 0;font-size:13px;color:var(--vp-c-text-2);line-height:1.65}
</style>
