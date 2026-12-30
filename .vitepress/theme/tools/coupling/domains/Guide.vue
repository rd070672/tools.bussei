<template>
<section>
 <details>
  <summary>磁場中の相分離と磁壁の位置</summary>
  <p>保存例を最初から再生し、組成勾配と磁化勾配を左右に表示します。図を押して座標を固定すると、その位置での濃化と磁化回転の順序を追えます。磁化の矢印は面内成分、色の m∥ は時効磁場方向の成分です。</p>
  <p>重なりは |∇c| と |∇m| の内積を両者のノルムで割った値です。1 に近いほど両勾配の大きい場所が一致します。磁壁のピン止めを判断するには磁場掃引中の磁壁移動も確認します。</p>
  <p>組成の特性長は 2πσ(c) / rms(|∇c|) です。配向度は組成勾配の二乗平均の垂直成分と平行成分の差を和で割った値で、正なら磁場に沿った伸長を示唆します。</p>
 </details>
 <details>
  <summary>組成と磁化の変分連成</summary>
  <p>u = c − ½ · f₀ = a(T − Tc)u²/2 + bu⁴/4 + κ|∇c|²/2<br>
   fₘ = A|∇m|² + K[1 − (m · e)²] − Mₛ m · (Bₐ + Bᵈ/2)<br>
   μ = δF/δc · ∂c/∂t = L∇²μ</p>
  <p>飽和磁化、交換スティフネス、異方性定数を組成で線形補間します。交換項は隣接セルの係数の算術平均を使い、反磁界は直方体セルのテンソルをゼロ埋め FFT で畳み込みます。</p>
  <p>μₘ = A′|∇m|² + K′[1 − (m · e)²] − Mₛ′ m · (Bₐ + Bᵈ)</p>
  <p>反磁界は磁化分布全体に依存します。エネルギーにある 1/2 は組成微分では相殺されます。磁気項を含む化学ポテンシャルの空間差が次の拡散を駆動します。</p>
  <p>∂m/∂t = −γ [m × B + α m × (m × B)] / (1 + α²)</p>
  <p>無流束境界の Cahn–Hilliard 式を離散コサイン変換で半陰的に進め、更新した組成で LLG 式を正規化付き Heun 法で積分します。自由エネルギーが増加すると刻みを細分化します。組成を切り詰めず、許容範囲を超えれば再試行します。</p>
 </details>
 <details>
  <summary>適用範囲と先行研究</summary>
  <p>Fe–Cr–Co の c は FeCo 側への濃化を表す有効組成です。三元系の独立な拡散、温度による磁気定数の変化、弾性、膜厚方向の磁区構造は含みません。各材料の係数は現象観察用です。</p>
  <p>各拡散増分で有限時間だけ磁化を緩和します。物理的な時効時間への換算や磁気平衡は保証されません。格子間隔、時間刻み、磁化緩和時間への依存性を確認してください。</p>
  <p><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5099793/">Phase-field modeling of microstructure evolutions in magnetic materials</a></p>
  <p><a href="https://www.sciencedirect.com/science/article/pii/S0364591626000106">A validated phase-field model for spinodal decomposition in the ternary Fe–Cr–Co system under an external magnetic field</a></p>
  <p><a href="https://www.sciencedirect.com/science/article/pii/S0304885315000153">Computing the demagnetizing tensor for finite difference micromagnetic simulations via numerical integration</a></p>
 </details>
</section>
</template>
<style scoped>
section{margin:26px 0}details{border-top:1px solid var(--line);padding:15px 0}
summary{cursor:pointer;font-weight:650}p{font-size:15px;line-height:1.9;margin-top:12px;overflow-wrap:anywhere}
a{color:var(--accent);text-decoration:underline}
</style>
