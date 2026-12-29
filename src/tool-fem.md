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

<Fem v-slot="{mode,kind,shape}">

## 三角形一次要素と分布図

節点の未知量を一次関数で補間し、要素ごとの行列を足し合わせて境界条件を課します。分布図の色と断面は要素重心の値です。変位・温度・ポテンシャルは3節点の平均、応力・熱流束・場は要素内で一定です。数値欄の最高温度は全節点から求めます。

分割数を増やし、着目する量がどの程度変化するか確認してください。角部やき裂先端の最大応力は分割数に強く依存します。

## 材料と寸法の選び方

「長さ単位」は実寸を保って mm と m を換算します。「寸法例」は試験片から大型構造物まで、板厚・穴・輪郭・初期き裂を含めて相似拡大します。長さと高さは最大 1 km です。板厚、開口変位、変位とき裂長さの計算結果は mm で表示します。

寸法例を選ぶとき、長さの倍率を s として次の条件も変更します。寸法の数値を直接編集すると、ほかの入力値は変わりません。

- 引張では公称ひずみを保ちます。き裂進展では同じ相対き裂長さで G を保つため、開口変位を √s 倍します。
- 熱伝導では発熱密度を s² で割り、非定常解析では終了時刻を s² 倍して温度分布を比較します。
- 静電場では電位差を保ちます。静磁場では磁束密度を比較するため、電流密度を s で割ります。

**比較例**　弾性変形で 6061-T6 を選び、幅減少率を 0%、公称ひずみを 0.05% にしてください。長さを寸法例で 40 mm から 4 m に変えると、公称応力は 34.45 MPa のまま、右端変位は 0.02 mm から 2 mm に変わります。

大きな寸法でも同じ二次元モデルを使います。自重、座屈、三次元の支持条件や材料の寸法効果は含みません。

### 物性値の出典と適用範囲

材料の選択で、解析に使う物性値だけを読み込みます。値は室温付近の比較用で、硬化係数と臨界エネルギー解放率は個別に指定します。

