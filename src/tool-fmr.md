---
layout: page
sidebar: false
aside: false
title: 強磁性共鳴（FMR）の解析
description: 共鳴磁場や共鳴周波数を計算し、線幅の周波数依存性からダンピング定数 α を求めます。
toolPath: /tools/fmr
---

<script setup>
import Fmr from '../.vitepress/theme/tools/Fmr.vue'
</script>

<Fmr>

## 線幅から求めるダンピング定数

強磁性共鳴（FMR）で、周波数 $f$ を固定して外部磁場を掃引する。各周波数で吸収線の半値全幅 $W=\mu_{0}\Delta H$ を測り、磁気回転比を $g_{\mathrm{f}}=|\gamma|/(2\pi)$ として次式を最小二乗で当てはめる。

$$
W=W_{0}+\frac{2\alpha}{g_{\mathrm{f}}} f
$$

$f$ を GHz、$g_{\mathrm{f}}$ を GHz/T とすると、$W$ は T となる。傾きが 0.5 mT/GHz、$g_{\mathrm{f}}=28$ GHz/T の場合、傾きを $5.0\times10^{-4}$ T/GHz に換算して $\alpha=28\times(5.0\times10^{-4})/2=0.007$ を得る。切片 $W_{0}$ は周波数によらない不均一線幅である。各点の重みは同じとし、周波数が3種類以上の場合に残差から傾きの標準誤差を求めて $\alpha$ に換算する。

対称なローレンツ吸収線では半値半幅の2倍、一次微分の正負の極値間隔の $\sqrt{3}$ 倍が半値全幅である。磁場の 1 Oe は $\mu_{0}H$ で 0.1 mT に相当する。周波数掃引で得た幅はそのまま入力できない。二マグノン散乱なども線幅に寄与するため、直線性を確認し、得られた値は有効ダンピング定数として扱う。

## 薄膜の共鳴条件

$B=\mu_{0}H_{\mathrm{r}}$ を共鳴時の外部磁場、$M=\mu_{0}M_{\mathrm{eff}}$ を垂直異方性を含む有効磁化とし、ともに T で表す。磁化と磁場が平行な一様モードに対し、面内と垂直で次の Kittel 式を使う。

$$
f_{\parallel}=g_{\mathrm{f}}\sqrt{B(B+M)},\qquad
f_{\perp}=g_{\mathrm{f}}(B-M)
$$

垂直方向では $B>M$ の飽和領域を使う。面内異方性、斜め磁場、複数モードの重なりは含まない。

[共鳴条件と磁気緩和（WMI）](https://www.wmi.badw.de/fileadmin/WMI/Publications/Flacke_Luis_Doktorarbeit_2022.pdf#page=23) ・ [磁場掃引と周波数掃引（UC Berkeley）](https://www2.eecs.berkeley.edu/Pubs/TechRpts/2018/Archive/EECS-2018-53.pdf#page=12) ・ [磁気ダンピング（日本物理学会誌）](https://www.jstage.jst.go.jp/article/butsuri/75/12/75_736/_pdf/-char/ja#page=8)

</Fmr>
