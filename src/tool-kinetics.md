---
layout: page
sidebar: false
aside: false
title: 結晶化速度の解析
description: 昇温測定のピーク温度から見かけの活性化エネルギーを、等温測定の結晶化率からAvrami指数と速度定数を求めます。
toolPath: /tools/kinetics
---
<script setup>
import Kinetics from '../.vitepress/theme/tools/Kinetics.vue'
</script>

<Kinetics>

## 昇温速度を変えた場合のKissinger解析

同じ反応に対応するDSCピークを、異なる昇温速度で測定します。絶対温度 $T_p$ と昇温速度 $\beta$ を使い、次式に直線を当てはめます。

$$
\ln(\beta/T_p^2)=C-E_a/(RT_p)
$$

横軸を $1000/T_p$ とすると、傾きに $-8.31446$ を掛けた値が $E_a$（kJ/mol）です。重なるピークや反応機構の変化があると、単一の傾きでは解釈できません。[Kissingerの原報](https://doi.org/10.1021/ac60131a045)と[適用上の注意](https://doi.org/10.3390/molecules25122813)を参照してください。

## 温度を一定に保つ場合のJMAK解析

等温保持した試料について、変態開始を時間の原点として $t>0$ の点を入力します。時刻0の点と、結晶化率0%と100%の点は対数変換できないため、回帰から除きます。時刻0ですでに結晶化しているデータでは、Avrami指数が小さめに出ることがあります。DSCではベースライン補正後の部分積分を全ピーク面積で割って結晶化率 $X$ を求めます。

$$
X=1-\exp[-(kt)^n],\qquad \ln[-\ln(1-X)]=n\ln t+n\ln k
$$

この定義では $k$ の単位は時間の逆数です。潜伏時間の補正は入力前に行ってください。傾きだけから成長次元は断定できません。[Avramiの原報](https://doi.org/10.1063/1.1750380)

両手法とも変換後の点を等重みで最小二乗回帰します。標準誤差は回帰の残差に由来し、温度校正や試料差の不確かさは含みません。CSVは先頭2列のみを残してUTF-8で保存してください。

</Kinetics>
