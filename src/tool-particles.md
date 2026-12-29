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

鎖ごとに重心まわりの慣性半径テンソル $G$ を計算し、相対形状異方性 $\kappa^2$ を鎖平均します。球対称なら 0、直線状なら 1 です。特性比 $C_n$ は末端間距離の二乗平均を、鎖あたりの結合長二乗和の平均で割った値です。

$$
\kappa^2=\frac{3\,\mathrm{tr}(G^2)}{2\,(\mathrm{tr}\,G)^2}-\frac12
$$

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

ストークス・アインシュタイン式 $D=k_BT/(3\pi\eta d)$ により粒径、溶媒粘度、温度から時間を秒に換算します。近接距離は 1.15 d です。最大集団はこの距離でつながった粒子群のうち、最大のものが占める個数割合です。重なりには調和反発を加えます。流体を介した粒子間相互作用と長距離の周期像の総和は省略しています。

</section>

<section v-show="mode==='colloid'">

### 無機コロイドの凝集

[DLVO 理論](https://link.springer.com/article/10.1007/s40571-014-0007-6)の非遅延 Hamaker 球間積分に、等電位球の Hogg–Healy–Fuerstenau 反発を重ねます。$s=r/d,\ \lambda=\lambda_D/d$ とします。

$$
U=B\ln(1+e^{-(s-1)/\lambda})-\frac{A_H}{6}
\left[\frac{1}{2(s^2-1)}+\frac{1}{2s^2}+\ln(1-s^{-2})\right]
$$

入力は両係数を熱エネルギーで割った値です。電気二重層は低電位・薄い二重層を仮定します。表面間隔 0.04 d 以下は接線で延長し、重なりに調和反発を加えます。2 d までの最後の 0.25 d で相互作用を滑らかに打ち切ります。短距離の付着量はこの正則化に依存します。

</section>

<section v-show="mode==='magnet'">

### 磁性粒子の鎖状集合

各粒子に固定長の磁気モーメントを与え、並進と回転を独立した熱雑音で積分します。$\mathbf u_i$ はモーメントの単位ベクトル、$\mathbf n$ は中心間方向です。外場は z 方向です。

$$
\frac{U_{ij}}{k_BT}=\frac{\lambda}{(r/d)^3}
[\mathbf u_i\cdot\mathbf u_j-3(\mathbf u_i\cdot\mathbf n)(\mathbf u_j\cdot\mathbf n)],
\quad \lambda=\frac{\mu_0\mu^2}{4\pi d^3 k_BT},\quad H^*=\frac{\mu B}{k_BT}
$$

[双極子相互作用](https://docs.lammps.org/latest/pair_dipole.html)の勾配から力とトルクを計算します。回転拡散係数は $D_r=3D/d^2$ とし、接平面で更新してから規格化します。カットオフは 3 d とセル辺長の 0.499 倍の小さい方です。長距離和、粒子内部の磁化反転や磁区は含みません。

$$
M^*=\langle u_z\rangle,\qquad S=\left\langle(3\cos^2\theta-1)/2\right\rangle
$$

θ は粒子中心間のベクトルと z 軸の角度です。近接対の配向度は平行で 1、等方的な分布で平均 0、直交で −0.5 です。近接対がない時点は便宜上 0 とします。交流では計算時間全体に指定周期数の余弦波を加えます。

</section>

<section v-show="['powder','sinter','electrode'].includes(mode)">

## 粉末の接触と個別要素法

圧粉と電極は等径球の並進・回転を解きます。[Hertz 接触](https://docs.lammps.org/latest/granular_normal_models.html)と[Mindlin 型の接線変位履歴](https://docs.lammps.org/latest/granular_tangential_models.html)を用い、接線力を Coulomb 上限で制限します。$u$ は重なり、$R^*=d/4$ です。

$$
F_n^\mathrm{el}=\frac43 E^*\sqrt{R^*}u^{3/2},\qquad
k_t=8G^*\sqrt{R^* u},\qquad |F_t|\leq\mu F_n
$$

弾性率は同材の二球から合成します。力の単位は $F_0=Ed^2/[3(1-\nu^2)]$、時間単位は $\sqrt{md/F_0}$ です。減衰力は相対速度と重なりの 1/4 乗に比例し、全体にも速度減衰を加えます。接触圧力は粒子間力のビリアルを体積の 3 倍で割った値です。公称充填率は重なりを差し引きません。大変形・塑性変形や破砕の予測には適用できません。

</section>

<section v-show="mode==='sinter'">

### 焼結時のネック成長と緻密化

等温の粘性流動を対象に、[Pokluda–Frenkel の二球合体モデル](https://utw10945.utweb.utexas.edu/Manuscripts/1999/1999-035-Steinberger.pdf#page=2)を用います。初期半径 $R$、表面張力 $\gamma$、粘度 $\eta$ から接触後の時間を換算し、$c=\cos\theta$ を 4 次 Runge–Kutta 法で積分します。

$$
t^*=\gamma t/(\eta R),\quad
\frac{dc}{dt^*}=-c\sqrt[3]{(1+c)^2(2-c)/32},\quad
\frac{a}{R}=\sqrt[3]{\frac4{(2-c)(1+c)^2}}
$$

二球の体積を保存してネック半径 $a\sqrt{1-c^2}$ と中心間距離 $2ac$ を求めます。二粒子の収縮率は初期接触からの直接解です。粉末では 1.045 d 以内の粒子対にこの中心間距離を自然長とする粘弾性ばねを置き、圧力で周期セルを緩和します。集団の収縮率には初期配置の緩和も含まれます。多接触部での体積再配分、結晶性粉末の拡散焼結は対象外です。公称充填率が 100% に近づくとすき間が残らないため、$\gamma t/(\eta R)$ は 0.45 までに制限しています。

</section>

<section v-show="mode==='electrode'">

### 電極の導電経路

活物質と、導電助剤やバインダーをまとめた導電相を等径の粒子で表します。許容すき間以内の導電相だけを結び、最大集団に含まれる導電粒子の割合を求めます。周期境界を越えて自分の x 方向の周期像に到達できる経路があれば貫通を 1 とします。有限サイズの影響を調べるには、粒子数とシードを変えてください。

表面間隔 $h$ に対して $G_{ij}=\exp[-\max(h,0)/\ell]/R_c$ とし、指定したすき間を超える辺を除きます。一定電場 $E$ に対する周期電位補正 $v_i$ を前処理付き共役勾配法で求めます。$\Delta x$ は最小像変位です。

$$
\sum_j G_{ij}(E\Delta x_{ij}+v_i-v_j)=0,\qquad
\sigma_x=\frac{\sum_{i<j} G_{ij}(E\Delta x_{ij}+v_i-v_j)^2}{VE^2}
$$

貫通しない場合の導電率はゼロです。接触抵抗と減衰長は実験で校正してください。イオン輸送と電極反応は含みません。

</section>

</ParticleSimulation>
