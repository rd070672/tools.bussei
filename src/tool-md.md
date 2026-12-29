---
layout: page
sidebar: false
aside: false
title: 分子動力学（MD）シミュレーション
description: 金属・共有結合・イオン結合系の原子MDと、高分子の粗視化MDをブラウザで計算できます。
toolPath: /tools/md
---
<script setup>
import MolecularDynamics from '../.vitepress/theme/tools/md/MolecularDynamics.vue'
</script>

<MolecularDynamics v-slot="{mode, p}">

<section v-show="mode==='cg'">

## 高分子の粗視化MD

[Kremer–Grest 型のモデル](https://iopscience.iop.org/article/10.1088/0953-8984/2/S/045)では、複数の原子を代表する粒子をビーズと呼びます。各鎖は同じ質量のビーズをつないだ線状高分子です。結合相手は計算中に変わりません。

### ビーズ間の反発と鎖の弾性

$$
\begin{aligned}
U_{\mathrm{WCA}}(r)&=
\begin{cases}
4\varepsilon_{ij}[(\sigma/r)^{12}-(\sigma/r)^6]+\varepsilon_{ij} & r<2^{1/6}\sigma\\
0 & r\ge 2^{1/6}\sigma
\end{cases}\\
U_{\mathrm{FENE}}(r)&=-\tfrac12 KR_0^2\ln[1-(r/R_0)^2]\\
U_{\mathrm{bend}}&=\kappa(1-\cos\theta)
\end{aligned}
$$

反発は全ビーズ対に一度だけ加えます。鎖に沿って隣り合う対には [FENE ばね](https://docs.lammps.org/bond_fene.html)も加えます。ばね定数は 30 ε/σ²、最大伸長は 1.5 σ です。θ は鎖の進行方向の変化角で、直線ならゼロです。曲げ剛性を上げると直線に近い配向が有利になります。

ブレンドは A 鎖と B 鎖を等量含み、ジブロックでは A と B が一本の鎖の中でつながります。非結合 A–B 対だけ反発の強さを変えます。異種接触数は別の鎖の異種ビーズが 1.5 σ 未満にある個数のビーズ平均です。

### 長さと時間の読み方

$$
\tau=\sigma\sqrt{m/\varepsilon},\qquad T^*=k_\mathrm BT/\varepsilon,\qquad
\rho^*=N\sigma^3/V,\qquad P^*=P\sigma^3/\varepsilon
$$

長さ σ、質量 m、エネルギー ε を基準とする換算単位です。実在の樹脂の温度や拡散時間に対応させるには、粗視化の単位と相互作用、摩擦の校正が必要です。

$$
R_g^2=\left\langle\frac{1}{n}\sum_{i=1}^n|\mathbf r_i-\mathbf r_\mathrm{cm}|^2\right\rangle_\mathrm{chains},
\qquad R_e^2=\left\langle|\mathbf r_n-\mathbf r_1|^2\right\rangle_\mathrm{chains}
$$

慣性半径と末端間距離は、各鎖の二乗値を全鎖で平均して平方根を取ります。計算には周期境界を越えても連続する座標を使います。動径分布には結合対も含めます。規則的な初期配置からの短い計算だけで、平衡構造や相分離を判定することはできません。

</section>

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

重心移動とセルの一様な伸縮を除きます。初期の直進運動では平均二乗変位（MSD）は時間の二乗に比例し、格子点の周りの振動だけなら長時間ではほぼ一定になります。拡散係数は、MSD が時間に比例して増える区間の傾きから求めます。三次元の等方的な拡散なら傾きを6で、面内二次元の拡散なら面内成分だけで求めた傾きを4で割ります。

### 急冷とアモルファス形成

二種類の原子の大きさと結合の違いが規則的な配列を妨げます。高温で原子が十分に混合したかを確認し、冷却時間を変えてください。

$$
R_{\mathrm{cool}}=\frac{T_{\mathrm{hot}}-T_{\mathrm{end}}}{\Delta t_{\mathrm{cool}}}
$$

Kob–Andersen 型の初期組成は A 80%、B 20% です。距離とエネルギーの比を採用し、単位は Ar に合わせています。実在の合金の物性値には対応しません。

CuZr の例題では等原子比の B2 構造から開始します。高温保持中に結晶のピークが残る場合は、冷却前の保持時間を延ばしてください。Cu/Ni 拡散対は周期境界を含めて界面が2面あります。同種近接対の割合は初期の基準最近接距離の約 1.23 倍以内で集計します。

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

Morse と Lennard-Jones では初期中央面をまたぐ原子対の相互作用を λ 倍します。初期値 0.45 は弱い界面のモデルです。1 に戻すと均質な結晶になり、すべりで応力が緩和する場合があります。Sutton–Chen と Gupta にはこの補正を加えません。

自由原子の初速度には高さに比例する引張速度を加えます。Langevin 熱浴は、引張方向については初期原子層ごとの平均速度を保ち、速度の揺らぎにだけ作用します。温度の計算からもこの平均運動と対応する自由度を除きます。

つかみ部の倍率は、上下の拘束原子と自由原子の間の対ポテンシャルと力に掛けます。標準の 1 倍で確認し、端から剥がれるときはステップ数を増やして負荷速度を下げます。必要に応じて倍率を上げ、中央のき裂進展と上下端の最近接対残存率を比較します。倍率を上げると端の剛性も変わります。Sutton–Chen と Gupta では結合倍率を変更できません。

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

各試料の外側約4分の1を支持層とし、下側を固定して上側を一定速度で動かします。上側の自由原子にも同じ並進初速度を与えます。熱浴と温度の評価では各原子が初めに属した試料の並進速度を差し引きます。駆動力は上側支持層に働く原子間力の反力です。

平坦面の初期間隔は結晶と同じ層間隔です。2D の Sutton–Chen 模型では、三角格子の内部圧力がゼロになる最近接距離を基準にします。両面に凹凸を付ける場合は、余弦波に沿って原子層を階段状に配置します。高低差は各面の山と谷の層数差、周期数は滑り方向の試料幅に含まれる波の数です。

上側の試料を左にずらしてから、右向きに駆動します。通常は最大3列ずらし、凹凸をかみ合わせる場合は試料幅の半分まで自動調整します。初期のずれは変位に含めません。原子の色は移動後も初めに属した試料を示します。

初期の y ずれは基準の層間隔に加える距離です。負の値で上側を下げ、正の値で上げます。上下の原子間距離が初期最近接距離の 85% 未満になる配置は除きます。90% 未満では初期反発が強くなるため、温度の急上昇に注意してください。

y 方向の速度を負にすると、上側を一定速度で下げます。接触後も押し込みが続くため、速度と計算時間で押し込み量を調整してください。垂直力は初めに上側に属した全原子に働く原子間力の y 成分の和で、上向きを正とします。

表面の変位は、初めに相手側に最も近い原子層の平均変位です。凹凸がある場合は山頂の原子を追跡します。

$$
F_{\mathrm{drive}}=-\sum_{i\in\mathrm{top}}F_{i,x}
$$

$
s(t)=v_{\rm slide}t,\qquad W_x=\int_0^{s} F_{\rm drive}\,ds
$

原子数は上下の試料を合わせた値です。駆動力のピークの前後で原子配置を再生し、接触部の原子が一斉に動くかを確認します。滑り速度を変える場合は、同じ移動距離までの駆動力と仕事を比べます。

初期間隔を変えて接触状態を比較します。垂直荷重は一定に制御していないため、摩擦係数や摩耗率は直接求められません。

</section>
<section v-show="mode==='motion'">

### 原子間力と時間積分

位置エネルギーの勾配から各原子の力を求め、速度 Verlet 法で時間を進めます。古典ポテンシャルの周期系では最小像を使います。DPA では DeePMD-kit が周期像を生成します。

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
<div v-show="['lj','binary','morse'].includes(p.potential)">

各対の σ の 2.5 倍で力とエネルギーが連続的に 0 になるよう線形補正しています。

</div>
<div v-show="p.potential==='sc'">

### Sutton–Chen と金属結合

[Sutton–Chen](https://doi.org/10.1080/09500839008206493) は金属の古典MDに使う経験的な多体ポテンシャルです。第1項は原子対の反発、第2項は周囲の原子からの寄与を合計して求める凝集エネルギーです。表面のように隣接原子が少ない場所では凝集が弱まります。

$$
\begin{aligned}
U&=\varepsilon\sum_i\left[\frac12\sum_{j\ne i}s_{ij}\left(\frac a{r_{ij}}\right)^9-C\sqrt{\rho_i}\right]\\
\rho_i&=\sum_{j\ne i}s_{ij}\left(\frac a{r_{ij}}\right)^6
\end{aligned}
$$

このツールでは Cu と Ni に C = 39.432 を使い、格子定数の 1.5 倍から 1.75 倍まで滑らかに減衰させています。電子状態を明示的に解かず、原子ごとにニュートンの運動方程式を解きます。

</div>

<div v-show="p.potential==='gupta'">

### 金属の多体凝集力

$$
U_i=\sum_j s_{ij}A e^{-p x_{ij}}-\sqrt{\sum_j s_{ij}\xi^2 e^{-2q x_{ij}}},\quad x_{ij}=r_{ij}/r_0-1
$$

Cu と Ni に [Cleri–Rosato の係数（表1の組2）](https://doi.org/10.2320/matertrans.46.1127) を使います。最近接距離の 2.25 倍から 2.4 倍まで滑らかに減衰させた Gupta 型モデルです。配位数が減る表面と内部の原子で位置エネルギーを比べてください。

</div>
<div v-show="['eam','customEam'].includes(p.potential)">

### 金属と合金の埋め込み原子法

$$
U_i=F_{\alpha_i}\left(\sum_{j\ne i} f_{\alpha_j\to\alpha_i}(r_{ij})\right)
+\frac{1}{2}\sum_{j\ne i}\phi_{\alpha_i\alpha_j}(r_{ij})
$$

[EAM の表](https://docs.lammps.org/pair_eam.html)から埋め込み関数、密度寄与、距離と対エネルギーの積を三次補間します。合金では異種原子間の係数を含む一つの表を使います。[係数と出典](/tools/eam/README.txt)を確認してください。

物性比較では原子あたりの体積を V、静的エネルギーを E とし、極小での曲率から体積弾性率を求めます。

$$
B=V_0 E''(V_0),\quad E_\mathrm{coh}=E_\mathrm{atom}-E(V_0),\quad
E_\mathrm{v}=U_{N-1}-(N-1)E(V_0)
$$

表面エネルギーはセルの x 方向に真空を挿入したときのエネルギー増加を、新しい2面の合計面積で割ります。原子位置の緩和や有限温度の効果は含みません。孤立原子の基準エネルギーは係数表に依存します。

</div>
<div v-show="p.potential==='fs'">

### α-Fe の多体ポテンシャル

$$
U_i=\frac12\sum_{j\ne i}V(r_{ij})-A\sqrt{\sum_{j\ne i}\phi(r_{ij})}
$$

[Finnis–Sinclair の鉄用係数（表1）](https://www.jstage.jst.go.jp/article/isijinternational/56/12/56_ISIJINT-2016-408/_html/-char/en) を使います。対相互作用の打ち切り距離は 3.40 Å、密度項は 3.569745 Å です。体心立方格子の第1近接は8個、第2近接は6個です。磁気転移は扱いません。

</div>
<div v-show="p.potential==='tersoff'">

### Tersoff の結合次数

$$
\begin{aligned}
U_i&=\frac12\sum_{j\ne i} f_C(r_{ij})\left[A_{ij}e^{-\lambda_{1,ij}r_{ij}}-b_{ij}B_{ij}e^{-\lambda_{2,ij}r_{ij}}\right]\\
b_{ij}&=\left[1+(\beta_i\zeta_{ij})^{n_i}\right]^{-1/(2n_i)}\\
\zeta_{ij}&=\sum_{k\ne i,j}f_C(r_{ik})g_i(\theta_{ijk})
\end{aligned}
$$

[Tersoff のモデル](https://doi.org/10.1103/PhysRevB.39.5566) では、原子 i の周囲の配位と結合角が、原子 j との引力を変えます。[Si(D)・C・Ge 用の係数](https://github.com/lammps/lammps/blob/develop/potentials/SiCGe.tersoff) を使います。Si では同じ初期配置で Stillinger–Weber と比較できます。

単体の初期格子はダイヤモンド構造です。3C-SiC はこのモデルで静水圧がほぼゼロになる格子定数 4.32106 Å を使います。等原子比の SiGe は Si と Ge の格子定数の平均を使い、各格子点に原子をランダムに割り当てます。

</div>
<div v-show="p.potential==='sw'">

### Si の共有結合と結合角

$$
U=\sum_{i<j} V_2(r_{ij})+\sum_i\sum_{j<k\,;\,j,k\ne i} f(r_{ij},r_{ik})\left(\cos\theta_{jik}+\frac13\right)^2
$$

[Stillinger–Weber](https://doi.org/10.1103/PhysRevB.31.5262) の [Si 用係数](https://github.com/lammps/lammps/blob/develop/potentials/Si.sw) を使います。三体項は四面体角で最小になります。初期格子は格子定数 5.431 Å のダイヤモンド構造です。

</div>
<div v-show="['tf','buck','buck17','bks'].includes(p.potential)">

### イオン間の静電相互作用

$$
U_{ij}=A_{ij} e^{-r/\rho_{ij}}-C_{ij}/r^6-D_{ij}/r^8+
\frac{q_i q_j}{4\pi\varepsilon_0}\frac{\mathrm{erfc}(\alpha r)}r
$$

NaCl と KCl には [Tosi–Fumi の係数（表5.2）](https://repository.lib.ncsu.edu/server/api/core/bitstreams/c161c51e-9581-4979-887f-9f573865fecf/content#page=74) を使います。陽イオンと陰イオンの電荷は +e と −e です。

MgO には [Ball–Grimes の Buckingham 係数（表1）](https://doi.org/10.1103/PhysRevB.72.115437) を使います。形式電荷 ±2e と部分電荷 ±1.7e では、短距離の係数も変わります。どちらも D 項はゼロです。

SiO₂ は Si のダイヤモンド格子の各結合中点に O を置いた理想構造です。[BKS](https://doi.org/10.1103/PhysRevLett.64.1955) の短距離項と部分電荷を使い、静電項を下記の DSF で近似します。短距離での非物理的な引力を避けるため、Si–O が 1.10 Å、O–O が 1.55 Å を下回ると停止します。

上式を 7.8 Å でエネルギーと力がゼロになるようにシフトし、自己エネルギーを補正します。静電項は [DSF 近似](https://doi.org/10.1063/1.2206581)（α = 0.33 Å⁻¹）です。長距離の電場や分極を精密に扱う用途には適しません。

</div>
<div v-show="p.potential==='dpa'">

### 汎用機械学習ポテンシャル

[DPA-4.1-Max-OAM-PFT](https://arxiv.org/abs/2606.02419) の学習済み重みを使い、各ステップでエネルギー・力・ビリアルを計算します。[Matbench Discovery の評価](https://github.com/janosh/matbench-discovery/blob/main/matbench_discovery/models/deepmd/dpa-4.1-max-oam-pft.yml) は材料ごとの精度を保証しません。異なるモデル間ではエネルギーの基準が異なるため、同じ初期配置からの変化量や動径分布を比較してください。

[uv](https://docs.astral.sh/uv/getting-started/installation/) を導入し、保存したスクリプトを起動してください。初回に [DeePMD-kit](https://github.com/deepmodeling/deepmd-kit) と [Li らの重み](https://ndownloader.figshare.com/files/70836393)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を取得します。終了時は Python 側で Ctrl+C を押します。少数原子の短い計算は接続の確認用です。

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

目標圧力を P₀ とし、体積変化をモンテカルロ法で採択します。2D では V は面積で、圧力は単位長さあたりの力です。古典ポテンシャルでは最短辺が打ち切り距離の2倍以下、DPA では 3 Å 以下になる試行を棄却します。

</div>

少数の原子を短時間追う教育用モデルです。実材料の定量予測には、ポテンシャルの適用範囲と系の大きさ、平衡化時間の検証が必要です。

[Bussei Notes · MD](https://notes.bussei.jp/calc/md) · [Lennard-Jones](https://docs.lammps.org/pair_lj_smooth_linear.html) · [Morse](https://docs.lammps.org/pair_morse.html) · [Ar / Kr](https://docnum.univ-lorraine.fr/public/UPV-M/Theses/2001/Kadiri.Yasser.SMZ0136.pdf) · [Cu / Ni, Table I](https://doi.org/10.1103/PhysRevB.96.174208) · [Kob–Andersen](https://doi.org/10.1103/PhysRevE.51.4626) · [Monte Carlo barostat](https://docs.openmm.org/latest/userguide/theory/02_standard_forces.html)

</section>

計算結果は [原子構造・軌跡データ解析](/tools/trajectory) に直接渡せます。保存済みの XYZ や LAMMPS dump も解析できます。

</MolecularDynamics>
