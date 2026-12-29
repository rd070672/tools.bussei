---
layout: page
sidebar: false
aside: false
title: XAFS測定用の試料厚さ
description: 透過法では吸収端ステップ、蛍光法では飽和強度に対する割合から、試料の厚さと秤量値を求めます。
toolPath: /tools/xafs
---

<script setup>
import Xafs from '../.vitepress/theme/tools/Xafs.vue'
</script>

<Xafs>

## 透過率と吸収端ステップ

[Notes｜XAFS の原理と測定方法](https://notes.bussei.jp/exp/sr-xafs)

ZrO₂ は Zr K 端、HfO₂ は Hf L₃ 端の計算例を収録している。初期密度は [単斜晶の格子定数（表 I）](https://doi.org/10.1103/PhysRevB.81.085119) と単位胞あたりの化学式単位の数（4個）から求めた。多孔質試料や別の結晶相を扱う場合は密度や充填率を調整する。

線減弱係数を $\mu$、厚さを $t$ とすると、透過率は $I/I_{0}=\exp(-\mu t)$ である。総吸収 $\mu t=2.5$ なら約 8.2 % が透過する。透過法では吸収端での変化 $\Delta\mu t$ を 1 程度にすると、端直後の透過率は直前の約 37 % になる。 ここでいう約37%は端直前の透過光に対する比である。例えば端直前で入射光の20%が透過していれば、端直後の透過率は $0.20\exp(-1)\approx 0.074$、すなわち入射光の約7.4%となる。

試料と BN の面密度を $m,b$（g/cm²）、試料の端直前・直後の質量減弱係数を $a_{-},a_{+}$（cm²/g）とする。目標ステップ $J$ を固定し、総吸収は透過光が十分残るかを判断する目安とする。

$$
m=\frac{J}{a_{+}-a_{-}},\qquad
\mu t=a_{+}m+a_{\mathrm{BN}}b
$$

直径が一定なら BN を増やしても必要な試料量は変わらない。各成分の密度を $\rho,\rho_{\mathrm{BN}}$、充填率を $\eta$（0～1）として混合厚さを $t=(m/\rho+b/\rho_{\mathrm{BN}})/\eta$ と見積もる。初期値の 100 % は空隙のない場合である。

## 蛍光法の厚さ

均一試料の入射側から蛍光を測る場合、入射光と蛍光の両方が減衰する。試料面からの入射角と出射角を $\alpha,\beta$、混合試料の各エネルギーでの質量減弱係数を $a_{\mathrm{in}},a_{\mathrm{out}}$ とする。十分厚い同組成の試料に対する強度比 $f$ を指定すると、必要な総面密度は次式となる。

$$
K=\frac{a_{\mathrm{in}}}{\sin\alpha}+\frac{a_{\mathrm{out}}}{\sin\beta},\qquad
m+b=\frac{-\ln(1-f)}{K}
$$

初期値の $f=0.10$ は薄膜近似に対して約 95 % の信号となる一例である。絶対計数率やスペクトルの歪みは検出器や濃度にも依存する。両方式とも XrayDB の Elam 表を質量分率で加重し、白線、粒径、厚さのむらは含めない。[吸収端近傍では化学状態の影響が大きく](https://pml.nist.gov/PhysRefData/Xcom/Text/intro.html)、算出した厚さは試料調製の出発点である。

[透過法の試料調製](https://titan.nusr.nagoya-u.ac.jp/dokuwiki/lib/exe/fetch.php/tabuchi/xafs-school-20210907-1-001.pdf#page=18) ・ [蛍光法と自己吸収](https://docs.xrayabsorption.org/tutorials/XAFS_Fundamentals.pdf#page=24) ・ [XrayDB](https://xraypy.github.io/XrayDB/dbschema.html) ・ [蛍光線の出典](/tools/xray) ・ [h-BN 密度](https://sshade-2.u-ga.fr/data/solid/SOLID_h-BN)

</Xafs>
