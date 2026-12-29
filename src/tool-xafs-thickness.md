---
layout: page
sidebar: false
aside: false
title: XAFS測定用の試料厚さ
description: 透過法では吸収端ステップ、蛍光法では飽和強度に対する割合から、試料の厚さと秤量値を求めます。
toolPath: /tools/xafs-thickness
---

<script setup>
import Xafs from '../.vitepress/theme/tools/Xafs.vue'
</script>

<Xafs>

## 透過率と吸収端ステップ

ZrO₂ の Zr K 端と HfO₂ の Hf L₃ 端は、[単斜晶の格子定数（表 I）](https://doi.org/10.1103/PhysRevB.81.085119) と単位胞あたりの化学式単位数 4 を使った密度で計算を始めます。相や空隙に応じて密度と充填率を調整してください。

直径と目標ステップを固定して BN を増やし、試料質量と透過率のどちらが変わるか確認します。ステップ 1 は、端直後の透過率が直前の約 37% になる条件です。[Notes｜面密度とペレットの厚さ](https://notes.bussei.jp/exp/sr-xafs#transmission)

## 蛍光法の厚さ

入射角と出射角は試料面から測ります。初期値の 10% は十分厚い試料の信号を基準にした割合です。[Notes｜薄膜近似との違いと自己吸収](https://notes.bussei.jp/exp/sr-xafs#fluorescence)

白線、粒径、厚さのむらを含まないため、計算した厚さは試作の目安です。[吸収端近傍での注意](https://pml.nist.gov/PhysRefData/Xcom/Text/intro.html)

[透過法の試料調製](https://titan.nusr.nagoya-u.ac.jp/dokuwiki/lib/exe/fetch.php/tabuchi/xafs-school-20210907-1-001.pdf#page=18) ・ [蛍光法と自己吸収](https://docs.xrayabsorption.org/tutorials/XAFS_Fundamentals.pdf#page=24) ・ [XrayDB](https://xraypy.github.io/XrayDB/dbschema.html) ・ [蛍光線の出典](/tools/xray) ・ [h-BN 密度](https://sshade-2.u-ga.fr/data/solid/SOLID_h-BN)

</Xafs>
