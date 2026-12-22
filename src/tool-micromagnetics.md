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

磁気弾性は一様なひずみを指定する立方晶モデルです。入力した百分率を無次元量に変換します。せん断成分はひずみテンソルの成分です。弾性平衡や磁化からひずみへの逆作用は解きません。

$$
 f_{\rm me}=B_1\sum_i\varepsilon_{ii}m_i^2
 +2B_2\sum_{i<j}\varepsilon_{ij}m_i m_j .
$$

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
