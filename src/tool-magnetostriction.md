---
layout: page
sidebar: false
aside: false
title: 磁歪と磁気弾性定数の換算
description: 弾性定数を使って磁歪定数と磁気弾性定数を相互に換算し、磁気弾性エネルギー密度を求めます。
toolPath: /tools/magnetostriction
---

<script setup>
import Magnetostriction from '../.vitepress/theme/tools/Magnetostriction.vue'
</script>

<Magnetostriction>

## 磁歪とエネルギーの関係

磁化方向の単位ベクトルを $\boldsymbol{m}=(x,y,z)$、測定方向の単位ベクトルを $\boldsymbol{n}$ とする。両者は直交座標で指定する。ひずみテンソルを $\varepsilon$ とし、工学せん断ひずみを用いて次の列ベクトルを作る。

$$
e=(\varepsilon_{xx},\varepsilon_{yy},\varepsilon_{zz},2\varepsilon_{yz},2\varepsilon_{xz},2\varepsilon_{xy})^{\mathsf T}
$$

$C$ を弾性定数行列、$q$ を磁化方向と磁気弾性定数から決まる応力の次元をもつ列ベクトルとする。弾性エネルギー密度は $e^{\mathsf T}Ce/2$、磁気弾性エネルギー密度は $q^{\mathsf T}e$ である。和を最小にする自由ひずみは $e=-C^{-1}q$、測定方向の磁歪は $\Delta L/L=\boldsymbol n^{\mathsf T}\varepsilon\boldsymbol n$ となる。平衡時の弾性項は磁気弾性項の $-1/2$ 倍である。したがって、磁気弾性項が −100 J/m³ なら弾性項は +50 J/m³ で、無ひずみ状態からのエネルギー変化は −50 J/m³ である。基板による拘束や磁化方向に依存しないひずみは含めない。

## 結晶系と係数の定義

$X=x^2-1/3$、$Y=y^2-1/3$、$Z=z^2-1/3$ とする。立方晶（空間群番号 207〜230）では $q$ の最初の3成分は $(b_{1}X,b_{1}Y,b_{1}Z)$、残りの3成分は $(b_{2}yz,b_{2}xz,b_{2}xy)$ である。$C$ と $b$ を同じ単位にそろえると、無次元の磁歪定数は次式で与えられる。

$$
\begin{aligned}
\lambda_{100}&=-\frac{2b_{1}}{3(C_{11}-C_{12})}\\
\lambda_{111}&=-\frac{b_{2}}{3C_{44}}
\end{aligned}
$$

六方晶（177〜194）と正方晶（89〜142）は MAELAS の規約を使う。$h=(X-Y)/2$ とすると、$q$ の垂直成分は $(b_{21}Z+b_{3}h,b_{21}Z-b_{3}h,b_{22}Z)$、せん断成分は $(b_{4}yz,b_{4}xz,b_{3}'xy)$ である。六方晶では $C_{66}=(C_{11}-C_{12})/2$、$b_{3}'=b_{3}$ とする。

$$
\begin{pmatrix} C_{11}+C_{12} & C_{13}\\ 2C_{13} & C_{33}\end{pmatrix}
\begin{pmatrix}\lambda^{\alpha 1,2}\\ \lambda^{\alpha 2,2}\end{pmatrix}
=-\begin{pmatrix}b_{21}\\b_{22}\end{pmatrix}
$$

$$
\begin{aligned}
\lambda^{\gamma,2}&=-\frac{b_{3}}{C_{11}-C_{12}}\\
\lambda^{\varepsilon,2}&=-\frac{b_{4}}{2C_{44}}\\
\lambda^{\delta,2}&=-\frac{b_{3}'}{2C_{66}}
\end{aligned}
$$

六方晶では最後の係数は $\lambda^{\gamma,2}$ と等しい。初期値は計算例である。文献の係数を使う際はせん断ひずみの係数と符号を確認する。1 ppm は $10^{-6}$、1 MJ/m³ は 1 MPa である。

[MAELAS の結晶系別の定義と換算式（Nieves ほか）](https://arxiv.org/pdf/2009.01638#page=8)

</Magnetostriction>
