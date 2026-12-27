<script setup>
import PhaseExtension from './PhaseExtension.vue'
import {extended} from './phase-extensions.mjs'
import {computed} from 'vue'
import {terms,enabled,activeCoefficients} from './phase-energy.mjs'
import {controls,maximum} from './phase-models.mjs'
import {solidControls} from './solidification.mjs'
const {settings:p}=defineProps({settings:Object})
const catalogue=computed(()=>terms(p))
const active=computed(()=>catalogue.value.filter(([key])=>enabled(p,key)))
const functional=computed(()=>{
 const sum=rows=>rows.map(([, ,formula])=>formula).join(' + ').replace(' + −',' − ')||'0'
 if(p.mode==='solid'){
  const solute=([key])=>key==='useMix'||key==='useSoluteGradient'
  return ['fφ = '+sum(active.value.filter(row=>!solute(row))),'fc = '+sum(active.value.filter(solute))+'　μ = δFc/δc']
 }
 const work=p.mode==='martensite'&&extended(p)?' − σ η':''
 return ['F = ∫ [ '+sum(active.value)+work+' ] dA']
})
const fields=computed(()=>activeCoefficients(p))
const control=k=>p.mode==='solid'?solidControls[k]:controls[p.mode==='oxidation'&&k==='diffusion'?'oxygenD':k]
const max=k=>p.mode==='solid'?control(k)[2]:maximum(p,k)
function toggle(k,on){
 p[k]=k==='elastic'?(on?(p.boundary==='closed'?'fixed':'periodic'):'off'):on
}
const motion=computed(()=>{
 if(p.layout)return '∂ηᵢ/∂t = −Lᵢ δF/δηᵢ'
 if(p.mode==='solid')return '∂φ/∂t = −M(θ) δFφ/δφ　∂c/∂t = ∇·(D* q ∇μ)　∂T/∂t = a*∇²T + H ∂h/∂t'
 if(p.mode==='crack')return p.useStrain?'δF/δu = 0　∂d/∂t = max(0, −δF/δd)':'∂d/∂t = max(0, −δF/δd)'
 if(p.mode==='oxidation'&&extended(p)&&p.thermal==='coupled')return '∂φ/∂t = −L δF/δφ　∂C/∂t = D∇²c　C = c + νh(φ)　∂T/∂t = a*∇²T − (ΔH°/C*) ∂h/∂t − λ(T−T₀)'
 if(p.mode==='oxidation')return p.useOxygen?'∂φ/∂t = −L δF/δφ　∂C/∂t = D∇²c　C = c + νh(φ)':'∂φ/∂t = −L δF/δφ'
 if(p.mode==='corrosion')return '∂φ/∂t = −L δF/δφ　∂c/∂t = M∇²(δF/δc)'
 if(p.a==null&&extended(p))return '∂x/∂t = ∇·[M(x)∇(δF/δx)]　v = x = (c−0.5)/0.35'
 return p.a==null?'∂x/∂t = M∇²(δF/δx)　v = x = (c−0.5)/0.35':'∂η/∂t = −L δF/δη　v = η'
})
const guide=computed(()=>{
 if(p.mode==='spinodal'&&extended(p))return '組成依存の移動度 M(x) = 4M₀c(1−c) を使います。'
 if(p.layout)return '粒界幅から w、粒界エネルギーから γ を調整し、粒径の時間変化で移動度を決めます。S = Σᵢηᵢ²。'
 if(p.mode==='solid')return '液相線と分配係数は状態図、拡散係数は対象温度の測定値から決めます。相と溶質には別々の有効ポテンシャルを使います。'
 if(p.mode==='crack')return 'G はせん断試験、Gc は破壊試験から求め、ℓ は損傷帯の幅と格子間隔に合わせます。'
 if(p.mode==='oxidation')return 'R は同じ金属原子数での酸化物と金属の体積比です。密度と化学量論から求めます。B は拘束の強さ、α は界面エネルギーの方位差から設定します。'
 if(p.mode==='corrosion')return '飽和濃度と自由エネルギーの曲率から s と A を決め、溶解速度と拡散係数に合わせて移動度を調整します。'
 return '平衡値と曲率に多項式を合わせ、界面幅から κ、変化速度から移動度を決めます。弾性係数 B には固有ひずみの振幅を含めます。'
})
</script>
<template>
 <section class="energy">
  <slot/>
  <h2>発展方程式</h2>
  <div class="equation">
   <div>{{motion}}</div>
   <div v-for="line in functional" :key="line">{{line}}</div>
  </div>
  <div class="columns">
   <fieldset>
    <legend>自由エネルギーの選択</legend>
    <p v-if="p.mode==='solid'">相の駆動項と溶質の化学ポテンシャルを選びます。</p>
    <p v-else>選択した密度の和を積分して F を求めます。</p>
    <label v-for="[key,label,formula] in catalogue" :key="key" :class="{on:enabled(p,key)}">
     <input type="checkbox" :name="key+'-term'" :aria-label="label" :checked="enabled(p,key)" @change="toggle(key,$event.target.checked)">
     <span>{{label}}</span><span class="formula">{{formula}}</span>
    </label>
    <p>{{guide}}</p>
    <p v-if="p.mode==='oxidation'&&p.useGradient">κ₁ = {{Number((p.kappa*(1+p.anisotropy)).toFixed(4))}}　κ₂ = {{Number((p.kappa*(1-p.anisotropy)).toFixed(4))}}</p>
    <p v-if="p.mode==='oxidation'&&p.useGradient">α = 0 で等方的です。θ は右向きから反時計回りに測ります。</p>
    <p v-if="p.mode==='oxidation'&&p.useExpansion">自由膨張率 100(R−1)h (%) を用いた局所拘束近似です。B = 0 で応力の影響を除けます。</p>
    <p v-if="p.mode==='oxidation'&&!p.useOxygen">酸素の出入りと消費を除き、残した項による相の緩和を計算します。</p>
    <p v-if="!p.useGradient" class="warn">勾配項がないため、界面幅や微細組織が格子に強く依存します。</p>
   </fieldset>
   <PhaseExtension :settings="p"/>
   <div>
    <h2>選択した項の物性値・係数</h2>
    <p v-if="!active.length" role="alert">自由エネルギーを1項以上選択してください。</p>
    <div class="coefficients">
     <label v-for="k in fields" :key="k">{{control(k)[0]}}
      <select v-if="typeof control(k)[1]==='object'" v-model="p[k]" :name="k">
       <option v-for="(name,v) in control(k)[1]" :key="v" :value="v">{{name}}</option>
      </select>
      <input v-else v-model.number="p[k]" type="number" :name="k" :min="control(k)[1]" :max="max(k)" :step="control(k)[3]">
     </label>
    </div>
   </div>
  </div>
  <details class="fold">
   <summary>係数の範囲とモデルの前提</summary>
   <p>単位の記載がない係数は無次元です。初期値は現象を比較するための設定例です。入力範囲は数値計算用の目安です。</p>
   <p v-if="['solid','corrosion','oxidation'].includes(p.mode)">h(φ) = φ²(3−2φ)。二重井戸と等方勾配だけの平衡界面では、界面エネルギーは √(2κW)/6、幅の尺度は √(κ/2W) です。</p>
   <p v-if="p.mode==='solid'">F = 駆動力の係数 × arctan(感度 × u) + 揺らぎ。分配を外すと q = 1 です。μ は選択した溶質項の変分です。</p>
   <p v-if="p.mode==='recrystal'">E は加工粒と新粒の転位密度差に対応するエネルギー差です。</p>
   <p v-if="p.mode==='oxidation'&&extended(p)">ν は酸化物単位量あたりの結合酸素量です。Gᵣ はエネルギーの無次元化に使います。C* は周囲の熱容量を含む有効値です。</p>
   <p v-else-if="p.mode==='oxidation'">ν は酸化物単位量あたりの結合酸素量、cₑ は無応力・平坦界面の平衡値です。D と L は濃度分布と界面位置の時間変化に合わせます。</p>
   <p v-if="p.well&&!(p.mode==='spinodal'&&extended(p))">4次式では g = 0 です。6次式では g を正に保ちます。</p>
   <ul><template v-for="k in fields" :key="k"><li v-if="typeof control(k)[1]!=='object'"><span>{{control(k)[0]}}</span>　{{control(k)[1]}} ～ {{max(k)}}</li></template></ul>
  </details>
 </section>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./simulation-ui.css"></style>
