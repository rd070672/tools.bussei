---
layout: page
sidebar: false
aside: false
title: プラズマシミュレーション
description: 荷電粒子の運動、電子の集団振動、電極シース、基板へのイオン入射を計算します。
toolPath: /tools/plasma
---
<script setup>
import Lab from '../.vitepress/theme/tools/particles/Lab.vue'
</script>

<Lab plasma v-slot="{mode,p}">

<section v-show="mode==='orbit'">

## 電場・磁場中の荷電粒子

一様で時間変化しない電場と磁場の下で Lorentz 力を計算します。Boris 法で電場による加速と磁場による速度の回転を分けます。磁場だけなら運動エネルギーは一定です。

$$
m\dot{\mathbf v}=q(\mathbf E+\mathbf v\times\mathbf B),\quad
\omega_c=|q|B/m,\quad r_L=v_{\perp,\rm rel}/\omega_c
$$

電荷の符号が変わると旋回方向が逆になります。電場をゼロにし、同じ粒子で磁場に垂直な速度を一定に保って磁場の強さを2倍にすると、旋回半径と周期はどちらも半分になります。磁場に垂直な電場がある場合は、次のドリフト速度を引いてから旋回半径を求めます。このドリフトの向きは電荷の符号に依存しません。

$$
\mathbf v_D=\frac{\mathbf E\times\mathbf B}{B^2}
$$

磁場は z 方向です。XY 投影で旋回を、XZ と YZ で軸方向の移動を確認できます。空間電荷や粒子間衝突は含みません。

</section>
<section v-show="mode==='pic'">

## 電子の集団運動と静電 PIC 法

周期境界の一次元空間で電子の位置と速度を追い、イオンは一様な正電荷背景として固定します。近傍の2格子点に電子の重みを分配し、Gauss の法則で平均ゼロの電場を求め、粒子位置に補間します。

$$
\omega_{pe}=\sqrt{\frac{n_0e^2}{m_e\varepsilon_0}},\quad
v_t=\sqrt{\frac{k_BT_e}{m_e}},\quad \lambda_D=\frac{v_t}{\omega_{pe}}
$$

横軸はデバイ長、縦軸は熱速度で規格化します。電場の単位は電子の熱エネルギーを電荷とデバイ長で割った値です。冷たい電子では温度入力を規格化にだけ使い、初期速度をゼロにします。

<div v-show="p.model==='cold'">

初期変位による密度の偏りが復元力を生みます。符号付き電場のゼロ交差から周期を求め、理論振動数との比を表示します。電場エネルギーの振動数は電場の約2倍です。

</div>
<div v-show="p.model==='two'||p.model==='beam'">

速度の異なる電子集団のエネルギーが波に移ると、電場エネルギーが増大し、位相空間に粒子の捕捉を示す渦が現れます。ビーム速度と波数を変え、成長する条件を比較します。

</div>
<div v-show="p.model==='landau'">

速度分布を持つ電子に小さな密度変調を与えます。波と共鳴する電子がエネルギーを交換するため、無衝突でも電場が減衰します。粒子数を増やして数値雑音による振動と比較してください。

</div>

運動エネルギーと電場エネルギーは電子1個あたりの値です。空間刻みと時間刻みを別々に細かくし、全エネルギーのずれと結果の再現性を確認します。

</section>
<section v-show="mode==='sheath'">

## プラズマと壁の間の電位降下

左端をプラズマ側、右端を壁面とします。平面の無衝突定常シースに冷たい1価イオンが流入し、電子は Boltzmann 分布に従うと仮定します。電位はプラズマ側をゼロとします。

$$
\eta=-\frac{e\phi}{k_BT_e},\quad
\frac{n_e}{n_0}=e^{-\eta},\quad
\frac{n_i}{n_0}=\left(1+\frac{2\eta}{M^2}\right)^{-1/2}
$$

$$
\frac{d^2\eta}{d(x/\lambda_D)^2}=\frac{n_i-n_e}{n_0}
$$

M は流入速度とボーム速度の比です。Poisson 方程式の第一積分から壁面までの距離を求めるため、解析区間の長さは指定した端部電場にも依存します。

<div v-show="p.model==='floating'">

浮遊壁ではイオン束と熱電子束が釣り合う電位を使用します。二次電子放出は考慮しません。

$$
|\phi_f|=\frac{k_BT_e}{e}\ln\!\left(\frac{1}{M}\sqrt{\frac{m_i}{2\pi m_e}}\right)
$$

</div>
<div v-show="p.model==='debye'">

微小電位の例だけはイオン密度を固定し、壁からの距離に対する指数減衰を8デバイ長まで表示します。電位の大きさが熱電圧より十分小さい範囲で使います。

</div>
</section>
<section v-show="mode==='impact'">

## 基板に入射するイオンのエネルギー

静電シースの電位降下を運動エネルギーに換算します。無衝突・低温イオンの極限では入射エネルギーは流入時のエネルギーと電場の仕事の和です。角度は基板法線から測ります。

$$
E_{\rm in}=\tfrac12m_i(Mc_s)^2+e|\Delta\phi|,\quad
c_s=\sqrt{k_BT_e/m_i}
$$

電荷交換ではガス密度と一定断面積から平均自由行程を決め、壁から最後の衝突点までの距離を指数分布で抽選します。衝突で低速のイオンが生じ、残りの電位差だけ再加速されます。

$$
\ell=\frac{k_BT_g}{p_g\sigma_{\rm cx}},\qquad
P_{\rm cx}=1-\exp(-L/\ell)
$$

衝突後の電位は無衝突シースのまま固定します。高圧での空間電荷の変化、弾性散乱、スパッタ収率や基板の温度上昇は扱いません。

</section>

[PlasmaPy · Boris](https://docs.plasmapy.org/en/stable/api/plasmapy.simulation.particle_integrators.BorisIntegrator.html) · [PICLas · Two-stream instability](https://piclas.readthedocs.io/en/stable/userguide/tutorials/pic-two-stream-instability/pic-two-stream-instability.html) · [電磁界シミュレーション](/tools/electromagnetics)

</Lab>
