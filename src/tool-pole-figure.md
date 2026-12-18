---
layout: page
sidebar: false
aside: false
title: 結晶方位・極点図計算
description: 試料面と面内の基準方向を指定し、単結晶の極点図を描きます。二つの面や方向を重ねて、角度と面間隔を調べられます。
toolPath: /tools/pole-figure
---

<script setup>
import PoleFigure from '../.vitepress/theme/tools/PoleFigure.vue'
</script>

<PoleFigure>

## 図の読み方

Cu (001) の例では、図の中心が [001]、右が [100]、上が [010] である。(111) の極は中心からの傾き $\chi=54.74^\circ$、右から反時計回りの方位角 $\varphi=45^\circ$ にある。立方晶の対称性により、同じ傾きに丸印が 90° ごとに四つ並ぶ。面内回転を 45° にすると、右上の丸印が真上に移る。傾きと面間角は変わらない。

極は面の法線または指定した方向を単位球上に示した点である。試料面の法線を $Z$、基準方向の面内成分を回転前の $X$、その外積 $Z\times X$ を $Y$ とする。基準方向が法線と平行なときは、別の方向を指定する。

- 下半球の点は反対側に移し、上半球の同じ位置に重なる点をまとめる。赤道上の反対向きの点は区別する。中心の方位角は定まらない。
- 外周半径を 1 とすると、ステレオ投影の半径は $\tan(\chi/2)$、等積投影では $\sqrt{2}\sin(\chi/2)$ である。前者は局所的な角度、後者は球面上の面積比を保つ。
- 空間群の回転・鏡映・反転などで等価な極を求める。並進による消滅則や回折強度は扱わない。例えば面心立方晶の Cu では (110) の法線を表示できるが、110 反射は消滅する。多結晶の方位密度を測った図とも区別する。

## 指数と角度

実格子ベクトルを $\mathbf{a},\mathbf{b},\mathbf{c}$ とし、逆格子には $2\pi$ を含めない。例えば $\mathbf{a}^{*}=(\mathbf{b}\times\mathbf{c})/[\mathbf{a}\cdot(\mathbf{b}\times\mathbf{c})]$ である。方向、面法線、面間隔は次のように求める。

$$
\begin{aligned}
\mathbf{r}_{uvw}&=u\mathbf{a}+v\mathbf{b}+w\mathbf{c}\\
\mathbf{g}_{hkl}&=h\mathbf{a}^{*}+k\mathbf{b}^{*}+l\mathbf{c}^{*}\\
d_{hkl}&=1/|\mathbf{g}_{hkl}|
\end{aligned}
$$

表示する角度は入力した A と B に対する値である。二方向のなす角は反転前のベクトルの内積から 0～180° で求める。二面では法線間の小さい側の角を、面と方向ではその方向と面法線のなす鋭角または直角の余角を 0～90° で示す。

三方晶・六方晶では六方軸を用いる。4 指数の面 $(h\,k\,i\,l)$ では $i=-h-k$ を省き、方向 $[u\,v\,t\,w]$ では $t=-u-v$ として $[u-t,\ v-t,\ w]$ に換算する。図と CSV は 3 指数で示す。CSV の antipode が 1 の点は反転表示である。格子定数の例は概算値であり、精密な比較には試料の測定値を入力する。

[ステレオ投影とウルフネット（東北大学）](https://ceram.material.tohoku.ac.jp/~takamura/class/crystal/node14.html) ・ [ステレオ投影（IUCr）](https://www.iucr.org/what-we-do/education/pamphlets/stereographic-projection) ・ [六方晶の指数変換（ストラスクライド大学）](https://semphys.phys.strath.ac.uk/resources/crystallography/crystallographic-direction-calculator/) ・ [電子後方散乱回折法](https://notes.bussei.jp/exp/ebsd) ・ [結晶構造ビューア](/tools/crystal/)

</PoleFigure>
