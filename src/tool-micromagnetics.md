---
layout: page
sidebar: false
aside: false
title: マイクロ磁気シミュレーション
description: 薄膜の寸法や形状を変えて、磁化が磁場に応答する様子を調べます。矢印は面内成分、色は面外成分です。
toolPath: /tools/micromagnetics
---
<script setup>
import Micromagnet from '../.vitepress/theme/tools/Micromagnet.vue'
</script>

<Micromagnet>

## 初期条件と想定材料

飽和磁化 800 kA/m、交換定数 13 pJ/m、一軸異方性 0 は [NIST µMAG 標準問題 4](https://www.ctcms.nist.gov/~rdm/std4/spec4.html) のパーマロイ相当の値です。Ni–Fe 系の軟磁性体を想定しており、純鉄の物性値とは異なります。寸法・磁場・減衰定数はこの教材用に設定しています。

初期状態では各セルの単位磁化を球面上で一様に分布させます。シード値を固定すれば同じ初期配置を再現できます。熱揺らぎは含みません。楕円の例で初期磁化だけを渦に変え、2 T の磁場に沿って平均磁化がそろう過程を比較してください。時間刻み 0.025 ps で600ステップ進めると15 psです。

## 円盤に横磁場をかける

円盤の例を選び、磁場を 0 mT と 25 mT に変えて、渦の中心と平均磁化の変化を比較します。最終時刻はステップ数と時間刻みの積です。最終状態が平衡に達したとは限りません。

## 計算法と限界

単位磁化を $\mathbf m$ とし、Landau–Lifshitz–Gilbert 方程式を正規化付きの2次Heun法で積分します。実効磁場はテスラ単位の $\mathbf B_{\rm eff}=\mu_0\mathbf H_{\rm eff}$、磁気回転比の大きさは $1.7608596\times10^{11}$ rad/(s T) です。

$$
\frac{d\mathbf m}{dt}=-\frac{|\gamma|}{1+\alpha^2}
\left[\mathbf m\times\mathbf B_{\rm eff}
+\alpha\mathbf m\times(\mathbf m\times\mathbf B_{\rm eff})\right].
$$

- 交換相互作用は自由境界の最近接差分、反磁場は直方体セル間の相互作用を計算します。長辺32セルまでは直接和、33～64セルは外側にゼロを詰めたFFT畳み込みを使い、どちらも孤立した試料を扱います。一軸異方性のエネルギー密度は $K[1-(\mathbf m\cdot\mathbf e)^2]$ です。異方性定数には形状異方性を含めないでください。
- 厚さ方向は1層、面内は最大64 × 64セルです。曲線境界はセル中心の位置で近似します。温度揺らぎ、DMI、電流、周期境界、厚さ方向の磁化変化は扱いません。
- 寸法は面内5～1,000 nm、膜厚0.5～30 nmです。初期値は教材用です。[交換長](/tools/domain-wall) より細かいセルで分割数を増やし、時間刻みを半減して結果を比較してください。刻みの目安は安定性を保証しません。
- CSVの座標原点は試料中心です。時系列は初期状態と最大100時点を収録します。寸法はnm、時間はps、磁化は規格化値、入力定数は画面と同じ単位です。

[反磁場係数の計算](/tools/demag) ・ [Abert et al. の有限差分法と反磁場テンソル](https://arxiv.org/abs/1411.7188) ・ [NIST OOMMF](https://math.nist.gov/oommf/)

</Micromagnet>
