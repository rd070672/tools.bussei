---
layout: page
sidebar: false
aside: false
title: 粉末X線回折解析
description: 結晶構造とX線の波長から粉末回折パターンを描き、ピークの面指数と面間隔を調べます。
toolPath: /tools/xrd
---

<script setup>
import StructurePanel from '../.vitepress/theme/tools/StructurePanel.vue'
import { data } from '../.vitepress/theme/tools/xrd.data.js'
</script>

<StructurePanel :source="data">

## 構造から回折ピークを読む

実測した回折図から格子定数やピーク形状を求める場合は、[相同定・リートベルト解析](/tools/rietveld)を使用する。

[結晶構造Viewer](/tools/crystal) と同じ方法で、CIF・POSCAR・XYZ・構造例・手入力から構造を決める。構造ファイルはブラウザ内で処理する。粉末試料では結晶粒の方位が無作為と仮定するため、3D 表示を回転しても回折パターンは変化しない。特定方位での回折には [TEM像・電子回折](/tools/tem) を使う。

体心立方 Fe と Cu Kα₁ を選び、(100) が消え、(110) が約 44.6° に現れることを確かめます。[Notes｜構造因子と体心格子の消滅則](https://notes.bussei.jp/exp/xrd-rietveld#structure)

## ピーク位置と強度

反射を選ぶと、代表の面に平行なセル中央断面が青緑色で表示されます。反射一覧では積分強度、グラフではピークの高さの最大値が 100 です。結晶子径と微視ひずみは入力値です。[Notes｜幅の計算と強度の規格化](https://notes.bussei.jp/exp/xrd-rietveld#profile)

規則配置・ランダム配置の空孔はセルごとに繰り返されます。平均占有率を使う場合との違いを、同じ波長とセルで比較してください。

[粉末回折の計算手順（pymatgen）](https://pymatgen.org/pymatgen.analysis.diffraction.html) ・ [特性X線波長の比較表](https://tigpnano.rcas.sinica.edu.tw/Course/2025_Fall/note/SSP_reciprocal%20lattice%282025%29.pdf#page=24) ・ [XrayDB の Waasmaier 表（H〜Cf）](https://xraypy.github.io/XrayDB/dbschema.html)

<!--@include: ../.vitepress/theme/tools/jarvis.md-->

</StructurePanel>
