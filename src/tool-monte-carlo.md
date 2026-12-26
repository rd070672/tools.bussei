---
layout: page
sidebar: false
aside: false
title: モンテカルロシミュレーション
description: 磁気秩序、合金の原子配置、粒成長、拡散、粒子の連結性を確率モデルで比較します。
toolPath: /tools/monte-carlo
---
<script setup>
import Lab from '../.vitepress/theme/tools/particles/Lab.vue'
</script>

<Lab v-slot="{mode,p}">

<section v-show="mode==='spin'">

## スピンの熱揺らぎと磁気秩序

正の交換相互作用は平行、負は反平行の配列を好みます。Ising は二方向、XY は面内、Heisenberg は三次元の単位ベクトルを更新します。格子点数と同じ回数の更新試行を 1 MCS とします。

$$
\mathcal H=-\sum_{i<j}J_{ij}\mathbf S_i\cdot\mathbf S_j
-h\sum_i m_i S_i^z-K\sum_i(S_i^z)^2
$$

温度はエネルギーと同じ単位で入力します。Metropolis 法では下式の確率で候補を採択します。熱浴法では局所場から向きを再抽選します。Wolff 法は1クラスターの反転を1回と数えます。

$$
P_{\rm acc}=\min(1,\exp[-\Delta E/(k_BT)])
$$

<div v-show="p.model==='ferro'">

### 相転移を調べる

J₁ = 1、J₂ = 0、磁場ゼロの正方格子では転移点の厳密値は約 2.269 です。温度を 1.6 から 3.1 まで走査し、格子サイズを変えて比熱のピークや Binder 累積量の交点を比べてください。

$$
U_4=1-\frac{\langle M^4\rangle}{3\langle M^2\rangle^2}
$$

</div>
<div v-show="p.model==='anti'||p.model==='ferri'||p.model==='frustrated'">

二部格子では隣接する副格子に逆符号を掛けた交替磁化を見ます。三角格子の反強磁性では全結合を同時に満足できず、この二副格子の指標だけでは秩序を判定できません。

</div>
<div v-show="p.model==='xy'||p.model==='heisenberg'">

連続スピンでは相関関数の距離依存性にも注目します。短距離相互作用のみの等方的な二次元系で有限サイズの磁化が残っても、強磁性長距離秩序の証明にはなりません。

</div>

比熱と磁化揺らぎは1サイトあたりのエネルギーと磁化の大きさの分散から計算します。反強磁性 Ising の揺らぎには交替磁化を用います。

$$
C_V/k_B=N\,\mathrm{Var}(E/N)/(k_BT)^2,\qquad
\chi=N\,\mathrm{Var}(|M|)/(k_BT)
$$

</section>
<section v-show="mode==='alloy'">

## 原子対のエネルギーと規則化

同種対を基準のゼロとし、異種対のエネルギーを指定します。負なら規則配列、正なら相分離が有利です。Canonical では原子を交換して組成を保ち、Semi-grand canonical では化学ポテンシャル差を使って元素種を変えます。

$$
E=\sum_{\langle i,j\rangle}\omega_{\sigma_i\sigma_j}
 -E_{\rm seg}N_{\rm B,seg},\qquad
\alpha_{AB}=1-\frac{P(B|A)}{c_B}
$$

最近接の Warren–Cowley 規則度は、A の隣に B がある条件付き確率を、全体の B の原子分率と比較します。隣に B が多ければ負、少なければ正です。例えば B の原子分率が 0.25 で、A の隣が B である確率が 0.40 なら、規則度は 1 − 0.40/0.25 = −0.60 です。これに対し、副格子規則度は二つの副格子にある B 原子数の差の絶対値を全サイト数の半分で割った値です。

粒界偏析は中央の1列、表面偏析は自由境界の左右端を優先サイトとします。BCC と FCC では単位胞の各基底面を順に表示します。POSCAR の元素名と格子定数は計算対象に合わせて置き換えてください。

</section>
<section v-show="mode==='grain'">

