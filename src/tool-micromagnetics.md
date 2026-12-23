---
layout: page
sidebar: false
aside: false
title: マイクロ磁気シミュレーション
description: 自由エネルギーの項を選んで薄膜の磁化反転を計算します。面内磁化を矢印で、選んだ磁化成分を色で表示します。
toolPath: /tools/micromagnetics
---
<script setup>
import Micromagnet from '../.vitepress/theme/tools/Micromagnet.vue'
</script>

<Micromagnet>

## 円盤の磁化反転を読む

初期例は直径96 nm、厚さ3 nmの円盤です。各セルの磁化を球面上でランダムに配置し、−2 T の磁場で −x 方向にそろえます。33.6 ps で外部磁場を +2 T に切り替え、168 ps まで計算します。磁場を切り替える瞬間も磁化は連続ですが、ゼーマンエネルギーは変化します。

矢印は面内への射影です。色を mₓ にすると左右の反転、mᵧ にすると面内の回転、m𝓏 にすると面外への傾きが見えます。グラフの橙色の破線は磁場の切替時刻です。平均 mₓ の符号が変わる時刻との差に注目してください。

## 自由エネルギーと実効磁場

単位磁化を m、飽和磁化を Mₛ とします。チェックした項のエネルギー密度を足し、体積積分した自由エネルギー F の変分から実効磁場を求めます。

$$
\mathbf B_{\rm eff}=-\frac{1}{M_s}\frac{\delta F}{\delta\mathbf m},
\qquad F=\int_V f\,dV .
$$

標準の4項は交換、反磁場、磁気異方性、ゼーマンエネルギーです。反磁場は試料自身の磁化が作るため、エネルギーの二重計数を避ける係数 1/2 が付きます。

$$
f_0=A|\nabla\mathbf m|^2-\tfrac12 M_s\mathbf m\cdot\mathbf B_{\rm d}
+f_{\rm an}-M_s\mathbf m\cdot\mathbf B_{\rm ext}.
$$

一軸異方性には軸 e を指定します。立方晶では結晶軸を計算軸 x、y、z に合わせ、一次の異方性定数を使います。形状異方性は反磁場に含まれます。

$$
\begin{aligned}
 f_{\rm u}&=K_u[1-(\mathbf m\cdot\mathbf e)^2],\\
 f_{\rm c}&=K_1(m_x^2m_y^2+m_y^2m_z^2+m_z^2m_x^2).
\end{aligned}
$$

## 磁気弾性・界面相互作用

「Fe 自由膜の磁化回転と磁歪」で磁場を y 方向にかけ、εxx と εyy の入れ替わりを確認できます。次に基板拘束を選び、面内ひずみをゼロにして平均応力を比較してください。磁化によって生じる変形が磁歪、ひずみや応力による磁化の変化が逆磁歪です。

立方晶の微小ひずみを膜全体で一様とし、磁化方向に依存しない体積磁歪を除きます。せん断はテンソル成分で、工学せん断ひずみの半分です。

$$
\begin{aligned}
 f_{\rm el}&=\tfrac12 C_{11}\sum_i\varepsilon_{ii}^2+
 C_{12}\sum_{i<j}\varepsilon_{ii}\varepsilon_{jj}
 +2C_{44}\sum_{i<j}\varepsilon_{ij}^2,\\
 f_{\rm me}&=B_1\sum_i\varepsilon_{ii}(m_i^2-1/3)
 +2B_2\sum_{i<j}\varepsilon_{ij}m_i m_j .
\end{aligned}
$$

自由膜では平均応力がゼロになるように、Heun 法の予測・修正の各段階で次のひずみを求めます。山括弧は磁性セル全体の平均です。反平行な磁区の磁化が相殺しても、磁歪は残り得ます。

$$
 \varepsilon_{ii}^*=-\frac{B_1(\langle m_i^2\rangle-1/3)}{C_{11}-C_{12}},\qquad
 \varepsilon_{ij}^*=-\frac{B_2\langle m_i m_j\rangle}{2C_{44}}\quad(i\ne j).
$$

基板拘束では xx、yy、xy を指定し、平均応力の zz、yz、zx 成分をゼロとします。こうして求めた実ひずみを各セルの有効磁場に戻します。

$$
 B_{{\rm me},i}=-\frac{2}{M_s}
 \left(B_1\varepsilon_{ii}m_i+B_2\sum_{j\ne i}\varepsilon_{ij}m_j\right).
$$

双方向計算のエネルギーには弾性エネルギーも含めます。全ひずみ固定では従来どおり磁化に依存する項だけを加えます。膜内の局所変位、曲げ、弾性波の伝搬は解きません。時系列 CSV には双方向計算時の自由磁歪・実ひずみ（ppm）と平均応力（MPa）を出力します。

Fe と Ni の弾性定数は[単結晶の弾性定数表 2.2](https://escholarship.org/content/qt8dr996t7/qt8dr996t7.pdf?t=prk09x#page=55)を使用します。パーマロイでは Ni の値を仮置きしています。[磁歪と磁気弾性定数の換算](/tools/magnetostriction) も参照してください。

[界面DMI（ジャロシンスキー・守谷相互作用）](https://arxiv.org/abs/1310.0666) は磁化の回転方向を選ぶ相互作用です。ここでは膜法線を +z とし、次式で D の符号を定義します。試料内の隣接セル対だけを用い、端のトルクも計算します。界面垂直異方性は両界面の合計値 Kₛ を膜厚 t で割ったものです。

$$
\begin{aligned}
f_{\rm DMI}&=D\sum_{i=x,y}(m_z\partial_i m_i-m_i\partial_i m_z),\\
f_{\rm s}&=\frac{K_s}{t}(1-m_z^2).
\end{aligned}
$$

## 材料定数と計算の限界

パーマロイは [NIST µMAG 標準問題4](https://www.ctcms.nist.gov/~rdm/std4/spec4.html) の値を採用し、磁気弾性係数は未指定のためゼロにしています。Fe・Ni の Mₛ、A、K₁ は [材料定数表 4.1](https://d-nb.info/972621032/34#page=30)、室温の B₁、B₂ は [Sander の表4](https://www-old.mpi-halle.mpg.de/mpi/publi/pdf/5432_04.pdf#page=14) に基づきます。α、D、Kₛ、ひずみ、磁場は例示値です。

Landau–Lifshitz–Gilbert 方程式を正規化付きの2次Heun法で積分します。磁気回転比の大きさは 1.7608596 × 10¹¹ rad/(s T) です。

$$
\frac{d\mathbf m}{dt}=-\frac{|\gamma|}{1+\alpha^2}
\left[\mathbf m\times\mathbf B_{\rm eff}
+\alpha\mathbf m\times(\mathbf m\times\mathbf B_{\rm eff})\right].
$$

孤立薄膜を厚さ方向に1層、面内最大64 × 64セルで扱います。反磁場は長辺32分割までは直接和、それ以上はゼロ埋めFFTで計算します。熱揺らぎは含みません。[交換長](/tools/domain-wall) より細かい格子や半分の時間刻みでも結果を比較してください。

CSVの座標原点は試料中心です。時系列には初期状態、磁場切替時点と最終状態を含めます。時刻は ps、外部磁場は mT、エネルギー密度は J/m³ です。

[反磁場係数の計算](/tools/demag) ・ [Abert et al. の有限差分法と反磁場テンソル](https://arxiv.org/abs/1411.7188) ・ [NIST OOMMF](https://math.nist.gov/oommf/)

</Micromagnet>
