---
layout: page
sidebar: false
aside: false
title: 電磁界シミュレーション
description: 磁石やコイル、電極、導体の形状と物性を選び、磁束密度・電位・電流分布を調べます。
toolPath: /tools/electromagnetics
---
<script setup>
import Lab from '../.vitepress/theme/tools/em/Lab.vue'
</script>

<Lab v-slot="{mode,p}">

<section v-show="mode==='static'">

## 磁束の通り道と磁気回路

磁気ベクトルポテンシャルから磁束密度を求めます。右辺は巻線の電流密度です。永久磁石には残留磁束密度を与え、リコイル比透磁率を 1.05 とします。磁化角は右向きを 0°、上向きを 90° とします。

$$
\mathbf B=\nabla\times\mathbf A,\qquad
\nabla\times\frac{\mathbf B-\mathbf B_r}{\mu_0\mu_r}=\mathbf J
$$

<div v-show="['magnet','pair','halbach'].includes(p.model)">

対向磁石の力は中央断面の Maxwell 応力から概算し、正を吸引とします。磁石から外部境界までの距離や奥行きに依存します。ハルバッハ配列は5個の磁石を90°ずつ回転し、上下の磁束密度の差を調べます。

</div>
<div v-show="['loop','solenoid','helmholtz','iron'].includes(p.model)">

薄い円形コイルの中心磁場を下式と比較します。ヘルムホルツ配置ではコイルの間隔を半径に合わせます。軸上の中央10%における最大値と最小値の差を中心値で割り、均一性の指標とします。

$$
B_{\rm loop}(0)=\frac{\mu_0NI}{2R}
$$

</div>
<div v-show="p.model==='screen'||p.model==='yoke'||p.model==='iron'">

高透磁率の材料には磁束が集中します。シールドでは外部磁束密度と中心磁束密度の比を調べます。鉄心の飽和を調べるときは単調な初磁化曲線を読み込み、透磁率の相対変化が小さくなるまで反復します。履歴損失は含みません。

</div>
</section>

<section v-show="mode==='ac'">

## 交流磁場と誘導電流

正弦波の振幅と位相を複素数で解きます。電流はピーク値で指定します。再生は定常応答の1周期です。時間積分のステップ数は不要で、精度は格子分割と外部境界に依存します。

$$
\nabla\times(\mu^{-1}\nabla\times\mathbf A)+i\omega\sigma\mathbf A=\mathbf J_s
$$

$$
\delta=\sqrt{\frac{2}{\omega\mu\sigma}},\qquad
\overline q=\tfrac12\sigma\omega^2|\mathbf A|^2
$$

発熱密度は誘導電流による時間平均です。巻線は理想電流源とし、巻線抵抗と鉄心の履歴損失は含めません。ベクトルは瞬時方向、磁束密度の大きさは各成分の複素振幅から計算します。

<div v-show="p.model==='skin'||p.model==='laminate'">

無限に長い板の両面に同じ接線磁場を与え、磁場拡散の解析解を各板に適用します。板の中心を x = 0、半厚を a とします。積層板の各周期は金属78%、絶縁層22%です。損失は表示領域で積分します。

$$
H(x)=H_s\frac{\cosh(kx)}{\cosh(ka)},\qquad k=(1+i)/\delta
$$

</div>
<div v-show="p.model==='transformer'||p.model==='iron'||p.model==='loop'">

巻線を貫く鎖交磁束からインダクタンスを求めます。二次巻線は開放し、一次電流から誘導電圧を計算します。反映抵抗は導体の渦電流に伴う入力側の抵抗成分です。

$$
L=\operatorname{Re}(\Psi_1/I_1),\qquad |V_2|=\omega|\Psi_2|
$$

</div>
<div v-show="p.model==='heating'||p.model==='eddy'">

円形コイルと円板の間隔を変え、表面と内部の発熱密度を比べます。温度上昇を求めるには、別途熱容量・熱伝導・放熱条件が必要です。

</div>
</section>

<section v-show="mode==='electro'">

## 電位と静電容量

空間電荷のない誘電体で電位を解き、勾配から電場を求めます。等電位線が密な位置ほど電場が強くなります。電場エネルギーから静電容量を計算します。

$$
\nabla\cdot(\varepsilon\nabla V)=0,\qquad
C=\frac{\int\varepsilon|\nabla V|^2\,dV}{(\Delta V)^2}
$$

平行平板では上下の辺を電極とし、側面を絶縁します。下層には指定した誘電率、上層には空気を用います。同軸電極では内径と外半径を指定します。針先の最大電場は格子分割に敏感です。

</section>

<section v-show="mode==='current'">

## 電流の集中と抵抗

導体内で電荷が蓄積しない条件を解きます。左右の電極間に電圧を与え、ジュール損失と端子電圧から電流と抵抗を計算します。薄膜では奥行きが膜厚です。

$$
\mathbf J=-\sigma\nabla V,\quad\nabla\cdot\mathbf J=0,\quad
R=\frac{(\Delta V)^2}{\int\sigma|\nabla V|^2\,dV}
$$

接合材や複合材料では第2相と母材の導電率比を変えます。円孔には母材の10億分の1の導電率を与えます。電流密度と発熱密度の高い位置を照合してください。

<div v-show="p.model==='four'">

上辺の外側2端子で通電し、内側2端子の電位差を電流で割ります。有限寸法と接点の影響を含む四端子抵抗であり、比抵抗への換算には形状補正が必要です。

</div>
</section>

### 計算条件と精度の確認

平面解析は奥行き方向に一様とし、円形巻線には軸対称モデルを使います。有限要素法では三角形上で一次補間し、連立方程式を直接解きます。寸法が格子幅に近い部分は形状が階段状になるため、分割数を増やして比較してください。

波長と同程度の大きさの構造や、伝搬遅延・放射が重要な条件には FDTD を使ってください。

[FEMM](https://www.femm.info/wiki/HomePage) · [COMSOL · AC/DC](https://www.comsol.com/acdc-module) · [表皮深さの計算](/tools/skin-depth) · [FDTDシミュレーション](/tools/fdtd)

</Lab>
