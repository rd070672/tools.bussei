<template>
<section>
 <details>
  <summary>観察手順と計算方式</summary>
  <p>再生すると、初期の細かい揺らぎが消え、やがて特定の波長が成長します。組成ヒストグラムの二峰化、構造因子のピーク、結合中心の電子密度差を比較してください。高温条件では組成波が減衰します。</p>
  <p>構造因子は平均組成を表すゼロ波数を除き、動径平均します。検出できる組成波がない場合、ピーク波長は横線で表示します。</p>
  <p>電子密度図では青が負、橙が正の差です。座標は格子定数 a で規格化し、最近接結合の中心を原点にしています。断面の位置は (001) では z/a、(1 −1 0) では (x−y)/(2a) の百分率です。</p>
  <p>NEP89 は SCF を省き、セルのポテンシャルエネルギー・力・圧力を直接計算します。電子密度や電子準位は得られません。標準例は変化を観察しやすいよう方式ごとに条件が異なります。比較時は温度、移動度、時間間隔、安定化係数を揃えてください。</p>
 </details>
 <details>
  <summary>電子状態・混合エネルギー・組成依存性</summary>
  <p>ダイヤモンド格子の二原子基本胞で Si₂、SiGe、Ge₂ を計算します。格子定数は両端を組成で線形補間し、指定した格子ひずみを加えます。DFT は GTH 擬ポテンシャルと平面波で Kohn–Sham 方程式を自己無撞着に解きます。</p>
  <code>E(x) = (1−x)² E(Si₂, a) + 2x(1−x) E(SiGe, a) + x² E(Ge₂, a)</code>
  <code>ΔE = E(x) − (1−x) E(0) − x E(1) ≈ x(1−x) [L₀ + L₁(2x−1)]</code>
  <p>x は Ge 原子分率です。各エネルギーは原子あたりで、DFT では電子占有の幅を含む自由エネルギーを使います。独立な二サイトの確率で平均する近似で、局所緩和や短距離秩序は扱いません。橙の点が計算値、曲線が最小二乗近似です。</p>
  <p>二つの代表組成を挟む計算点で、密度と状態密度を対の確率で平均し、さらに組成間を線形補間します。DOS はセルごとにフェルミ準位を揃えたガウス幅付き表示です。ΔE₅₋₄ は計算した k 点での第5バンド最低値と第4バンド最高値の差です。</p>
 </details>
 <details>
  <summary>保存型相分離と双方向連成</summary>
  <code>g(x) = ΔE(x) + kᵦT [x ln x + (1−x) ln(1−x)]</code>
  <code>μ = ∂g/∂x − κ∇²x　　∂x/∂t = M∇²μ</code>
  <p>周期境界で離散ラプラシアンをフーリエ変換し、勾配項を陰的に積分します。組成範囲または自由エネルギー減少条件に違反すると刻みを半減します。平均組成はゼロ波数成分で保存します。</p>
  <p>試行後の百分位が未計算の区間に入るとセルを追加し、混合エネルギーを再近似して区間の初めから解き直します。計算済みのセルを区間間で再利用します。再利用を選択すると、格子・電子計算条件・組成分割が一致する前回の DFT セルも使用します。再近似で基準が動くため、エネルギー減少は同一係数で区間内を比較します。</p>
  <p>移動度と勾配係数は探索用の入力値です。経過秒数・分離温度は実験予測ではありません。組成分割、格子幅、時間刻み、カットオフ、k 点への依存性を確認してください。</p>
 </details>
 <details><summary>先行研究とモデルの適用限界</summary>
  <p><a href="https://doi.org/10.1103/PhysRevB.44.1663">Bernard &amp; Zunger (1991) · Si–Ge</a></p>
  <p><a href="https://doi.org/10.1063/1.1744102">Cahn &amp; Hilliard (1958) · Interfacial free energy</a></p>
  <p><a href="https://doi.org/10.1038/s43588-026-01009-6">Liang et al. (2026) · NEP89</a> · <a href="/tools/nep89-NOTICE.txt">CC BY 4.0</a></p>
  <p>文献を参考にした探索モデルです。NEP89 は汎用学習済みモデルで、Si–Ge の混合エネルギーを本ツールの DFT に合わせて学習したものではありません。絶対エネルギーは方式間で比較せず、純物質基準の差を比較してください。</p>
 </details>
</section>
</template>
<style scoped>
section{margin:25px 0}details{padding:16px 0;border-top:1px solid var(--line)}
summary{font-weight:650;cursor:pointer}p,code{display:block;font-size:15px;line-height:1.9;margin-top:12px}
code{padding:11px;background:var(--vp-c-bg-soft);white-space:normal;overflow-wrap:anywhere;border-radius:8px}
a{color:var(--accent);text-decoration:underline}
</style>
