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

画面では変位電流を含む[損失媒質の伝搬定数](https://hibp.ecse.rpi.edu/~connor/education/Fields/F09/Electromagnetic%20Waves.pdf#page=2)を使う。時間依存性を $e^{i\omega t}$ とし、電場は $e^{-(\alpha+i\beta)z}$ に従う。

$$
(\alpha+i\beta)^2=i\omega\mu(\sigma+i\omega\epsilon),\quad
\delta=1/\alpha,\quad Z=i\omega\mu/(\alpha+i\beta)
$$

変位電流と伝導電流の比 $\omega\epsilon/\sigma$ が十分小さいと良導体近似に一致する。均質な半無限媒質と実数の透磁率・誘電率を仮定する。磁気損失が大きい場合や膜厚が表皮深さと同程度の場合には、複素透磁率や試料形状を考慮した解析が必要である。

[表皮効果の近似式と適用条件](https://link.springer.com/chapter/10.1007/978-3-031-14186-7_10) ・ [銅の抵抗率と表皮深さ（Wiley）](https://catalogimages.wiley.com/images/db/pdf/9781118717790.excerpt.pdf#page=23) ・ [複素透磁率の測定](https://notes.bussei.jp/exp/vna-measurement)

</ToolPanel>
