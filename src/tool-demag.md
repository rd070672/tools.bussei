---
layout: page
sidebar: false
aside: false
title: 反磁場係数の計算
description: 直方体と楕円体の寸法から、3方向の反磁場係数と反磁場エネルギー密度を計算します。
toolPath: /tools/demag
---
<script setup>
import Demag from '../.vitepress/theme/tools/Demag.vue'
</script>

<Demag>

## どの方向に磁化しやすいか

磁化を主軸 $i$ にそろえたとき、SI単位系では $H_{d,i}=-N_i M_s$、エネルギー密度は $\mu_0 N_i M_s^2/2$ です。$N_x+N_y+N_z=1$ で、球と立方体では各方向が 1/3 になります。薄い板では面直方向の係数が大きく、細長い棒では長手方向の係数が小さくなります。

楕円体の磁化が一様なら、内部の反磁場も一様です。例えば球ではどの方向にも反磁場係数は 1/3 です。立方体での 1/3 は体積平均を表し、内部の各点で反磁場が等しいことまでは意味しません。半軸を $a,b,c$ として次の積分を評価しています。

$$
N_x=\frac{abc}{2}\int_0^\infty
\frac{ds}{(s+a^2)\sqrt{(s+a^2)(s+b^2)(s+c^2)}} .
$$

直方体では一様な磁化に対する反磁場の体積平均を、直方体セルの自己相互作用から求めます。端部の局所磁場はこの値と異なります。磁区を含めた検討には [マイクロ磁気シミュレーション](/tools/micromagnetics) を使ってください。

参考文献　[Osborn, Phys. Rev. 67, 351 (1945)](https://doi.org/10.1103/PhysRev.67.351) ・ [Aharoni, J. Appl. Phys. 83, 3432 (1998)](https://doi.org/10.1063/1.367113) ・ [有限差分法の反磁場テンソル](https://arxiv.org/abs/1411.7188)

</Demag>
