---
layout: page
sidebar: false
aside: false
title: Clebsch–Gordan係数の計算
description: 二つの角運動量の合成係数とその二乗を求めます。X線磁気円二色性（XMCD）の例では、L₃・L₂ 端の偏光とスピンごとの遷移を比較できます。
toolPath: /tools/clebsch-gordan
---

<script setup>
import ClebschGordan from '../.vitepress/theme/tools/ClebschGordan.vue'
</script>

<ClebschGordan>

## 偏光と空き状態

L₃ 端で偏光だけを反転し、上向きスピンの割合が 62.5% から 37.5% に変わることを確かめます。次に「スピンに偏りがある例」を選び、L₃ 端と L₂ 端の吸収差を比べます。

同じスピンの全軌道で空き割合が等しいとした相対強度です。実測の線幅や多重項は含みません。[Notes｜偏光ごとの重みと吸収差を計算する](https://notes.bussei.jp/exp/clebsch-gordan#weights)

## 合成係数と選択則

「角運動量の合成」で一重項を選び、二つの射影を入れ替えます。係数の符号と二乗の値を別々に確認してください。

[係数と 3j 記号の関係（NIST）](https://dlmf.nist.gov/34.1) ・ [3j 記号の計算式（NIST）](https://dlmf.nist.gov/34.2) ・ [XMCD の原理（KEK）](https://pfwww.kek.jp/users_info/station_spec/PFuse_XMCD/PFuse_XMCD_abst.html) ・ [スピン別の遷移強度（Dallmeyer）](https://juser.fz-juelich.de/record/873525/files/J%C3%BCl_3870_Dallmeyer.pdf#page=31) ・ [選択則と Clebsch–Gordan 係数](https://notes.bussei.jp/exp/clebsch-gordan) ・ [X線磁気円二色性](https://notes.bussei.jp/exp/sr-xmcd)

</ClebschGordan>
