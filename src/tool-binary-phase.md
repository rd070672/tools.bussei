---
layout: page
sidebar: false
aside: false
title: 二元系状態図シミュレーション
description: Ag–Cu 系の状態図で平衡相の組成と割合を調べ、仮想合金の融点や相互作用を変えて相境界を比較します。
toolPath: /tools/binary-phase
---

<script setup>
import BinaryPhase from '../.vitepress/theme/tools/BinaryPhase.vue'
</script>

<BinaryPhase>

## 相境界とてこの法則

圧力一定で、横軸は第 2 成分の原子百分率、縦軸は絶対温度である。固相分離は組成の異なる二つの固溶体が共存する領域である。合金全体の組成 $x$ が二相の組成 $x_{1},x_{2}$ の間にあるとき、各相のモル分率 $f_{1},f_{2}$ は物質収支から求まる。

$$
f_{1}=\frac{x_{2}-x}{x_{2}-x_{1}},\qquad f_{2}=1-f_{1}
$$

Ag–Cu 系の Cu 25 at.%、1100 K では、固相は Cu 約 10.6 at.%、液相は約 28.5 at.% である。固相の割合は $(28.5-25)/(28.5-10.6)$ で約 20 % となる。質量百分率の試料には [組成変換](/tools/composition) を使う。

## 計算モデル

B の原子分率を $x$、気体定数を $R$、温度を $T$ とする。相ごとに純成分のギブズエネルギー $G_{A},G_{B}$、配置エントロピー、過剰ギブズエネルギーを足し合わせる。

$$
G=(1-x)G_{A}+xG_{B}+RT[(1-x)\ln(1-x)+x\ln x]
+x(1-x)\sum_{k}L_{k}(1-2x)^{k}
$$

[Ag–Cu の評価（Hayes ほか、1986）](https://doi.org/10.1515/ijmr-1986-771108) と [公開されている熱力学係数](https://github.com/spartrekus/opencalphad-manual-examples/blob/master/database-tdb/agcu.TDB) に従い、FCC 固相は一次、液相は二次までの相互作用係数 $L_{k}$ を使う。両相から純 FCC 成分の線形結合を差し引いても平衡組成は変わらない。[同じ評価に基づく共晶点と他の評価の差](https://data.orchid-project.org/systems/AG-CU.html) も参照されたい。

教材の A–B 系は正則溶体であり、$L_{0}=\Omega$ だけを使う。固相の正の $\Omega$ が大きいほど低温で分離しやすい。各純成分の液相と固相の差は、融解熱 $\Delta H_{m}$ と融点 $T_{m}$ から $\Delta H_{m}(1-T/T_{m})$ と近似する。熱容量差、金属間化合物、他の結晶構造、過冷却は考慮しない。

## 数値の読み方

各温度で自由エネルギーの点群を下から包む凸包を求め、離れた二点を結ぶ辺で共通接線を近似する。図と CSV は 5 K 幅の各区間の中央で求めた平衡であり、CSV の S は固相、L は液相である。狭い相域は格子間隔以下で見落としうる。共晶温度ちょうどでは三相の割合は組成と温度だけでは決まらない。Ag–Cu の「共晶点」は二固相の共通接線に液相が接する温度を二分法で探す。計算値は約 1056.1 K である。組成の刻みや熱力学係数による差があるので、小数点以下は計算上の目安である。

[二元系状態図と自由エネルギーの解説（関西学院大学）](https://ist.ksc.kwansei.ac.jp/~nishitani/Lectures/2005/NewMaterialDesign/PhaseDiagram.pdf) ・ [混合エンタルピー計算](/tools/mixing)

</BinaryPhase>