## 粒界移動と組織変化

隣の結晶粒番号を候補とする Potts 型モデルです。上下左右と斜めの結合に距離の逆数で重みを付け、異なる粒番号の界面にエネルギーを与えます。平均径は上下左右で連結した各粒の面積から求めます。

$$
E=\sum_{\langle i,j\rangle}w_{ij}J_{ij}(1-\delta_{q_iq_j})+\sum_i e_i,\qquad D_i=2\sqrt{A_i/\pi}
$$

異常粒成長では粒番号1に接する界面の相対移動度を高くします。再結晶では新しい核が未再結晶領域の蓄積エネルギーを下げながら成長します。異方性は方位差で粒界エネルギーを変えます。

ピン止めでは固定粒子の量をそろえて半径を比較します。焼結では気孔と隣接粒を交換するため気孔面積は保存されます。緻密化や実時間への換算は扱いません。

ナノ組織の粒番号マップは 8〜192 点四方の整数 NPY を読み込めます。正の番号を粒、ゼロ以下を固定領域として扱います。

</section>
<section v-show="mode==='kinetic'">

## 熱活性化過程と実時間

四方向の各移動を熱活性化イベントとし、速度に比例して次のイベントを抽選します。時間は全イベントの総速度と一様乱数から進めます。入力した障壁と試行周波数が時間尺度を決めます。

$$
r_i=\nu_i e^{-E_i^a/(k_BT)},\qquad \Delta t=-\frac{\ln u}{\sum_i r_i}
$$

ランダムウォークでは重複を許し、空孔・格子間拡散では移動先の重複を禁止します。空孔拡散で追跡するのは空孔です。粒界は中央列に沿う跳躍だけ障壁を変更します。

$$
D_{\rm app}=\frac{\langle|\Delta\mathbf r|^2\rangle}{4t},\qquad D_{\rm free}=a^2\nu e^{-E^a/(k_BT)}
$$

周期境界をまたぐ変位も累積します。温度掃引で D を選ぶと対数と逆温度の傾きから活性化エネルギーを推定します。相互拡散の表示値は標識粒子の移動度の目安です。

薄膜は柱の高さを整数で表し、最上層原子だけが移動します。表面拡散では隣接結合の数だけ障壁を加算します。吸着・脱離は空きサイトへの入射と占有サイトからの脱離を競合させます。

</section>
<section v-show="mode==='perc'">

## 連結性と電流経路

各試行で配置を作り直し、左右または上下に連結した集団を探索します。正方格子のサイト占有とボンド連結を比較し、貫通確率が急増する占有率を探してください。

$$
P_{\rm span}=N_{\rm span}/N_{\rm trials},\qquad
\sum_j G_{ij}(V_i-V_j)=0
$$

粒子分散は重なりを許す二次元の配置で、占有面積が目標に達するまで粒子を追加します。多孔質モデルでは占有点を孔と解釈します。実占有率と最大集団の割合は最後の試行の値です。

抵抗網では左右端に 1 V を与え、各結合の抵抗に接触抵抗を加えて電流保存式を解きます。非貫通試行もゼロとして含めた平均コンダクタンスです。

</section>

### 統計と計算時間の読み方

一定温度のスピンと合金では平衡化区間を除き、最大約3,000回の測定から統計を求めます。有効標本数は磁化または規則度の自己相関が初めて負になるまでを目安に推定します。凍結状態や相転移付近では初期配置とシードも変えてください。

温度を変える場合は非平衡の最終値を表示します。追加計算の統計は新しい区間で取り直し、貫通確率だけは累積します。スイープでは各条件を初期配置から計算します。

[ALPS · Phase transition](https://alps.comp-phys.org/tutorials/mcs/mc07/) · [SPPARKS · Potts](https://spparks.github.io/tutorial/html/potts_model_context.html) · [KMC](https://kmos.readthedocs.io/en/latest/topic_guides/kmc_concept.html) · [ナノ組織形成](/tools/nano)

</Lab>
