---
layout: page
sidebar: false
aside: false
title: X線吸収端と蛍光X線
description: 周期表で元素を選び、吸収端と蛍光線のエネルギーを電子の遷移とともに確認できます。
tool: xray
---

<script setup>
import XrayPanel from '../.vitepress/theme/tools/XrayPanel.vue'
</script>

<XrayPanel>

## 吸収端と蛍光線の読み方

X線を吸収した原子では、内殻電子が空いている状態へ励起される。例えば K 吸収端では 1s 電子が励起され、K 殻に空孔ができる。吸収端の近くでは非占有状態への遷移が現れ、イオン化のしきい値を超えると電子は連続状態へ移る。吸収端の名前は、電子がもともといた殻で決まる。

別の電子が空孔を埋めるときに光子を放出する過程が蛍光X線放出である。鉄の Kα₁ 線では L₃（2p₃/₂）から K（1s）へ電子が移り、L₃ に新たな空孔が残る。K 吸収端の目安は 7,112 eV、放出光子のエネルギーは 6,403.84 eV である。空孔が埋まる際に別の電子が放出されるオージェ過程もある。

蛍光線のエネルギーは、遷移前後の空孔をもつ状態の全エネルギー差で決まる。電子配置の緩和などが影響するため、表の吸収端どうしの差とは必ずしも一致しない。1 keV は 1,000 eV である。

## データと適用範囲

- 吸収端には [XrayDB 4.6.2 の X 線準位表](https://xraypy.github.io/XrayDB/dbschema.html)（[CC0](https://github.com/xraypy/XrayDB/blob/master/LICENSE)）から H～Cf の K・L・M 準位の結合エネルギーを採用した。外殻に近い準位の値は参考値であり、明瞭な吸収端が観測されるとは限らない。
- 蛍光線には [Lawrence Berkeley National Laboratory, X-Ray Data Booklet, Table 1-2](https://xdb.lbl.gov/Section1/Table_1-2.pdf) の Li～Am の主要線を用いた。未収録の線は省略した。軽元素で分離できない Kα 線は総称で示す。価電子帯からの発光にはバンド構造も影響する。
- いずれも元素ごとの代表値である。化学状態や吸収端の定義で値は変わる。特に Na の Kβ₁ のように異なる表の値が近接・逆転する場合、差から準位を推定しない。測定のエネルギー校正には標準試料を用いる。

[理論と測定の解説（SPring-8）](https://support.spring8.or.jp/Doc_workshop/iuss/2011/glass_ceramic-2/kobayashi.pdf) ・ [元素の周期表](https://notes.bussei.jp/elem/table)

</XrayPanel>
