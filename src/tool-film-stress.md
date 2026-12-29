---
layout: page
sidebar: false
aside: false
title: 薄膜応力と基板の反り
description: 成膜前後の基板の反りから薄膜の面内応力を求め、熱処理による変化を見積もります。
toolPath: /tools/film-stress
---

<script setup>
import FilmStress from '../.vitepress/theme/tools/FilmStress.vue'
</script>

<FilmStress>

## 反りから膜応力を求める

初期設定は二層板理論である。成膜前後の曲率を円弧の関係から個別に求め、力と曲げモーメントの釣り合いから膜厚平均の応力を求める。膜と基板の厚さの比を $r=t_f/t_s$、二軸弾性率の比を $m=M_f/M_s$ とする。

$$
\kappa(w)=\frac{8w}{L^2+4w^2},\quad
\bar{\sigma}_f=\frac{M_st_s^2}{6t_f}\frac{1+mr^3}{1+r}
[\kappa(w_1)-\kappa(w_0)]
$$

熱応力は下記の薄膜近似の熱応力を $1+mr+3mr(1+r)^2/(1+mr^3)$ で割る。膜表面と膜側界面の応力には膜内の曲げを含める。[有限膜厚の補正](https://www.sciencedirect.com/science/article/pii/S0040609015012602)を比較するには「Stoney 薄膜近似」に切り替える。

### Stoney 薄膜近似

平板の片面に薄膜が一様についたとする。膜側から見て凹の反りを正とし、両端の距離 $L$、成膜前後の中央の反りを $w_{0}, w_{1}$ とする。曲率変化 $\Delta\kappa$ と測定時の膜応力 $\sigma$ は、小たわみ近似と [Stoney の式](https://www.mdpi.com/2076-3417/11/11/5140) から次のようになる。

$$
\Delta\kappa \simeq \frac{8(w_{1}-w_{0})}{L^{2}},\qquad
\sigma=\frac{M_{s}t_{s}^{2}}{6t_{f}}\Delta\kappa
$$

$t_{s}$ は基板厚さ、$t_{f}$ は膜厚、$M_{s}$ は基板の二軸弾性率である。長さを m、弾性率を Pa にそろえると応力は Pa になる。初期値の 50 mm 径で反りが 5 µm 増えると、曲率変化は 0.016 m⁻¹、膜応力は約 +602 MPa（引張）である。逆計算では成膜時の応力を指定する。寸法だけでは応力の符号や大きさは決まらない。

## 熱応力を分ける

成膜温度 $T_{d}$ での導入応力を $\sigma_{d}$ とする。基板と膜の線膨張係数を $\alpha_{s},\alpha_{f}$、膜のヤング率とポアソン比を $E_{f},\nu_{f}$ とすると、温度 $T$ における応力は次式となる。

$$
\sigma(T)=\sigma_{d}+\frac{E_{f}}{1-\nu_{f}}(\alpha_{s}-\alpha_{f})(T-T_{d})
$$

例えば Si 上の Cu は冷却時に基板より大きく縮もうとするため、拘束されると引張の熱応力が加わる。測定時の応力からこの寄与を引いた値が成膜時の推定値である。成膜から最初の測定までに緩和が起きると分離できない。

保持中の緩和率を $r$ とすると、保持後の応力は熱処理温度に達した時点の $(1-r)$ 倍である。そこから測定温度までの熱応力を加える。緩和率は実験から見積もる仮定値であり、保持時間や塑性変形による緩和の予測は含まない。広い温度範囲では温度区間で平均した物性値を使う。

## 適用範囲と物性値

自由に変形できる弾性平板と完全接合を仮定する。Stoney 近似では基板が膜より十分厚い必要がある。長方形でも長辺・短辺の曲率は等しいと仮定する。異方的な主応力の方向、短冊状の梁、固定端、部分成膜、多層膜、座屈・剥離は扱わない。反りの最大値と最小値の差だけでは符号は決まらない。

金属には [WebElements の物性表（Cu の例）](https://webelements.com/copper/physics.html) を用い、等方体として $M=E/(1-\nu)$ とした。Si (001) は [面内二軸弾性率 180.5 GPa](https://web.mit.edu/scholvin/www/mq753/Documents/Stress%20-%20celebrating_the_100th_anniversary_of_the_stoney_equation_for_film_stress.pdf#page=8) と [300 K の線膨張係数](https://www.ioffe.ru/SVA/NSM/Semicond/Si/thermal.html) を用いた。薄膜の配向や組織によってバルク値と異なるため、測定値があれば置き換える。

</FilmStress>
