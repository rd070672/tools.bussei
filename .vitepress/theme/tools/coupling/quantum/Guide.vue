<template>
 <section class="guide">
  <h2>計算原理と適用範囲</h2>
  <details open>
   <summary>交換結合定数 Jᵢⱼ と交換スティフネス A</summary>
   <p>単位スピン間の各結合を一度数えます。磁化が格子間隔より十分長い距離で緩やかに変化するとき、隣接スピン間のエネルギーを空間勾配の二次まで展開できます。</p>
   <div class="formula">H = −½ Σᵢ Σⱼ≠ᵢ Jᵢⱼ eᵢ · eⱼ<br>
    fₑₓ = Σₐᵦ Aₐᵦ ∂ₐm · ∂ᵦm　　Aₐᵦ = Σⱼ J₀ⱼ Rⱼₐ Rⱼᵦ / (4V)<br>
    Aᵢₛₒ = tr(A) / 3 = Σₛ zₛ Jₛ rₛ² / (12V)
   </div>
   <p>V は磁性原子 1 個あたりの体積です。立方晶の最近接のみでは BCC で A = J₁/a、FCC で A = 2J₁/a です。1 meV/Å = 1.602176634 pJ/m で換算します。</p>
   <p>外部表は 3 列なら等方平均、6 列なら結晶軸ごとの二乗変位の殻平均を使います。係数 ½ なしで両方向を数える文献では二重計数を選びます。スピン長が含まれない定義では先に J に SᵢSⱼ を掛けてください。</p>
  </details>
  <details>
   <summary>平面波 DFT と横スピン応答</summary>
   <p>BCC Fe、FCC Co・Ni の原始胞でスピン分極 SCF を解き、交換相関ポテンシャルの上下スピン差を原子球内で球平均します。s・p・d 部分波に射影し、スピン反転行列要素と占有数差から静的応答を求めます。</p>
   <div class="formula">J(q) ≈ (1/2Nₖ) Σₖₙₘ (fₙ↑ − fₘ↓) |⟨n k ↑| ΔVₓ꜀ |m k+q ↓⟩|² / (εₘ↓ − εₙ↑)</div>
   <p>逆離散フーリエ変換で自己項を除き、周期像の和を最短距離の像に等分します。粗いメッシュでは遠方の寄与が短距離に混入します。殻数と k 点数を独立に変え、減衰 exp(−ηr) を用いた場合も η → 0 での安定性を確認してください。</p>
  </details>
  <details>
   <summary>局所磁化から異方性へのフィードバック</summary>
   <p>電子密度と交換係数は固定します。d 軌道のスピン軌道相互作用には元素別の入力定数を使います。11 方位のバンド自由エネルギーを結晶対称性に従って 6 次まで近似し、別の 4 方位で誤差を検証します。</p>
   <div class="formula">ξ (Fe, Co, Ni) = (55, 70, 80) meV × スピン軌道相互作用の倍率</div>
   <p>往復掃引の Step 0 は初期磁場での保持後です。磁化の射影が符号を変えた場合に限り、各枝で最初のゼロ交差磁場を表示します。</p>
   <p>薄膜は厚さ方向に一様とし、交換・異方性・外場・開境界の反磁界を含む LLG 方程式を適応刻みで解きます。指定間隔で最大トルク点の磁化方向を電子系に戻し、SOC 行列を再対角化します。許容差を超えたときだけ方位を追加し、直前の区間を一度解き直します。</p>
   <p>完全相対論的な非共線 SCF、多副格子、温度ゆらぎは含みません。セル幅を交換長より小さくし、往復掃引では掃引速度による反転磁場の変化を検証してください。</p>
  </details>
  <details>
   <summary>参考文献</summary>
   <ul>
    <li><a href="https://arxiv.org/abs/2204.04169">Durhuus et al. · Plane wave implementation of the magnetic force theorem for magnetic exchange constants</a></li>
    <li><a href="https://doi.org/10.1103/PhysRevB.64.174402">Pajda et al. · Ab initio calculations of exchange interactions, spin-wave stiffness constants, and Curie temperatures of Fe, Co, and Ni</a></li>
    <li><a href="https://doi.org/10.1103/PhysRevB.41.11919">Daalderop et al. · First-principles calculation of the magnetocrystalline anisotropy energy of iron, cobalt, and nickel</a></li>
   </ul>
  </details>
 </section>
</template>
<style scoped>
.guide{margin:28px 0;font-size:15px;line-height:1.85}
.guide details{border-top:1px solid var(--vp-c-divider);padding:13px 0}
.guide summary{font-weight:600;cursor:pointer}
.guide p,.formula{margin:12px 0}
.formula{padding:12px 18px;font:17px/1.85 Georgia,serif;background:var(--vp-c-bg-soft);border-radius:10px;overflow:auto}
.guide a{color:var(--vp-c-brand-1)}
</style>
