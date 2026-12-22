---
layout: page
sidebar: false
aside: false
title: 基板・薄膜の格子不整合
description: 基板と薄膜の結晶面を選び、面内の格子ミスマッチを比較します。接合モデルと参照用のスラブを CIF・POSCAR で保存できます。
toolPath: /tools/interface
---

<script setup>
import StructurePanel from '../.vitepress/theme/tools/StructurePanel.vue'
import { data } from '../.vitepress/theme/tools/interface.data.js'
</script>

<StructurePanel :source="data">

## 格子ミスマッチと面の選び方

基板と薄膜の界面に平行な二つの並進ベクトルを $u,v$ とする。各方向のミスマッチは、整合前の長さ $L$ を用い、基板を基準に次式で表す。

$$
f=\frac{L_{\mathrm{film}}-L_{\mathrm{sub}}}{L_{\mathrm{sub}}}\times100\ \%
$$

正なら薄膜の方が長く、負なら短い。例えば MgO(001) の [110] 方向の最短並進は $4.212/\sqrt{2}$ Å、Fe(001) の [100] 方向は $2.8665$ Å である。面内で45°回転した対応ではミスマッチは約 −3.75% となり、薄膜だけを基板に合わせるには約 +3.90% の伸びが必要である。[Fe/MgO の面方位と実験例](https://pmc.ncbi.nlm.nih.gov/articles/PMC10302391/)

各材料の低指数面など5面ずつを対象に、面内原始セルから指定倍率以下の部分格子を列挙し、短い基底とその近傍の向きの組み合わせを比較する。六方晶の面と方向は3指数で示し、(001) は底面 (0001) に対応する。面積倍率は原始セルの面積に対する比であり、辺の長さの比ではない。

基板と膜の面内ベクトルをそれぞれ列に並べた行列を $S,F$ とする。薄膜を基板に整合させる変形 $S F^{-1}$ の二つの特異値を $\lambda_i$ とすると、主ひずみは $\lambda_i-1$ である。絶対値の大きい方を小さくする順に候補を並べ、同じ値なら小面積を優先する。角度差もひずみに反映される。この順位は探索範囲内の幾何学的な比較であり、界面の安定性には終端、結合、欠陥や緩和も影響する。[面内格子の照合手法（Zur・McGill）](https://doi.org/10.1063/1.333084)

## 接合セルとエネルギーの求め方

基板の格子を固定し、薄膜の面内だけを一様に変形する。面間隔は向かい合う最外原子面間の高さの差、真空幅は周期境界を挟む外側の原子面間の距離である。界面の最近接距離は面内の周期性も含めて求める。接合前には終端と面内移動を変えて原子の接近を調べる。極性面や非対称スラブでは電荷補償や双極子補正も検討する。

接合構造と、そこから片側ずつを除いた二つのスラブで、原子数の対応、面内ひずみ、外面の状態および計算条件をそろえる。界面が一つの真空付きセルで、基板単独・薄膜単独・接合後の全エネルギーを $E_{\mathrm{s}},E_{\mathrm{f}},E_{\mathrm{j}}$（eV）、界面積を $A$（Å²）とすると、界面を引き離す仕事（分離仕事）$W$（J/m²）は次式で求まる。

$$
W=16.02176634\,\frac{E_{\mathrm{s}}+E_{\mathrm{f}}-E_{\mathrm{j}}}{A}
$$

係数は 1 eV/Å² を J/m² に換算する値である。例えば合計で $-242.00$ eV の二つのスラブが、接合後に $-242.85$ eV になれば、分離に必要なエネルギーは $0.85$ eV となる。初期値は計算方法を示す仮想例である。

結合を切った直後の原子位置に固定すれば、得られるのは緩和前の分離仕事である。分離後の両表面も緩和して平衡状態を比較したときの可逆な仕事を付着仕事と呼ぶ。実際の剥離で生じる塑性変形などの損失は含まない。[分離仕事の定義](https://www.intechopen.com/chapters/52123)

### 表面エネルギーを加える

上下が等価な二面を持つ化学量論的なスラブを用意する。全エネルギーを $E_{\mathrm{slab}}$、同じ面内ひずみのバルクの式単位あたりのエネルギーを $e_{\mathrm{bulk}}$、スラブの式単位数を $N$、片面の面積を $A_{\mathrm{surf}}$ とする。単体では式単位を原子と読み替える。エネルギーを eV、面積を Å² で入れると、表面エネルギーは次式で得られる。

$$
\gamma=16.02176634\,\frac{E_{\mathrm{slab}}-N e_{\mathrm{bulk}}}{2A_{\mathrm{surf}}}
$$

二面の終端が異なると、単純な差し引きで分かるのは両面の寄与の和までである。非化学量論表面では各元素の化学ポテンシャルも指定する。[表面スラブの作成と収束](https://ceder.berkeley.edu/publications/2013_Wenhao_Sun_Surface_Slabs.pdf)

接合に使った二つの面の表面エネルギー $\gamma_{\mathrm{s}},\gamma_{\mathrm{f}}$ を同じひずみと参照条件で別途求めると、界面エネルギーは $\gamma_{\mathrm{int}}=\gamma_{\mathrm{s}}+\gamma_{\mathrm{f}}-W$ となる。緩和の条件を明示し、層厚、真空幅、波数点に対する収束を確認する。[付着仕事と界面エネルギーの計算例](https://doi.org/10.1021/acs.jpcc.0c11485)

## 格子定数の参照先

初期値は各構造の参考値である。薄膜は金属、二元系、その他の薄膜、酸化物に分け、各群を主な金属元素の原子番号順に並べた。Mn は面心正方晶にひずんだ γ 相の推定値、MnN は θ 相の正方晶、Fe₄N は γ′ 相を使う。室温の安定相と異なる場合がある。成長温度での比較や第一原理計算では、実測値や同じ計算条件で最適化した値に置き換える。

- 基板・薄膜の [斜方晶 HfO₂](https://mdr.nims.go.jp/datasets/2a7adb0e-fbb2-4c58-9a88-1a1208d84044?locale=en) は Pca2₁（空間群 29）で、格子角はすべて 90° とする。Atsushi Togo の NIMS 公開データ（mp-685097、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を用いた。[単斜晶 ZrO₂（表 I）](https://doi.org/10.1103/PhysRevB.81.085119) は b 軸を主軸とし、β は a 軸と c 軸のなす角とする。両相の探索面は (001)、(010)、(100)、(110)、(111) とする。
- [信光社の MgO 基板](https://www.shinkosha.com/product/epi_substrate/mgo/)・[SrTiO₃ 基板](https://www.shinkosha.com/product/epi_substrate/srtio3/)
- [WebElements の結晶構造表（Fe）](https://www.webelements.com/iron/crystal_structure_pdb.html)・[Si と Ge の格子定数](https://www.ioffe.ru/SVA/NSM/Semicond/SiGe/basic.html)
- [半導体の格子定数（北海道大学、表1.2）](https://eprints.lib.hokudai.ac.jp/repo/huscap/all/91024/NEMOTO_Kazuhiro.pdf#page=40)
- [γ-Mn の格子定数の推定](https://doi.org/10.1103/PhysRevB.75.054419)・[θ-MnN の面心正方晶表示](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=927879)・[γ′-Fe₄N の結晶構造](https://pubs.acs.org/cgdefu/article/22/7/4618/377239/Iron-Nitride-Thin-Films-Growth-Structure-and)
- [ScN・TiN・VN の格子定数](https://doi.org/10.1016/S0039-6028(03)00927-0)・[NiO の岩塩構造](https://www.sciencedirect.com/science/article/pii/S0040609011000691)・[α-Ta の体心立方構造](https://www.sciencedirect.com/science/article/pii/S1359645416309661)

</StructurePanel>
