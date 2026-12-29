---
layout: page
sidebar: false
aside: false
title: XPS結合エネルギーの検索
description: 周期表で元素を選び、X線光電子分光（XPS）の結合エネルギーを調べます。測定したピーク位置から軌道や化学状態の候補を逆引きできます。
toolPath: /tools/xps
---

<script setup>
import Xps from '../.vitepress/theme/tools/Xps.vue'
</script>

<Xps>

## 結合エネルギーの読み方

試料と分析器が電気的に接続され、フェルミ準位がそろっているとき、結合エネルギー $E_{\mathrm{B}}$ は、入射光子のエネルギー $h\nu$、分析器で測った運動エネルギー $E_{\mathrm{kin}}$、分析器の仕事関数 $\phi$ から求める。 $E_{\mathrm{B}}$ の基準はフェルミ準位である。例えば $h\nu=1486.6$ eV、$E_{\mathrm{kin}}=770.0$ eV、$\phi=4.6$ eV なら、下式から $E_{\mathrm{B}}=712.0$ eV となる。

$$
E_{\mathrm{B}} = h\nu - E_{\mathrm{kin}} - \phi
$$

励起源を切り替えると、光子エネルギーより低い準位に表示を絞る。仕事関数や装置の測定範囲、光イオン化断面積まで考慮した検出可否の判定は行わない。グラフは通常の XPS スペクトルと同様、高結合エネルギー側を左に置く。

## ピークを同定するとき

[Notes｜XPS の化学シフトと帯電補正](https://notes.bussei.jp/exp/xps)

例えば Fe の 2p 軌道にはスピン軌道相互作用で分かれた 2p₃/₂ と 2p₁/₂ がある。酸化物では化学シフトに加え、多重項分裂やサテライトも現れる。試料の帯電、校正方法、ほかの元素のピークとの重なりを確認し、複数の線と形状を合わせて判断する。

- [LBNL, X-Ray Data Booklet, Table 1-1](https://xdb.lbl.gov/Section1/Table_1-1.pdf) の H～U の単体準位から正の値を収録した。[基準エネルギー](https://xdb.lbl.gov/Section1/Sec_1-1.html) は金属ではフェルミ準位、半導体では価電子帯上端、希ガスや窒素・酸素などの気体分子では真空準位である。
- 化学状態の表は [Thermo Fisher Scientific の XPS 周期表](https://www.thermofisher.com/us/en/home/materials-science/learning-center/periodic-table.html) から選んだ概数である。単体表とは出典と校正条件が異なる。[H](https://www.thermofisher.com/us/en/home/materials-science/learning-center/periodic-table/non-metal/hydrogen.html) と [He](https://www.thermofisher.com/us/en/home/materials-science/learning-center/periodic-table/noble-gas/helium.html) の値は周期表から参照できる。逆引きでは範囲表示の値に対しては区間までの距離を用いる。
- [NIST XPS Database](https://srdata.nist.gov/xps/) で物質や測定条件を指定し、候補を照合できる。

</Xps>
