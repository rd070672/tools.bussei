---
layout: page
sidebar: false
aside: false
title: 混合エンタルピーの計算
description: 合金の混合エンタルピーを計算し、指定した組成範囲で最小値と最大値を求めます。
toolPath: /tools/mixing
---

<script setup>
import Mixing from '../.vitepress/theme/tools/Mixing.vue'
</script>

<Mixing>

## 二元系の値から多元系を推定する

元素 $i$ の原子分率を $x_{i}$、元素 $i,j$ を等原子比で混合した液相の混合エンタルピーを $h_{ij}$ とする。二元系の寄与を次式で足し合わせる。単位は原子 1 mol あたりの kJ である。

$$
\Delta H_{\mathrm{mix}}=4\sum_{i<j}h_{ij}x_{i}x_{j},\qquad
\sum_i x_{i}=1
$$

二元等原子比では $4x_{1}x_{2}=1$ となり、表の値に一致する。例えば Fe–Cu の $h_{ij}$ は +13 kJ/mol、Fe–Ni は −2 kJ/mol である。負の寄与が大きいペアは混合によるエネルギー低下に寄与する。

## 組成の探し方

各元素を下限・上限・自由のいずれかに分け、すべての組み合わせについて自由な元素の偏微分が等しくなる組成と境界の頂点を調べる。停留点が連続する場合はその境界でも同じ値を取る。入力した下限・上限と総和を満たす候補の中から、最小値と最大値を選ぶ。表示桁での丸めにより組成の合計が 100 からわずかにずれる場合がある。

下限が 0 なら一部の元素が消える場合がある。例えば Fe–Cu で両元素の下限を 5 at.% にすると、最小値は 5 対 95 または 95 対 5、最大値は 50 対 50 となる。混合エンタルピーだけでは相の安定性を判定できない。固相の結晶構造、温度、配置エントロピー、多体相互作用などを考慮するには自由エネルギーの比較が必要である。

数値表は [matminer の MiedemaLiquidDeltaHf.tsv](https://github.com/hackingmaterials/matminer/blob/main/src/matminer/utils/data_files/MiedemaLiquidDeltaHf.tsv)（0.10.1）から全ペアがそろう70元素を収録した。[数値表の利用条件](/tools/matminer-license.txt) ・ [二元液相の混合熱（Takeuchi・Inoue、2005年）](https://www.jstage.jst.go.jp/article/matertrans/46/12/46_12_2817/_article)

</Mixing>
