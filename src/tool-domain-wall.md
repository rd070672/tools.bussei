---
layout: page
sidebar: false
aside: false
title: 磁壁幅・交換長計算
description: 交換スティフネス、異方性定数、飽和磁化から、磁化の向きが変化する長さを見積もります。
tool: domain-wall
---

<script setup>
import ToolPanel from '../.vitepress/theme/tools/ToolPanel.vue'
</script>

<ToolPanel>

## 磁壁幅と交換長の計算式

交換スティフネスを $A$、正の有効一軸異方性定数を $K_{\mathrm{eff}}$、飽和磁化を $M_{\mathrm{s}}$ とする。一次元の180°磁壁で、磁化の傾きに対する交換エネルギーと異方性エネルギーがつり合うとき、磁壁幅パラメータ $\Delta$ と磁壁幅 $\delta$ は次式で与えられる。

$$
\Delta=\sqrt{\frac{A}{K_{\mathrm{eff}}}},\qquad
\delta=\pi\Delta
$$

磁壁中心での回転角の勾配は $1/\Delta$ である。この勾配で全回転角 $\pi$ ラジアンを割った長さを磁壁幅とする。単位面積当たりの交換エネルギーと異方性エネルギーはともに $2\sqrt{A K_{\mathrm{eff}}}$ であり、和が $4\sqrt{A K_{\mathrm{eff}}}$ となる。

静磁交換長 $\ell_{\mathrm{ex}}$ は交換エネルギーと静磁エネルギーの競合で決まる。真空の透磁率は $\mu_0\simeq4\pi\times10^{-7}\,\mathrm{H/m}$ とする。

$$
\ell_{\mathrm{ex}}=\sqrt{\frac{2A}{\mu_0 M_{\mathrm{s}}^2}}
$$

分子の 2 は、静磁エネルギー密度の基準を $\mu_0 M_{\mathrm{s}}^2/2$ としたためである。$A$ は J/m、$K_{\mathrm{eff}}$ は J/m³、$M_{\mathrm{s}}$ は A/m に換算する。入力例では $\Delta=10\,\mathrm{nm}$、$\delta\simeq31.4\,\mathrm{nm}$、$\ell_{\mathrm{ex}}\simeq4.99\,\mathrm{nm}$ となる。

[交換長の定義（NIST、17ページ）](https://math.nist.gov/oommf/oommf_tutorial/oommf_tutorial-20200602.pdf#page=17) ・ [磁壁幅の定義（Shepley、24ページ）](https://etheses.whiterose.ac.uk/id/eprint/11758/1/Thesis_PMShepley_final.pdf#page=24) ・ [磁気異方性定数の測定](https://notes.bussei.jp/exp/magnetic-torque)

</ToolPanel>
