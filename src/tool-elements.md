---
layout: page
sidebar: false
aside: false
title: 元素の物性データベース
description: 周期表の色で物性の傾向を調べ、最大3元素の密度や融点、電子配置などを並べて比較できます。
toolPath: /tools/elements
---

<script setup>
import Elements from '../.vitepress/theme/tools/Elements.vue'
</script>

<Elements>

## 物性値の読み方

周期表の濃淡は、収録値の最小から最大までの範囲を示す。電気抵抗率には常用対数と同じ間隔の対数目盛を使う。選択した元素は強調色で示す。密度には気体と凝縮相の値が含まれる。電気抵抗率と熱伝導率は温度、純度や結晶方位に依存するため、設計に使う場合は試料ごとの条件を確認する。

## 出典と収録範囲

- [PubChem 周期表](https://pubchem.ncbi.nlm.nih.gov/periodic-table) の[公開データ](https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON)から、状態、電子配置、酸化数、密度、融点・沸点、半径、電気陰性度、第一イオン化エネルギー、電子親和力を収録した。重元素には予測値を含む。Lr の電子配置と第一イオン化エネルギーは [NIST の元素表](https://physics.nist.gov/cgi-bin/Elements/elInfo.pl?element=103) に従った。最外殻の 7p 電子と相対論効果の関係は[日本原子力研究開発機構の解説](https://www.jaea.go.jp/02/press2015/p15040901/03.html)を参照されたい。常圧で昇華する炭素・ヒ素の融点と沸点、加圧が必要なヘリウムの融点は省いた。
- 標準原子量は [CIAAW の簡略表](https://www.ciaaw.org/abridged-atomic-weights.htm) による代表値である。標準原子量が定められていない元素は空欄扱いとした。
- 電気抵抗率と熱伝導率には [pymatgen-core 2026.12.15](https://pypi.org/project/pymatgen-core/2026.12.15/) の元素表を用いた。[項目と単位](https://pymatgen.org/pymatgen.core.html) は物性ごとに定義され、測定温度は全元素で統一されていない。

[元素の解説記事を周期表から探す](https://notes.bussei.jp/elem/table)

</Elements>
