---
layout: page
sidebar: false
aside: false
title: 分子動力学（MD）シミュレーション
description: 材料・原子数・ポテンシャルを選び、原子の運動、き裂進展、薄膜形成など7種類のMD計算と軌跡解析ができます。
toolPath: /tools/md
---
<script setup>
import MolecularDynamics from '../.vitepress/theme/tools/md/MolecularDynamics.vue'
</script>

<MolecularDynamics v-slot="{mode, p}">

<section v-show="mode==='motion'">

## 原子の運動と熱平衡

原子間の引力と斥力が運動を決めます。低温の結晶では原子が格子点の周りで振動し、十分に高温では隣り合う原子が入れ替わります。

$$
T=\frac{2K_{\mathrm{int}}}{d(N_{\mathrm{free}}-1)k_{\mathrm B}}
$$

原子数は空孔を除いた個数です。完全な格子を作れない場合は、余った格子点をシードに従ってランダムに空孔とします。格子振動だけを比較するときは、空孔のない条件を選んでください。

温度は運動する原子の重心速度を引いた運動エネルギーから求めます。d は次元です。速さの分布を熱平衡の理論曲線と比べてください。

### 融解・凝固と温度履歴

NVT または NPT で「加熱・保持・冷却」を選びます。保持と冷却に割り当てた割合の残りが加熱区間です。初期温度と保持温度を同じにすると、高温保持から始められます。

結晶を加熱すると原子の振動が大きくなり、融解すると長距離秩序が失われます。格子の遠くまで並んでいた動径分布関数のピークが消えるかを確認します。

$$
T(t)=T_{\mathrm{hot}}+(T_{\mathrm{end}}-T_{\mathrm{hot}})\frac{t-t_1}{t_2-t_1}
$$

式は冷却区間の設定温度です。冷却を始める時刻を t₁、終える時刻を t₂ とします。短時間では再結晶化しない場合があります。単一の昇温計算から平衡融点は決まりません。

### 拡散と平均二乗変位

時間変化で平均二乗変位を選び、低温と高温で傾きを比べます。周期境界を越えても原子の座標は連続的に追跡します。

$$
\begin{aligned}
\mathrm{MSD}(t)&=\frac1N\sum_i|\Delta\mathbf r_i(t)|^2\\
D&=\frac{1}{2d}\frac{d\,\mathrm{MSD}}{dt}
\end{aligned}
$$

重心移動とセルの一様な伸縮を除きます。初期の直進運動や格子振動を除外し、長時間で直線となる範囲のみで拡散係数を評価します。

### 急冷とアモルファス形成

二種類の原子の大きさと結合の違いが規則的な配列を妨げます。高温で原子が十分に混合したかを確認し、冷却時間を変えてください。

$$
R_{\mathrm{cool}}=\frac{T_{\mathrm{hot}}-T_{\mathrm{end}}}{\Delta t_{\mathrm{cool}}}
$$

Kob–Andersen 型の初期組成は A 80%、B 20% です。距離とエネルギーの比を採用し、単位は Ar に合わせています。実在の合金の物性値には対応しません。

急冷後の動径分布、平均二乗変位、局所構造を併せて調べます。短い計算で結晶化が見えなくてもガラス形成を確定できません。

</section>
<section v-show="mode==='strain'">

## 変形と応力の測定

左端を固定し、右端を一定速度で動かします。右端の移動方向を変えると引張・圧縮・せん断を比較できます。

$$
\varepsilon=\frac{\Delta u}{L_0},\qquad \sigma=\frac{F_{\mathrm{ext}}}{A_0}
$$

$
|\dot\varepsilon|=\frac{|\varepsilon_{\rm end}|}{N_{\rm step}\Delta t}
$

同じ最終ひずみでステップ数を倍にすると、変形速度は半分になります。応力が急に下がる前後で配置を再生し、すべりやくびれが生じる位置を調べます。せん断では右端の横変位とその方向の反力を使います。

初期のつかみ間隔と断面積を基準にします。2D では断面積の代わりに初期幅を用います。原子数が少なく変形速度が大きいため、実験の強度とは直接比較できません。

</section>
<section v-show="mode==='crack'">

## 切欠きからのき裂進展

左端の中央から指定長さに相当する原子列を除きます。下端を固定し、上端を一定速度で引き上げると、切欠きの先端に応力が集中します。上端の反力を初期断面積で割った公称応力と、き裂の進展を比較します。

$
U_{ij}^{\rm int}=\lambda U_{ij},\qquad
\Delta a(t)=x_{\rm front}(t)-x_{\rm front}(0)
$

Morse と Lennard-Jones では初期中央面をまたぐ原子対の相互作用を λ 倍します。初期値 0.45 は弱い界面のモデルです。1 に戻すと均質な結晶になり、すべりで応力が緩和する場合があります。Sutton–Chen にはこの補正を加えません。

