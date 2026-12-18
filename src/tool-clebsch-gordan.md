---
layout: page
sidebar: false
aside: false
title: Clebsch–Gordan係数の計算
description: 二つの角運動量の合成係数とその二乗を求めます。X線磁気円二色性（XMCD）の例では、L₃・L₂ 端の偏光とスピンごとの遷移を比較できます。
toolPath: /tools/clebsch-gordan
---

<script setup>
import ClebschGordan from '../.vitepress/theme/tools/ClebschGordan.vue'
</script>

<ClebschGordan>

## 偏光と空き状態

初期設定の $L_{3}$ 端で偏光を $q=+1$ から $-1$ に変えると、スピン上向きの寄与は 62.5 % から 37.5 % に変わる。一方、すべての 3d 状態が空いていれば、両偏光の合計強度は等しい。「スピンに偏りがある例」を選ぶと、電子が遷移できる空き状態の差によって、二つの吸収端で逆符号の吸収差が現れる。

2p 内殻の軌道角運動量は $l=1$、スピンは $s=1/2$ である。合成後の全角運動量は $L_{3}$ 端で $j=3/2$、$L_{2}$ 端で $j=1/2$ となる。量子化軸への射影を $m_{l},m_{s},m_{j}$ とすると、$m_{j}=m_{l}+m_{s}$ である。

3d への電気双極子遷移ではスピンを保ち、終状態の軌道磁気量子数を $m_{d}=m_{l}+q$ とする。ここでは吸収で電子が受け取る角運動量の射影を $\hbar$ 単位で $q$ と定義する。実験での左右円偏光の呼び方や磁化方向と符号を照合する必要がある。

$$
\begin{aligned}
C_{p}&=\langle 1,m_{l};\tfrac12,m_{s}\mid j,m_{j}\rangle\\
C_{d}&=\langle 1,m_{l};1,q\mid 2,m_{d}\rangle\\
I_{q}&=\sum_{m_{j},m_{s}} |C_{p}C_{d}|^{2} h_{m_{s}}
\end{aligned}
$$

$h_{m_{s}}$ は各スピンの 3d 軌道の空き割合であり、同じスピンでは全軌道で等しいと仮定する。2p は満占有とし、共通の動径行列要素などを省いた相対値である。多重項、軌道ごとの占有差、吸収線の幅は含まない。実測の XMCD スペクトルや総和則から求める磁気モーメントとは区別する。

## 合成係数と選択則

Clebsch–Gordan 係数 $C=\langle j_{1},m_{1};j_{2},m_{2}\mid J,M\rangle$ は、直積状態と合成状態を結ぶ振幅である。$J$ は $|j_{1}-j_{2}|$ から $j_{1}+j_{2}$ まで 1 刻みで、$M=m_{1}+m_{2}$ が必要である。これらを満たしても、各項が打ち消し合うと係数はゼロになる。

「角運動量の合成」で一重項を選び、$m_{1}$ と $m_{2}$ の符号を入れ替えると、$J=0$ の係数は $1/\sqrt{2}$ から $-1/\sqrt{2}$ に変わる。二乗はどちらも $1/2$ である。単独の重みは同じでも、振幅の干渉を考えるときには符号が必要になる。

[係数と 3j 記号の関係（NIST）](https://dlmf.nist.gov/34.1) ・ [3j 記号の計算式（NIST）](https://dlmf.nist.gov/34.2) ・ [XMCD の原理（KEK）](https://pfwww.kek.jp/users_info/station_spec/PFuse_XMCD/PFuse_XMCD_abst.html) ・ [スピン別の遷移強度（Dallmeyer）](https://juser.fz-juelich.de/record/873525/files/J%C3%BCl_3870_Dallmeyer.pdf#page=31) ・ [選択則と Clebsch–Gordan 係数](https://notes.bussei.jp/exp/clebsch-gordan) ・ [X線磁気円二色性](https://notes.bussei.jp/exp/sr-xmcd)

</ClebschGordan>
