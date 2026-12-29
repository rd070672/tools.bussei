---
layout: page
sidebar: false
aside: false
title: 有限要素法（FEM）シミュレーション
description: 試験片の応力やき裂長さ、温度、電磁場を二次元の三角形要素で計算し、分布と断面を比較します。
toolPath: /tools/fem
---
<script setup>
import Fem from '../.vitepress/theme/tools/fem/Fem.vue'
</script>

<Fem v-slot="{mode,kind}">

## 三角形一次要素と分布図

節点の未知量を一次関数で補間し、要素ごとの行列を足し合わせて境界条件を課します。分布図の色と断面は要素重心の値です。変位・温度・ポテンシャルは3節点の平均、応力・熱流束・場は要素内で一定です。数値欄の最高温度は全節点から求めます。

寸法は mm です。分割数を増やし、着目する量がどの程度変化するか確認してください。角部やき裂先端の最大応力は分割数に強く依存します。

<section v-show="['elastic','plastic','crack'].includes(mode)">

## 平面応力と微小変形

板厚方向の応力をゼロとし、等方材料の準静的なつり合いを解きます。B は節点変位からひずみを得る行列、D は弾性行列または弾塑性接線行列、t は板厚です。変形図の倍率は描画だけに用います。

$$
K_e=t\int_{\Omega_e}B^\mathsf{T}D B\,dA,\qquad
\sigma_\mathrm{eq}=\sqrt{\sigma_x^2-\sigma_x\sigma_y+\sigma_y^2+3\tau_{xy}^2}
$$

</section>
<section v-show="mode==='elastic'||mode==='plastic'">

試験片の中央半分で上下の輪郭を直線的に絞ります。公称ひずみは伸びを初期長さで割った値、公称応力は右端の反力の合計を端部の初期断面積で割った値です。上下の辺は自由です。

</section>
<section v-show="mode==='elastic'">

**確認例**　中央の幅減少率を 0%、ヤング率を 200 GPa、最大公称ひずみを 0.05% にしてください。最終ステップの公称応力は 100 MPa です。幅減少率を 30% に戻し、最大ミーゼス応力の位置と値を比較してください。

## 弾性引張のサロゲートモデル

各分割数で直接 FEM を 350 条件実行し、幅減少率・長さと高さの比・ポアソン比から無次元の節点変位を推定するチェビシェフ多項式を求めました。推定した変位に伸びの尺度を戻し、平面応力の構成式から応力と右端の反力を計算します。

「サロゲートと FEM を比較」では推定値を表示し、同じメッシュの直接 FEM 解に対する誤差を示します。分布の誤差は全要素のミーゼス応力の差の L² ノルムを FEM 解の L² ノルムで割った値です。メッシュ分割による誤差は含みません。

**確認例**　初期値から幅減少率を 45% に変更し、分割数 32 と 64 で最大応力の推定誤差と計算時間を比較してください。

</section>
<section v-show="mode==='plastic'">

## ミーゼス降伏と線形等方硬化

相当塑性ひずみ p の増加に伴い降伏応力が上昇します。各増分で平面応力の関連流れ則を陰的に積分し、Newton 法でつり合いを満たしてから履歴を更新します。硬化係数 H と降伏後の一軸接線係数は異なります。

$$
f=\sigma_\mathrm{eq}-(\sigma_{y0}+Hp)\leq 0,\qquad E_t=\frac{EH}{E+H}
$$

**確認例**　幅減少率を 0% にし、ほかは初期値のまま計算してください。降伏開始は公称ひずみ 0.125%、0.3% での公称応力は約 253.5 MPa です。局所的に大きなひずみが生じた場合は微小変形の仮定を再検討してください。

増分解法の参考文献は [J. Bleyer, Elasto-plastic analysis of a 2D von Mises material](https://comet-fenics.readthedocs.io/en/latest/demo/2D_plasticity/vonMises_plasticity.py.html) です。文献の例は平面ひずみを扱います。

</section>
<section v-show="mode==='crack'">

## 開口型き裂の進展

左端に全開口変位の半分を与え、右下の水平変位を固定します。下面の未破断部は対称条件、き裂面は自由です。初期き裂長さを最寄りの節点に合わせます。

$$
G=\frac{U(a,\delta)-U(a+\Delta a,\delta)}{t\,\Delta a},\qquad U=\frac12 F\delta
$$

全開口変位を固定し、上下両腕の弾性エネルギー U の減少量から G を求めます。F は片腕の反力です。G が臨界値以上なら下面の拘束を1区間ずつ解除し、再び判定します。表示する G は進展後の次の区間に対する値です。

**確認例**　臨界値を 0.5 から 1 N/mm に変更し、進展開始時の開口変位を比較してください。経路は中央の直線に限定し、分岐・疲労・塑性散逸を含みません。1 N/mm は 1000 J/m² です。

進展量の最小単位は長さ方向の1区間です。初期条件で分割数を 16、32、64 と変えると、最終き裂長さはそれぞれ 37.5、33.75、31.875 mm になります。比較の際は分割数と開口変位の増分を記録してください。

エネルギーによる判定は [Griffith's Energy Release Rate](https://www.fracturemechanics.org/griffith.html) を参照してください。

</section>
<section v-show="mode==='heat'">

## 熱拡散と熱流束

中央の発熱領域は長さの 1/4、高さの 1/2 です。熱物性は一定とし、定常解析では時間微分をゼロとします。非定常解析では熱容量を節点に集中させ、後退 Euler 法を使います。時刻ゼロは左端温度を変更した直後です。

$$
\rho c\,\frac{\partial T}{\partial t}=\nabla\cdot(k\nabla T)+Q,\qquad \mathbf q=-k\nabla T
$$

**確認例**　定常伝熱で発熱密度を 0 とし、長さ 40 mm、左端 120 °C、右端 20 °C、熱伝導率 50 W/(m·K) としてください。中心温度は 70 °C、熱流束は右向きに 125 kW/m² です。

時間離散化は [J. S. Dokken, The heat equation](https://jsdokken.com/dolfinx-tutorial/chapter2/heat_equation.html) を参照してください。

</section>
<section v-show="kind==='electric'">

## 誘電体を含む静電場

自由電荷のない領域で電位を解きます。中央の誘電体は長さの 1/4、高さの 1/2 です。周囲の比誘電率は 1 です。

$$
\nabla\cdot(\epsilon_r\nabla V)=0,\qquad \mathbf E=-\nabla V
$$

**確認例**　比誘電率を 1、左端電位を 100 V、長さを 40 mm とすると、電場は一様に 2500 V/m です。比誘電率を 5 に変更し、界面の両側で電場を比較してください。

</section>
<section v-show="kind==='magnetic'">

## 直線電流による静磁場

左右の導体はそれぞれ長さの 1/8、中央の磁性体は 1/4 で、高さはいずれも 1/2 です。磁性体の外の比透磁率は 1 とします。正の電流密度は紙面の手前向きです。外周の位置が解に影響します。飽和やヒステリシス、誘導電流は扱いません。

$$
-\nabla\cdot(\mu^{-1}\nabla A_z)=J_z,\qquad
\mathbf B=(\partial_y A_z,-\partial_x A_z)
$$

**確認例**　電流密度を 5 から −5 A/mm² に変更し、磁束密度の大きさと y 成分の符号を比較してください。

定式化は [J. S. Dokken, Electromagnetics example](https://jsdokken.com/dolfinx-tutorial/chapter3/em.html) を参照してください。

</section>

</Fem>