中央面をまたぐ初期最近接対のうち、距離が初期原子間隔の 1.5 倍以内に残る最も左の対を先端とします。位置は変形前の座標で測ります。面外へ逸れたき裂や塑性変形は正確に追えないため、配置も確認してください。破壊靱性を求める計算ではありません。

</section>
<section v-show="mode==='boundary'">

## 双結晶と粒界

二つの結晶を面内で方位差の半分ずつ逆方向に回し、中央で接合します。粒界付近では配位の乱れによって原子のエネルギーが変わります。

$$
\gamma_{\mathrm{gb}}=\frac{E_{\mathrm{bi}}-E_{\mathrm{ref}}}{A_{\mathrm{gb}}}
$$

方位差を 0° と 25° にして、色分けを位置エネルギーに切り替えます。中央の接合面と外周の自由表面を区別し、緩和後も高いエネルギーが残る場所を探します。接合時に極端に近い原子対は片側を除きます。

粒界エネルギーの評価には原子数と自由表面の寄与をそろえた参照系が必要です。この計算では接合直後の構造緩和を観察します。

</section>
<section v-show="mode==='nano'">

## ナノ粒子の表面と焼結

小さな粒子ほど、配位数の少ない表面原子の割合が大きくなります。2粒子が接触し、接合部が広がると、自由表面が減少します。

$$
E_{\mathrm{surface}}\simeq\gamma A
$$

原子数は粒子全体の合計です。2粒子ではほぼ半数ずつに分け、向かい合う最外層の間隔を指定します。接触後は中央のネックが太くなるか、原子が表面から移動するかを追います。

初期間隔と温度を変え、接合部の形と位置エネルギーを比べます。2D では表面積を外周の長さに読み替えます。

</section>
<section v-show="mode==='film'">

## 薄膜形成と入射エネルギー

基板の最下層を固定し、上方から同種の原子を一度に入射します。入射エネルギーは表面に垂直な方向の初速度を決めます。

$$
v_{\perp}=\sqrt{\frac{2E_{\mathrm{in}}}{m}}
$$

基板原子数と入射原子数を別々に設定します。黄色の原子を上方の複数の高さに配置し、同時に出発させるため、基板への到達時刻は異なります。入射数を固定し、入射エネルギーを変えて反射と表面の乱れを比べます。

初期温度と熱浴は可動基板原子に適用します。入射原子は面に垂直な初速度だけを与えます。「基板温度」は可動基板原子の重心運動を除いた値です。「温度」と速さの分布には飛行中の原子を含め、固定原子と駆動原子は除きます。

入射原子に直接熱浴をかけず、基板との衝突でエネルギーを交換させます。連続成膜や化学反応は扱いません。

</section>
<section v-show="mode==='friction'">

## 接触面のすべりと摩擦

下端を固定して上端を一定速度で駆動すると、界面で原子の再配列が起こります。すべりに必要な力と界面の変化を同時に観察します。

$$
F_{\mathrm{drive}}=-\sum_{i\in\mathrm{top}}F_{i,x}
$$

$
s(t)=v_{\rm slide}t,\qquad W=\int_0^{s} F_{\rm drive}\,ds
$

原子数は上下の試料を合わせた値です。駆動力のピークの前後で原子配置を再生し、接触部の原子が一斉に動くかを確認します。滑り速度を変える場合は、同じ移動距離までの駆動力と仕事を比べます。

初期間隔を変えて接触状態を比較します。垂直荷重は一定に制御していないため、摩擦係数や摩耗率は直接求められません。

</section>
<section v-show="mode==='motion'">

### 原子間力と時間積分

位置エネルギーの勾配から各原子の力を求め、速度 Verlet 法で時間を進めます。周期系は最小像を使い、表面を含む系では外側に周期像を置きません。

$$
m_i\ddot{\mathbf r}_i=-\nabla_i U
$$

<div v-show="p.potential==='lj'||p.potential==='binary'">

$$
U_{ij}(r)=4\varepsilon_{ij}\left[\left(\frac{\sigma_{ij}}r\right)^{12}-\left(\frac{\sigma_{ij}}r\right)^6\right]
$$

ε は井戸の深さ、σ はシフト前のエネルギーが 0 になる距離です。二成分系では AA を基準に AB と BB の比を指定します。

</div>
<div v-show="p.potential==='morse'">

$$
U_{ij}=\varepsilon_{ij}\left(e^{-2\alpha(r-r_0)}-2e^{-\alpha(r-r_0)}\right)
$$

平衡距離は σ の 2 の 6 乗根倍に設定しています。α が大きいほど井戸が狭くなります。

</div>
<div v-show="p.potential!=='sc'">

各対の σ の 2.5 倍で力とエネルギーが連続的に 0 になるよう線形補正しています。

</div>
<div v-show="p.potential==='sc'">

