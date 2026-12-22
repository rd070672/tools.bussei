---
layout: page
sidebar: false
aside: false
title: FDTDシミュレーション
description: 電磁波の伝搬を可視化し、多層膜の反射率・透過率・吸収率や共振特性を調べます。
toolPath: /tools/fdtd
---
<script setup>
import Lab from '../.vitepress/theme/tools/em/Lab.vue'
</script>

<Lab high v-slot="{mode,p}">

<section v-show="mode==='wave'">

## 電磁波はどのように伝わるか

電場と磁場を半格子、半ステップずらして配置し、隣り合う点の差から交互に更新する Yee 法を使います。TMz では面外電場、TEz では面外磁場を波源で励振します。画面の右が x、下が y です。

$$
\begin{aligned}
\varepsilon\partial_t\mathbf E &= \nabla\times\mathbf H-\sigma\mathbf E\\
\mu\partial_t\mathbf H &=-\nabla\times\mathbf E
\end{aligned}
$$

空気中の基準波長は光速を周波数で割った値です。周波数を倍にすると波長は半分になるため、格子数も倍にして波形を比較してください。吸収境界には分割型 PML を用い、外周の反射を抑えます。

<div v-show="p.model==='interface'||p.model==='lens'">

### 界面と屈折角

$$
n_1\sin\theta_1=n_2\sin\theta_2,\qquad n=\sqrt{\varepsilon_r\mu_r}
$$

角度は界面法線から測ります。波源の位相差で進行方向を傾け、境界の前後で波面間隔と傾きを読み取ります。式は損失が小さい場合の目安です。

</div>
<div v-show="p.model==='double'||p.model==='slit'||p.model==='antenna'">

### 開口による回折

開口幅が波長程度になると、波は開口後に広がります。二重スリットでは間隔を広げると、遠方で強め合う方向の間隔は狭くなります。アンテナは導波路の開放端を模した2次元近傍場です。

</div>
</section>

<section v-show="mode==='layers'">

## 多層膜の反射・透過と吸収

空気から垂直に入射する波を考えます。上図は厚さ方向の1次元 FDTD 計算です。下のスペクトルは各界面の多重反射を伝達行列法と等価な再帰式で合成し、透過側の波動インピーダンスを補正して求めます。

$$
R=|r|^2,\qquad T=\frac{Z_0}{Z_s}|t|^2,\qquad A=1-R-T
$$

$$
RL=10\log_{10}R,\qquad SE=-10\log_{10}T
$$

背面が完全導体なら透過率はゼロです。反射損失が −10 dB 以下のとき、入射電力の90%以上を吸収します。透過できる膜では必ず吸収率も確認してください。表示上の対数の下限は −150 dB です。

<div v-show="p.model==='coat'||p.model==='mirror'">

設計波長の4分の1に光学膜厚を合わせます。反射防止膜では屈折率を両側媒質の幾何平均とし、多層ミラーでは屈折率が異なる層を交互に重ねてください。

</div>

分散モデルは各周期の第1層に適用します。時間依存を正の指数で定義し、下式は Lorentz 型です。磁気共鳴では透磁率に同じ項を加えます。Debye 型の特性周波数は緩和時間の逆数を 2π で割った値です。

$$
\Delta\varepsilon_r = \frac{S}{1-(f/f_0)^2+i\gamma f/f_0^2}
$$

</section>

<section v-show="mode==='guide'">

## 導波モードと共振

平行平板では完全導体壁が電場の接線成分をゼロにします。空気中の板間隔を a とすると、TMz の最低次の遮断周波数は次式です。幅を半分にして透過側の振幅を比べてください。

$$
f_c=\frac{c}{2a},\qquad Q\simeq\frac{f_{\rm peak}}{\Delta f_{\rm FWHM}}
$$

誘電体導波路では曲がり部からの放射と光の閉じ込めを観察します。共振器のパルス応答では、ピーク両側の半電力点を補間します。見かけの Q は半電力幅が周波数軸の4区間以上で、観測時間の逆数の1.5倍を超える場合に表示します。

波源の帯域と有限の観測時間もピーク幅に影響します。無損失の閉じた空洞で得る有限幅は数値上の制限を含みます。ステップ数を倍にして比較してください。

</section>

<section v-show="mode==='pattern'">

## 周期構造と干渉

円柱の周期配列では散乱波の位相がそろう条件で反射が強くなります。線欠陥では中央の一列を除き、同じ周波数で波が欠陥に沿って進むかを比較します。

$$
2n_{\rm eff}a\simeq m\lambda_0
$$

式は周期 a に対するブラッグ反射の目安です。上下周期境界では領域高さが周期の整数倍に近くなるようにします。分割リングは完全導体近似です。局所振幅の低下だけでバンドギャップや負の屈折率は判定できません。

</section>

### 計算時間と信頼性

$$
\Delta t=0.65\,\Delta x/c,\qquad
\Delta f_{\rm obs}\simeq 1/(N_t\Delta t)
$$

エネルギー流とエネルギー密度は、半ステップ前後と隣接する格子位置の値を平均し、電場と磁場の時刻と位置を揃えて計算します。吸収境界の内部や完全導体内は観測点に適しません。

正方格子の安定条件内で時間刻みを設定します。自動（0）では初回の確認用に、伝搬時間と波源周期から求めた目安の約半分を使います（1,500〜25,000ステップ）。手動では最大50,000ステップまで指定できます。共振や反射を詳しく調べるときは、格子数と観測時間を別々に増やして結果を比較してください。

多層膜以外のスペクトルは観測点の時系列に Hann 窓をかけた振幅です。周波数軸の刻みを細かくしても観測時間による分解能の限界は残ります。

[Meep · FDTD](https://meep.readthedocs.io/en/latest/Introduction/) · [Meep · Field synchronization](https://meep.readthedocs.io/en/latest/Synchronizing_the_Magnetic_and_Electric_Fields/) · [Meep · Waveguides and spectra](https://meep.readthedocs.io/en/latest/Python_Tutorials/Basics/) · [電磁界シミュレーション](/tools/electromagnetics)

</Lab>
