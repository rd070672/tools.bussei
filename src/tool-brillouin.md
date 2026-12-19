---
layout: page
sidebar: false
aside: false
title: 逆格子とブリルアンゾーン
description: 代表的な6種類の格子について、第一ブリルアンゾーンと高対称点を結ぶkパスを立体表示します。
toolPath: /tools/brillouin
---
<script setup>
import Brillouin from '../.vitepress/theme/tools/Brillouin.vue'
</script>

<Brillouin>

## バンド図の横軸を立体図で読む

面心立方を選び、Γ → X と Γ → L を見比べてください。どちらも中心から境界に至る経路ですが、X は正方形の中心、L は六角形の中心です。図を回転して、各経路がどの面と交わるか確認できます。

実空間の原始並進ベクトルと逆格子基底は $\mathbf a_i\cdot\mathbf b_j=2\pi\delta_{ij}$ を満たします。原点と周囲の逆格子点との垂直二等分面で囲まれる領域が第一ブリルアンゾーンです。格子定数を2倍にすると対応する逆格子ベクトルの長さは半分になります。

## 計算に使うときの注意

CSVには区間、累積距離、逆格子基底に対する分率座標、直交座標（Å⁻¹）を記録します。不連続な区間の端点では累積距離が同じになります。端点間を補間せず、区間を分けてください。

[Hinuma ほかの規約](https://doi.org/10.1016/j.commatsci.2016.10.015)と[SeeK-path の経路表](https://github.com/materialscloud-org/seekpath/tree/main/seekpath/hpkot/band_path_data)から各格子の代表例を採用しました。入力は慣用格子の格子定数です。原子配置による対称性の低下や空間群の自動判定は扱いません。実際の構造には [SeeK-path](https://www.materialscloud.org/work/tools/seekpath) で原始胞と経路をご確認ください。

</Brillouin>