$$
\begin{aligned}
U&=\varepsilon\sum_i\left[\frac12\sum_{j\ne i}s_{ij}\left(\frac a{r_{ij}}\right)^9-C\sqrt{\rho_i}\right]\\
\rho_i&=\sum_{j\ne i}s_{ij}\left(\frac a{r_{ij}}\right)^6
\end{aligned}
$$

Sutton–Chen 型では周囲の原子からの密度寄与を合計して多体の凝集力を求めます。Cu と Ni で C は 39.432 です。打ち切り関数は格子定数の 1.5 倍から 1.75 倍で滑らかに減衰します。

</div>

### 温度・圧力と計算の限界

NVE では熱浴を使いません。外部から仕事がないとき、全エネルギーの変化は時間刻みの妥当性を判断する目安です。NVT と NPT は Langevin 熱浴を使います。

<div v-show="p.ensemble==='NPT'">

$$
\begin{aligned}
P&=\frac{2K+\sum_{i<j}\mathbf r_{ij}\cdot\mathbf F_{ij}}{dV}\\
\Delta W&=\Delta U+P_0\Delta V-Nk_{\mathrm B}T\ln\frac{V'}{V}
\end{aligned}
$$

目標圧力を P₀ とし、体積変化をモンテカルロ法で採択します。2D では V は面積で、圧力は単位長さあたりの力です。セルの最短辺が打ち切り距離の2倍以下になる試行は棄却します。

</div>

少数の原子を短時間追う教育用モデルです。実材料の定量予測には、ポテンシャルの適用範囲と系の大きさ、平衡化時間の検証が必要です。

[Bussei Notes · MD](https://notes.bussei.jp/calc/md) · [Lennard-Jones](https://docs.lammps.org/pair_lj_smooth_linear.html) · [Morse](https://docs.lammps.org/pair_morse.html) · [Ar / Kr](https://docnum.univ-lorraine.fr/public/UPV-M/Theses/2001/Kadiri.Yasser.SMZ0136.pdf) · [Cu / Ni, Table I](https://doi.org/10.1103/PhysRevB.96.174208) · [Kob–Andersen](https://doi.org/10.1103/PhysRevE.51.4626) · [Monte Carlo barostat](https://docs.openmm.org/latest/userguide/theory/02_standard_forces.html)

</section>
<section v-show="mode==='analysis'">

## CuとFeで比べる

Cuの初期配置では配位数12、ボロノイ多面体は四角形12面です。Feの例では第2近接まで数えると配位数14となり、四角形6面と六角形8面が現れます。カットオフを2.7 Åに下げるとFeの第2近接が外れます。判定がどう変わるか確認してください。3例とも理想結晶に周期的な変位を与えた教材で、実測値や温度を指定したMDの計算結果ではありません。

## 入力形式

- 複数フレームのXYZは原子数、コメント、元素と x y z の順で記述し、全フレームで行の順序をそろえます。拡張XYZは直交する軸平行の Lattice と先頭の species, pos に対応します。通常のXYZでは必要に応じて周期セルの辺長を入力してください。
- LAMMPS dump は3方向周期の直方体、id と type または element、座標は x y z、xs ys zs、xu yu zu に対応します。原子IDで並べ替えます。距離は Å にそろえてください。
- 固定セル・固定原子数、1フレーム2,000原子、合計30万座標、最大5,000フレーム・32 MBまで。大規模な軌跡は間引いてください。

## グラフと局所構造の読み方

動径分布関数は選んだ原子対について、距離の各区間に入る対の数を、一様分布で期待される数で割ります。周期系では最短辺の半分までの最小像を使用し、非周期ではカットオフの2倍までの原子対の実数（個数）を示します。元素の指定はこのグラフにのみ適用されます。

[共通近接原子解析（CNA）](https://docs.lammps.org/compute_cna_atom.html)では近接原子同士の結合を調べ、FCC・HCP・BCC・正二十面体（ICO）に分類します。FCCとHCPは第1近接、BCCは第2近接まで入るようにカットオフを設定します。Otherには表面、欠陥、熱変位や設定値による判定不能も含まれます。局所構造のみから結晶相の存在は確定できません。

ボロノイ多面体は原子半径に重みを付けず、選んだ原子と周囲の原子との垂直二等分面から求めます。小さな面も数えるため、わずかな変位で面の数が変わります。

平均二乗変位は初期配置を基準に $\mathrm{MSD}(t)=N^{-1}\sum_i|\mathbf r_i(t)-\mathbf r_i(0)|^2$ で計算します。重心移動を含みます。周期境界では隣り合うフレーム間の各方向の変位がセル長の半分未満と仮定し、xu yu zu の場合は連続座標を直接使います。[分子動力学法の解説](https://notes.bussei.jp/calc/md)

</section>
</MolecularDynamics>