<style scoped>
.energy{border:1px solid var(--line);padding:18px 22px;border-radius:14px;margin-bottom:20px;min-width:0}
.energy h2,legend{font-size:16px;font-weight:650;padding:0}
.equation{font-size:17px;line-height:1.7;margin:6px 0 18px;overflow-wrap:anywhere}
.equation div+div{color:var(--accent);font-size:15px}
.columns,.coefficients{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px}
.columns>.extension{grid-row:2;grid-column:1/-1}
.coefficients{gap:8px 14px;margin-top:10px}
fieldset{min-width:0;padding:0;border:0;margin:0}
.energy p,li{font-size:13px;color:var(--muted);line-height:1.7;margin:6px 0}
fieldset label{display:flex;align-items:center;flex-wrap:wrap;gap:3px 8px;cursor:pointer;border-radius:8px;padding:8px 10px;margin:5px 0;background:var(--vp-c-bg-soft)}
fieldset label.on{background:var(--vp-c-brand-soft)}
fieldset input{appearance:auto;width:16px;height:16px;accent-color:var(--accent);flex-shrink:0}
.formula{margin-left:auto;font-size:14px;overflow-wrap:anywhere}
.coefficients label{display:flex;flex-direction:column;justify-content:end;min-width:0}
.coefficients input,select{margin-top:4px}
.energy .warn{color:var(--vp-c-warning-1)}
@media(min-width:1080px){.columns{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}.coefficients{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){.columns{grid-template-columns:1fr}.energy{padding:14px}.energy label,.formula{font-size:13px}.equation{font-size:15px}}
</style>
