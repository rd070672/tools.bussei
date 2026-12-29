---
layout: page
sidebar: false
aside: false
title: 磁壁幅と交換長の計算
description: 交換スティフネス、有効磁気異方性定数、飽和磁化から磁壁幅と交換長を求めます。
tool: domain-wall
---

<script setup>
import ToolPanel from '../.vitepress/theme/tools/ToolPanel.vue'
</script>

<ToolPanel>

## 磁壁幅と交換長の計算式

初期値では磁壁幅パラメータ Δ は 10 nm、色帯の幅 δ は 31.4 nm、静磁交換長は 4.99 nm です。有効異方性定数だけを 100 から 400 kJ/m³ に変え、どの長さが半分になるかを確かめます。

色帯の外でも磁化は回転します。図の幅は中心の傾きから定義した値です。[Notes｜180° 磁壁の式とセル寸法の決め方](https://notes.bussei.jp/calc/llg#wall) ・ [マイクロ磁気計算で試す](/tools/micromagnetics)

[交換長の定義（NIST、17ページ）](https://math.nist.gov/oommf/oommf_tutorial/oommf_tutorial-20200602.pdf#page=17) ・ [磁壁幅の定義（Shepley、24ページ）](https://etheses.whiterose.ac.uk/id/eprint/11758/1/Thesis_PMShepley_final.pdf#page=24) ・ [磁気異方性定数の測定](https://notes.bussei.jp/exp/magnetic-torque)

</ToolPanel>
