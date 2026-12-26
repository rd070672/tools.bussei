---
layout: page
sidebar: false
aside: false
title: 平均自由行程の計算
description: 固体中の電子、気体分子、スパッタや MBE で基板に向かう粒子の平均自由行程を見積もります。
toolPath: /tools/mean-free-path
---

<script setup>
import MeanPath from '../.vitepress/theme/tools/MeanPath.vue'
</script>

<MeanPath>

## 固体内の電子と非弾性散乱

光電子などがエネルギーを失うまでに進む距離の平均を、TPP-2M 式で推定する。運動エネルギー $E$ とバンドギャップ $E_{\mathrm g}$ を eV、密度 $\rho$ を g/cm³、モル質量 $M$ を g/mol で入力する。価電子数 $N_{\mathrm v}$ とモル質量は同じ式単位にそろえる。$U=N_{\mathrm v}\rho/M$、$E_{\mathrm p}=28.8\sqrt{U}$ とすると、次式の $\lambda$ は Å である。

$$
\lambda=\frac{E}{E_{\mathrm p}^{2}[\beta\ln(\gamma E)-C/E+D/E^2]}
$$

$$
\begin{aligned}
\beta&=-0.10+\frac{0.944}{\sqrt{E_{\mathrm p}^2+E_{\mathrm g}^2}}+0.069\rho^{0.1}\\
\gamma&=0.191/\sqrt{\rho}\\
C&=1.97-0.91U,\qquad D=53.4-20.8U
\end{aligned}
$$

このツールでは 50〜2,000 eV に限定する。表面法線からの角度 $\theta$ で検出する場合、直進と指数減衰を仮定すると、信号の 95 % を含む深さは $-\ln(0.05)\lambda\cos\theta$ である。例えば $\lambda=20$ Å なら、95%の信号を含む深さは法線方向で約60 Å、法線から60°の方向で約30 Å となる。変わるのは表面から測った深さであり、平均自由行程そのものは変わらない。弾性散乱を考慮した有効減衰長とは区別する。[NIST SRD 82、付録 B](https://www.nist.gov/system/files/documents/srd/SRD82UsersGuideV1-3.pdf#page=36)

## 金属の電気伝導

単一の等方的なバンドを仮定する。抵抗率 $\rho_{\mathrm e}$、キャリア数密度 $n$、有効質量 $m^{*}$、電気素量 $e$、フェルミ速度 $v_{\mathrm F}$ を SI 単位にそろえ、Drude 模型の緩和時間 $\tau$ から輸送平均自由行程を求める。

$$
\tau=\frac{m^{*}}{ne^{2}\rho_{\mathrm e}},\qquad \ell=v_{\mathrm F}\tau
$$

ここで $1$ μΩ·cm は $10^{-8}$ Ω·m である。電流の緩和には不純物などによる弾性散乱も寄与する。[Drude 模型と緩和時間](https://faculty.uaeu.ac.ae/snasri/Notes/My-QHE-March-2017-Notes.pdf#page=5)

## 気体分子

温度 $T$、圧力 $p$ の理想気体で、衝突直径 $d$ の同種剛体球を仮定する。ボルツマン定数を $k_{\mathrm B}$ として、数密度は $n=p/(k_{\mathrm B}T)$ である。分子同士の相対運動を考慮すると次式を得る。

$$
\ell=\frac{1}{\sqrt{2}\pi d^2 n}
$$

代表長さ $L$ に対する比 $\ell/L$ がクヌーセン数である。真空槽では例えば流路の径を $L$ に指定する。[剛体球モデルと平均自由行程（京都大学）](https://fd.kuaero.kyoto-u.ac.jp/ja/webmix.meanfreepath)

## スパッタ・分子線エピタキシー（MBE）

背景気体中を直進する粒子について、発生源から基板までの距離を $L$、有効衝突断面積を $\sigma_{\mathrm{eff}}$ とすると、一様な気体中での平均自由行程と無衝突確率は次式となる。

$$
\ell=\frac{k_{\mathrm B}T}{p\sigma_{\mathrm{eff}}},\qquad
P_{0}=\exp(-L/\ell)
$$

圧力には背景気体の圧力を用いる。飛来粒子の速さを $v$、相対速度の大きさを $u$ とすると $\sigma_{\mathrm{eff}}=\langle \sigma(u)u\rangle/v$ であり、気体分子同士の式の $\sqrt{2}$ は重ねて掛けない。初期値の断面積は比較用の仮定である。散乱後に基板に届く粒子、反応、付着確率は含まないため、無衝突確率だけから成膜速度は求められない。

[真空とスパッタ成膜](https://akita-nct.coop-edu.jp/assets/uploads/2014/12/a2d7b07e07af58e14c07ecaa9e7c6c59.pdf#page=21) ・ [分子線と真空中の輸送](https://lab.semi.ac.cn/library/upload/files/2017/3/2917836500.pdf#page=17)

</MeanPath>