- 構造用鋼とコンクリートは [S235](https://eurocodeapplied.com/design/en1993/steel-design-properties) と [C30/37](https://eurocodeapplied.com/design/en1992/concrete-design-properties) を参照しました。鋼の降伏応力は板厚 40 mm 以下の例で固定し、コンクリートは未ひび割れ部の弾性定数を用います。
- [SUS304](https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a) と [6061-T6](https://asm.matweb.com/search/SpecificMaterial.asp?bassnum=MA6061T6) は代表値です。[C11000](https://alloys.copper.org/alloy/C11000) のポアソン比はヤング率と剛性率から等方性を仮定して求めました。
- [BOROFLOAT 33](https://www.schott.com/-/media/project/onex/products/b/borofloat/downloads/schott-borofloat-technical-data-sheet-english-26032019.pdf) と [AD-96](https://www2.coorstek.com/en/materials/alumina/) の比誘電率は 1 MHz での値を静電場の近似に使います。[AD-96 の比熱](https://apm.matweb.com/search/datasheet.aspx?ckck=1&matguid=d32d986bbfa24a31bbf8cf9b81bddf82&n=1) は 880 J/(kg·K) です。
- [Ferroxcube 4C65 / 3C90](https://www.ferroxcube.com/en-global/download/download/11#page=1015) は初透磁率を一定とする弱磁場近似です。

<section v-show="['elastic','plastic','crack'].includes(mode)">

## 平面応力と微小変形

板厚方向の応力をゼロとし、等方材料の準静的なつり合いを解きます。B は節点変位からひずみを得る行列、D は弾性行列または弾塑性接線行列、t は板厚です。変形図の倍率は描画だけに用います。

$$
K_e=t\int_{\Omega_e}B^\mathsf{T}D B\,dA,\qquad
\sigma_\mathrm{eq}=\sqrt{\sigma_x^2-\sigma_x\sigma_y+\sigma_y^2+3\tau_{xy}^2}
$$

</section>
<section v-show="mode==='elastic'||mode==='plastic'">

公称ひずみは伸びを初期長さで割った値です。公称応力は右端の水平反力の合計を「高さ × 板厚」で割った値で、穴を差し引く前の断面を基準にします。

<section v-show="shape!=='neck'">

## 円孔と任意形状

外形は左右端が x = 0 と x = 長さに達する単一の多角形です。1 行に 1 輪郭を指定し、各穴を外形の内側に置きます。円孔は正多角形で近似し、[poly2tri](/poly2tri-license.txt) で輪郭に沿って三角形に分割します。分割数は長さ方向の目安です。

左端の全節点の水平変位と左端最下点の鉛直変位を固定し、右端の全節点に水平変位を与えます。両端とも 1 点の場合は回転を防ぐため右端の鉛直変位も固定します。点での拘束や鋭い切欠きの近傍では最大応力の解釈に注意してください。

</section>

</section>
<section v-show="mode==='elastic'&&shape==='neck'">

**確認例**　中央の幅減少率を 0%、ヤング率を 200 GPa、最大公称ひずみを 0.05% にしてください。最終ステップの公称応力は 100 MPa です。幅減少率を 30% に戻し、最大ミーゼス応力の位置と値を比較してください。

## 弾性引張のサロゲートモデル（チェビシェフ多項式）

絞り付き板では、各分割数で幅減少率 10 点、長さと高さの比 7 点、ポアソン比 5 点を組み合わせ、計 350 条件の FEM 解から多項式の係数を事前に求めています。

一様引張の変位を基準に、絞りによる変位の補正量を近似します。各入力を −1〜1 に換算した値を a、b、c、チェビシェフ多項式を T とすると、無次元の補正量は次の形です。

$$
\widehat{\mathbf{w}}(a,b,c)=\sum_{i,j,k}\mathbf{c}_{ijk}\,T_i(a)T_j(b)T_k(c)
$$

予測時は係数を読み込み、補正量に幅減少率と伸びを掛けて節点変位を復元します。変位から平面応力の構成式を使って要素応力と右端反力を計算します。

**確認例**　初期値から幅減少率を 45% に変更し、分割数 32 と 64 で最大応力の推定誤差と計算時間を比較してください。

</section>
<section v-show="mode==='elastic'&&shape!=='neck'">

## 弾性引張のサロゲートモデル（線形解の換算）

線形弾性では変位場は伸びに比例し、応力は伸びとヤング率の積に比例します。初回の FEM 解をこの関係で換算し、形状・分割数・ポアソン比が変わると解き直します。

初回の値を添字 0 で表すと、伸び δ とヤング率 E を変えたときの変位と応力は次の式で求まります。線形弾性の範囲では、直接 FEM との差は主に数値の丸めによるものです。

$$
\widehat{\mathbf{u}}=\frac{\delta}{\delta_0}\mathbf{u}_0,\qquad
\widehat{\boldsymbol{\sigma}}=\frac{E\delta}{E_0\delta_0}\boldsymbol{\sigma}_0
$$

</section>
<section v-show="mode==='plastic'">

## ミーゼス降伏と線形等方硬化

相当塑性ひずみ p の増加に伴い降伏応力が上昇します。各増分で平面応力の関連流れ則を陰的に積分し、Newton 法でつり合いを満たしてから履歴を更新します。硬化係数 H と降伏後の一軸接線係数は異なります。

$$
f=\sigma_\mathrm{eq}-(\sigma_{y0}+Hp)\leq 0,\qquad E_t=\frac{EH}{E+H}
$$

**確認例**　絞り付き板で幅減少率を 0% にし、ほかは初期値のまま計算してください。降伏開始は公称ひずみ 0.125%、0.3% での公称応力は約 253.5 MPa です。局所的に大きなひずみが生じた場合は微小変形の仮定を再検討してください。

## 弾塑性のサロゲートモデル（区分線形補間）

初回は弾性解から最初の要素が降伏する公称ひずみを求めます。降伏後は最大ひずみまでを 40 増分で直接 FEM 計算し、初期状態・降伏点を合わせた 42 点の応答を保存します。降伏に達しない場合は初期状態と終点の 2 点を使います。

公称ひずみ ε を初期降伏ひずみで割った値を z とします。予測したい z を挟む 2 点を選び、変位・応力成分・相当塑性ひずみの各応答 q を次の式で補間します。

$$
z=\frac{E\varepsilon}{\sigma_{y0}},\qquad
\lambda=\frac{z-z_i}{z_{i+1}-z_i},\qquad
\widehat q(z)=(1-\lambda)q_i+\lambda q_{i+1}
$$

材料定数を変える場合は、応力を初期降伏応力で、変位と相当塑性ひずみを初期降伏ひずみで規格化してから換算します。ミーゼス応力は補間した応力成分から計算します。対象は単調引張に限り、除荷や繰り返し負荷には適用できません。

形状・分割数・ポアソン比・硬化係数とヤング率の比が同じ場合、初期降伏ひずみで規格化した負荷範囲内で直近のモデルを再利用します。範囲外の負荷は再計算します。比較時の誤差には FEM の増分幅の違いも含まれます。

**確認例**　円孔板の初期条件で最大公称ひずみを 0.30% としてモデルを作成し、0.23% に変更して比較してください。モデル作成時間と推定時間を分けて記録し、孔の周囲の塑性ひずみを確認してください。

増分解法の参考文献は [J. Bleyer, Elasto-plastic analysis of a 2D von Mises material](https://comet-fenics.readthedocs.io/en/latest/demo/2D_plasticity/vonMises_plasticity.py.html) です。文献の例は平面ひずみを扱います。

</section>
<section v-show="mode==='elastic'||mode==='plastic'">

## モデル性能と直接 FEM との比較

応力–ひずみ曲線は同じ公称ひずみでの直接 FEM と予測を重ねています。下段の Δσ は予測値から FEM 値を引いた差です。正なら過大評価、負なら過小評価です。初期表示は差の絶対値が最大のステップです。

散布図の 1 点は同じ要素の FEM 値と予測値の組です。対角線に近いほど両者は一致します。相対 L² 誤差は全要素の差の大きさを、最大絶対誤差は最も差が大きい要素のずれを示します。

$$
e_{\mathrm{rel}}=100\sqrt{\frac{\sum_e(\widehat q_e-q_e)^2}{\sum_e q_e^2}}\;(\%),\qquad
e_{\max}=\max_e|\widehat q_e-q_e|
$$

同じメッシュの直接 FEM 解を基準とした比較です。実験値との一致やメッシュ分割の妥当性は別途確認してください。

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
