---
layout: page
sidebar: false
aside: false
title: 粗視化・粒子シミュレーション
description: 高分子鎖、無機粒子の凝集、磁場配向、粉末の充填・焼結と導電経路を計算します。
toolPath: /tools/particles
---
<script setup>
import ParticleSimulation from '../.vitepress/theme/tools/particles/ParticleSimulation.vue'
</script>

<ParticleSimulation v-slot="{mode}">

<section v-show="mode==='cg'||mode==='composite'">

## 高分子の粗視化MD

[Kremer–Grest 型のモデル](https://iopscience.iop.org/article/10.1088/0953-8984/2/S/045)では、複数の原子を代表する粒子をビーズと呼びます。各鎖は同じ質量のビーズをつないだ線状高分子です。結合相手は計算中に変わりません。

### ビーズ間の反発と鎖の弾性

$$
\begin{aligned}
U_{\mathrm{WCA}}(r)&=
\begin{cases}
4\varepsilon_{ij}[(\sigma/r)^{12}-(\sigma/r)^6]+\varepsilon_{ij} & r<2^{1/6}\sigma\\
0 & r\ge 2^{1/6}\sigma
\end{cases}\\
U_{\mathrm{FENE}}(r)&=-\tfrac12 KR_0^2\ln[1-(r/R_0)^2]\\
U_{\mathrm{bend}}&=\kappa(1-\cos\theta)
\end{aligned}
$$

反発は全ビーズ対に一度だけ加えます。鎖に沿って隣り合う対には [FENE ばね](https://docs.lammps.org/bond_fene.html)も加えます。ばね定数は 30 ε/σ²、最大伸長は 1.5 σ です。θ は鎖の進行方向の変化角で、直線ならゼロです。曲げ剛性を上げると直線に近い配向が有利になります。

ブレンドは A 鎖と B 鎖を等量含み、ジブロックでは A と B が一本の鎖の中でつながります。非結合 A–B 対だけ反発の強さを変えます。異種接触数は別の鎖の異種ビーズが 1.5 σ 未満にある個数のビーズ平均です。

### 長さと時間の読み方

$$
\tau=\sigma\sqrt{m/\varepsilon},\qquad T^*=k_\mathrm BT/\varepsilon,\qquad
\rho^*=N\sigma^3/V,\qquad P^*=P\sigma^3/\varepsilon
$$

長さ σ、質量 m、エネルギー ε を基準とする換算単位です。実在の樹脂の温度や拡散時間に対応させるには、粗視化の単位と相互作用、摩擦の校正が必要です。

$$
R_g^2=\left\langle\frac{1}{n}\sum_{i=1}^n|\mathbf r_i-\mathbf r_\mathrm{cm}|^2\right\rangle_\mathrm{chains},
\qquad R_e^2=\left\langle|\mathbf r_n-\mathbf r_1|^2\right\rangle_\mathrm{chains}
$$

慣性半径と末端間距離は、各鎖の二乗値を全鎖で平均して平方根を取ります。計算には周期境界を越えても連続する座標を使います。動径分布には結合対も含めます。規則的な初期配置からの短い計算だけで、平衡構造や相分離を判定することはできません。

</section>

<section v-show="mode==='composite'">

### 高分子と無機フィラー

例題では指定した本数の鎖を結合のない等径・等質量の粒子に置き換えます。フィラーは無機材料の有効な相互作用点です。高分子とフィラーの間には WCA の極小距離から 1.5 σ まで滑らかにゼロになる引力井戸を加えます。井戸の深さを変え、フィラー中心から 1.35 σ 未満にある鎖ビーズの割合を比較してください。化学吸着や実在の粒径分布は含みません。

</section>

<section v-show="mode==='magnet'||mode==='colloid'">

## 溶液中の粒子とブラウン動力学

粒径 d と自由拡散係数 D から時間単位を定めます。力は熱エネルギーを粒径で割った単位です。各成分が独立な標準正規乱数を使い、過減衰の運動方程式を積分します。

$$
\tau_B=d^2/D,\qquad
\Delta\mathbf r^*=\mathbf F^*\Delta t^*+\sqrt{2\Delta t^*}\,\boldsymbol\xi
$$

近接距離は 1.15 d です。最大集団はこの距離でつながった粒子群のうち、最大のものが占める個数割合です。重なりには調和反発を加えます。流体を介した粒子間相互作用と長距離の周期像の総和は省略しています。

</section>

<section v-show="mode==='colloid'">

### 無機コロイドの凝集

シリカ分散液などを想定した [DLVO 型の近似](https://link.springer.com/article/10.1007/s40571-014-0007-6) です。等径球の表面間距離 h に対する指数関数の反発と近接時の引力を組み合わせます。

$$
U(h)=B\exp(-h/\ell)-\frac{A_H d}{24h},\qquad h=r-d
$$

発散を避けるため、すき間が 0.04 d より小さい領域は接線で延長します。遮蔽長を 0.03 d と 0.30 d に設定し、同じシードで最終時刻の平均近接数を比較してください。特定の溶液の塩濃度や表面電位には換算していません。

</section>

<section v-show="mode==='magnet'">

### 磁性粒子の鎖状集合

[マグネタイト分散液の磁場誘起構造](https://pmc.ncbi.nlm.nih.gov/articles/PMC4359171/)を題材にしています。全粒子で共通の磁化 m が z 方向の外場に遅れて応答する簡略モデルです。粒子ごとの回転や磁区は解きません。

$$
0.005\,\frac{dm}{dt^*}=\tanh H^*-m,\quad
\frac{U_{ij}}{k_\mathrm BT}=\lambda m^2 \frac{1-3\cos^2\theta}{(r/d)^3},
\qquad S=\left\langle\frac{3\cos^2\theta-1}{2}\right\rangle
$$

θ は粒子中心間のベクトルと z 軸の角度です。近接対の配向度は平行で 1、等方的な分布で平均 0、直交で −0.5 です。近接対がない時点は便宜上 0 とします。交流では計算時間全体に指定周期数の余弦波を加えます。

</section>

<section v-show="['powder','sinter','electrode'].includes(mode)">

## 粉末の接触と個別要素法

等径球の並進運動をばねと粘性減衰で計算します。[法線接触](https://docs.lammps.org/latest/granular_normal_models.html)と[減衰](https://docs.lammps.org/latest/granular_damping_models.html)を用い、摩擦と回転は省いています。粒子質量 m、ばね定数 k とし、接触圧力は粒子間力のビリアルをセル体積の3倍で割ります。

$$
\tau_D=\sqrt{m/k},\quad F_n=\max(0,k(d-r)-c\dot r),\quad
\phi=\frac{N\pi d^3}{6V}
$$

公称充填率は球の重なりを差し引かない量です。圧粉では辺長を線形に縮め、一定体積で緩和します。全体の移動を減衰させ、変位からセルの一様変形を除いています。

</section>

<section v-show="mode==='sinter'">

### 焼結時のネック成長と緻密化

中心間距離が 1.045 d 未満になった対に結合を作ります。結合後の経過時間に対して成長変数 q を増やし、引張にも抵抗するばねの自然長を短くします。セルは接触圧力に応じて等方的に伸縮します。

$$
q=1-\exp(-k_s t^*),\qquad x/R=0.45\sqrt q,\qquad r_0/d=1-sq
$$

短縮率 s がゼロの条件と有限の条件を比べてください。ネックの成長と緻密化の違いを示す現象論モデルです。拡散機構、焼結温度、実時間やネック部の体積移動は計算しません。

</section>

<section v-show="mode==='electrode'">

### 電極の導電経路

活物質と、導電助剤やバインダーをまとめた導電相を等径の粒子で表します。許容すき間以内の導電相だけを結び、最大集団に含まれる導電粒子の割合を求めます。周期境界を越えて自分の x 方向の周期像に到達できる経路があれば貫通を 1 とします。有限サイズの影響を調べるには、粒子数とシードを変えてください。

</section>

</ParticleSimulation>
