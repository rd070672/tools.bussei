---
layout: page
sidebar: false
aside: false
title: 組成の換算（at.%・wt.%）
description: 元素と組成を入力し、原子百分率（at.%）と質量百分率（wt.%）を相互に変換します。
tool: composition
---

<script setup>
import ToolPanel from '../.vitepress/theme/tools/ToolPanel.vue'
</script>

<ToolPanel>

## 原子百分率と質量百分率の換算式

元素 $i$ の原子百分率を $x_i$、質量百分率を $w_i$、相対原子質量を $A_i$ とする。原子数から質量に直すには原子量を掛け、質量から原子数の比に直すには原子量で割る。

$$
\begin{aligned}
w_i&=100\frac{x_i A_i}{\sum_j x_j A_j}\\[6pt]
x_i&=100\frac{w_i/A_i}{\sum_j w_j/A_j}
\end{aligned}
$$

分母は全元素について換算した量の合計であり、係数 100 で百分率に直す。例えば Fe と Ni の原子数比が 3 対 1 のとき、質量比は $3\times55.845$ 対 $58.693$ である。Ni は Fe より原子量が大きいため、25 at.% の Ni は約 25.94 wt.% に相当する。

原子量は CIAAW の2024年版簡略表に基づく84元素の代表値である。標準原子量が定められていない元素や、同位体濃縮試料には適用しない。表示値を丸めるため、合計が100%からわずかにずれる場合がある。

[標準原子量の簡略表（CIAAW）](https://www.ciaaw.org/abridged-atomic-weights.htm) ・ [元素の周期表](https://notes.bussei.jp/elem/table)

</ToolPanel>
