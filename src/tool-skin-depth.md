---
layout: page
sidebar: false
aside: false
title: 表皮深さの計算
description: 周波数、抵抗率または導電率、比透磁率から、交流電流が導体に浸透する深さを求めます。
tool: skin-depth
---

<script setup>
import ToolPanel from '../.vitepress/theme/tools/ToolPanel.vue'
</script>

<ToolPanel>

## 表皮深さの計算式と適用条件

表皮深さ $\delta$ は、導体表面から内部に向かって電流密度の振幅が表面の $1/e$（約37%）に減衰する深さである。周波数を $f$、抵抗率を $\rho$、導電率を $\sigma=1/\rho$、比透磁率を $\mu_{\mathrm{r}}$ とすると、良導体では次式で近似できる。

$$
\delta=\sqrt{\frac{2\rho}{\omega\mu}}
=\sqrt{\frac{\rho}{\pi f\mu_0\mu_{\mathrm{r}}}}
$$

分母の $\pi$ は角周波数 $\omega=2\pi f$ を代入すると現れる。透磁率は $\mu=\mu_0\mu_{\mathrm{r}}$、真空の透磁率は $\mu_0\simeq4\pi\times10^{-7}\,\mathrm{H/m}$ とする。$1\,\mathrm{\mu\Omega\,cm}=10^{-8}\,\mathrm{\Omega\,m}$ である。入力例の銅では $1\,\mathrm{MHz}$ で約 $66\,\mathrm{\mu m}$、$100\,\mathrm{MHz}$ で約 $6.6\,\mathrm{\mu m}$ となる。 抵抗率と透磁率が一定なら、周波数を100倍にすると表皮深さは $1/\sqrt{100}=1/10$ になる。

均質な厚い導体を仮定し、変位電流と磁気損失を無視している。透磁率が周波数に依存する場合は測定周波数に対応する値を用いる。磁気損失が大きい場合や膜厚が表皮深さと同程度の場合には、複素透磁率や試料形状を考慮した解析が必要である。

[表皮効果の近似式と適用条件](https://link.springer.com/chapter/10.1007/978-3-031-14186-7_10) ・ [銅の抵抗率と表皮深さ（Wiley）](https://catalogimages.wiley.com/images/db/pdf/9781118717790.excerpt.pdf#page=23) ・ [複素透磁率の測定](https://notes.bussei.jp/exp/vna-measurement)

</ToolPanel>
