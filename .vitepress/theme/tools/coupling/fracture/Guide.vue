<script setup>defineProps({d:Boolean})</script>
<template>
<section class="guide">
 <details>
  <summary>観察の手順と物理的な解釈</summary>
  <template v-if="d">
   <p>円孔の縁で最大ミーゼス応力点と最大分解せん断応力点を選び、体積変形とせん断のエネルギー配分を調べます。履歴グラフは現在選んだ要素を追跡します。引張軸は X、結晶の [001] は面外です。</p>
   <p>左端の X 変位を固定し、右端に一様な X 変位を与えます。上下端と穴は自由表面で、1 点の Y 変位を固定します。応力集中比は最大ミーゼス応力を全幅基準の公称応力で割った値です。</p>
   <p>Si の保存例では第 6・12・18・24 増分の最大応力点で直接計算した電子密度を収録しています。それ以外では基本変形の中心差分で密度を一次近似します。追加の直接計算は局所診断用です。</p>
  </template>
  <template v-else>
   <p>Cu の例では、端部反力が下がる区間を選び、初期き裂の先端から健全部に向けて開口、損傷、散逸を読み取ります。MD 図はドラッグで回転し、原子を選ぶと配位数とエネルギー変化が分かります。</p>
   <p>元の上下層にまたがる近接対の数と、下側の固定層から上側へたどれる近接経路を区別します。原子が反対の破面に移ると、近接対を残したまま経路が切れることがあります。</p>
   <p>き裂長さは、初期き裂から連続して損傷閾値を超えた界面節点までを格子間隔単位で数えます。初期き裂長さは最近接節点に丸めます。</p>
  </template>
 </details>
 <details>
  <summary>{{d?'結晶のエネルギー曲線と平面応力':'MD の結合力と界面要素'}}</summary>
  <template v-if="d">
   <p>平面波 DFT または NEP89 で、等方伸縮 η、直交伸縮 d、対称せん断 t の正負の変形を計算します。格子と内部座標は同時にアフィン変形させます。各経路の偶成分を基準体積で割り、隣接するエネルギー差から区間中央の応力を求めます。</p>
   <p>η = tr(ε)/3 · d = (ε₁₁ − ε₂₂)/2 · t = ε₁₂<br>K = F″η/9 · C₁₁ − C₁₂ = F″d/2 · C₄₄ = F″t/4</p>
   <p>W = Wη + Wd + Wt + (C₁₁ − C₁₂)(ε₁₁ + ε₂₂ − 2ε₃₃)²/12</p>
   <p>標本表の h は等方伸縮、d は直交伸縮、s は対称せん断です。DFT の F は電子自由エネルギー、NEP89 の U はポテンシャルエネルギーです。無負荷時の応力集中比は未定義です。</p>
   <p>各 W は区分線形応力の積分です。要素ごとに σ₃₃ = 0 を満たして面外ひずみを消去します。平衡解が標本範囲を出ると、その変形経路の標本を追加し同じ荷重を解き直します。密度差は変形の体積比 J を掛けて電子数の保存を考慮しています。</p>
  </template>
  <template v-else>
   <p>FCC (001) 原子層の面内に周期境界を設け、厚さ方向は真空で隔てます。把持層を対称移動し、可動層の速度 Verlet 積分を続け、保持区間末尾の反力を平均します。温度は速度の再調整で制御します。</p>
   <p>Tⱼ = max(0, min(⟨Fⱼ⟩/A − T₀, δⱼ Tⱼ₋₁/δⱼ₋₁)) · W(κ) = ∫[0,κ] T(δ) dδ</p>
   <p>初期反力を引き、2 増分目から割線剛性の増加を抑えます。反力がゼロに達すると以後の引張反力をゼロとします。開口履歴 κ は各節点で独立です。除荷剛性は T(κ)/κ、散逸は W(κ) − κT(κ)/2 です。圧縮時には初期剛性で接触を近似します。</p>
   <p>平面応力三角形で片腕を解き、もう一方は対称条件で表します。内部自由度を静的縮約し、界面と梁の力を反復してつり合わせます。必要開口が既存の標本を超えるたびに MD を進め、同じ荷重を再評価し、収束時にだけ最大開口を更新します。</p>
  </template>
 </details>
 <details>
  <summary>適用範囲と先行研究</summary>
  <template v-if="d">
   <p>先行研究の逐次的な第一原理計算を参考にした微小ひずみモデルです。内部緩和、高次の混合項、塑性、破壊は含みません。弾性定数は特に k 点・カットオフ・標本間隔に敏感です。標準値は動作例で、定量評価には収束試験が必要です。</p>
   <a href="https://www.sciencedirect.com/science/article/pii/S0020740309001957">DFT-based FEM analysis of nonlinear effects on indentation process in diamond crystal</a>
  </template>
  <template v-else>
   <p>開口型の剥離を対象とする準静的モデルです。開口には可動層の伸びも含まれます。分離仕事は温度、負荷速度、欠陥、把持条件に依存します。き裂の急進時の動力学、混合モード、梁の塑性と大回転は扱いません。</p>
   <a href="https://www.sciencedirect.com/science/article/pii/S0022509606000421">Yamakov et al. (2006) · Molecular-dynamics simulation-based cohesive zone representation of intergranular fracture processes in aluminum</a>
  </template>
  <p><a href="https://doi.org/10.1038/s43588-026-01009-6">Liang et al. (2026) · NEP89</a> · <a href="/tools/nep89-NOTICE.txt">CC BY 4.0</a></p>
 </details>
</section>
</template>
<style scoped>
section{margin:26px 0}details{border-top:1px solid var(--line);padding:15px 0}
summary{cursor:pointer;font-weight:650}p{font-size:15px;line-height:1.9;margin-top:12px;overflow-wrap:anywhere}
a{color:var(--accent);text-decoration:underline}
</style>