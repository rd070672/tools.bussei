---
layout: page
sidebar: false
aside: false
title: 粉末X線回折解析
description: 結晶構造とX線の波長から粉末回折パターンを描き、ピークの面指数と面間隔を調べます。
toolPath: /tools/xrd
---

<script setup>
import StructurePanel from '../.vitepress/theme/tools/StructurePanel.vue'
import { data } from '../.vitepress/theme/tools/xrd.data.js'
</script>

<StructurePanel :source="data">

## 構造から回折ピークを読む

実測した回折図から格子定数やピーク形状を求める場合は、[相同定・リートベルト解析](/tools/rietveld)を使用する。

[結晶構造Viewer](/tools/crystal/) と同じ方法で、CIF・POSCAR・XYZ・構造例・手入力から構造を決める。構造ファイルはブラウザ内で処理する。粉末試料では結晶粒の方位が無作為と仮定するため、3D 表示を回転しても回折パターンは変化しない。特定方位での回折には [TEM像・電子回折](/tools/tem) を使う。

体心立方 Fe の構造例で Cu Kα₁ を選ぶと、最初の主なピークは $2\theta$ が約 44.6° の (110) である。慣用単位胞の隅と体心が同じ Fe 原子なら、両者の散乱振幅の和は $1+(-1)^{h+k+l}$ に比例する。(100) ではこの因子が0になり、(110) では2になる。これが[体心格子の消滅則](https://dictionary.iucr.org/Systematic_absences)である。スーパーセルでは表示する面指数がそのセルを基準とする。規則配置・ランダム配置では空孔を含むセルが周期的に繰り返される。平均占有率では原子散乱因子に占有率を掛ける。最強線で規格化するため、全サイトの占有率を一律に下げても相対強度は変わらない。

## ピーク位置と強度

$2\pi$ を含めない逆格子ベクトルを $\boldsymbol g=h\boldsymbol a^{*}+k\boldsymbol b^{*}+l\boldsymbol c^{*}$ とすると、面間隔は $d=1/|\boldsymbol g|$ である。波長 $\lambda$ から Bragg 条件 $2d\sin\theta=\lambda$ を満たす回折角 $2\theta$ を求める。

分率座標 $(x_{j},y_{j},z_{j})$ と中性原子の散乱因子 $f_{j}$ から構造因子を計算する。$s=\sin\theta/\lambda$ とし、非偏光の対称反射を想定してローレンツ・偏光因子を掛ける。

$$
F_{hkl}=\sum_{j} f_{j}(s)\exp[2\pi i(hx_{j}+ky_{j}+lz_{j})]
$$

$$
I_{hkl}\propto |F_{hkl}|^2\frac{1+\cos^2(2\theta)}{\sin^2\theta\cos\theta}
$$

同じ角度に重なる反射は積分強度を合算し、代表の指数と反射数を表示する。区間外からの裾も半値全幅の3倍まで含める。装置幅に、結晶子径 D の寄与 0.9λ/(D cos θ) と微視ひずみ ε の寄与 4ε tan θ をラジアン換算して二乗和平方根で加えるガウス近似を用いる。青緑の面は選択した代表指数の面に平行なセル中央断面である。反射一覧は最大の積分強度を、グラフは重ね合わせた曲線の最大高さをそれぞれ 100 とする。隣り合うピークが重なると両者の比は一致しない。条件を変えた図の高さから絶対強度の変化は求められない。単色線を仮定し、Kα₂、配向、熱振動、異常分散、吸収、装置の角度依存性は含めない。結晶子径とひずみは入力値であり、実測データからの推定値ではない。

[粉末回折の計算手順（pymatgen）](https://pymatgen.org/pymatgen.analysis.diffraction.html) ・ [特性X線波長の比較表](https://tigpnano.rcas.sinica.edu.tw/Course/2025_Fall/note/SSP_reciprocal%20lattice%282025%29.pdf#page=24) ・ [XrayDB の Waasmaier 表（H〜Cf）](https://xraypy.github.io/XrayDB/dbschema.html)

## JARVIS の結晶構造を使う

「構造例」で化学式や JARVIS ID（例 JVASP-54）を検索できます。[Bussei Data & AI の層状物質](https://ai.bussei.jp/#layered-materials) と同じデラフォサイト型104件、MAX相126件、遷移金属ダイカルコゲナイドのバルク118件、Ruddlesden–Popper相75件を収録しました。「JARVIS 全件」または各材料群で絞り込めます。

K. Choudhary, [JARVIS-DFT 3D v11](https://doi.org/10.6084/m9.figshare.6815699.v11)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）の第一原理計算から格子と原子座標を抽出しました。対称操作による重複を避けるため、計算セルの全原子を分率座標で P1 として読み込みます。原資料の空間群番号を併記します。面指数は表示セル基準です。菱面体や体心格子の原始胞では慣用セルの指数と異なる場合があります。

</StructurePanel>
