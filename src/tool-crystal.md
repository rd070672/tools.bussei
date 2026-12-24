---
layout: page
sidebar: false
aside: false
title: 結晶構造Viewer
description: CIF・POSCAR の読み込みや手入力で結晶を表示し、元素ごとに欠損率を指定できます。ファイル名・内容・入力値はブラウザ内で処理し、外部には送信しません。
toolPath: /tools/crystal/
---

<script setup>
import StructurePanel from '../.vitepress/theme/tools/StructurePanel.vue'
import { data } from '../.vitepress/theme/tools/crystal.data.js'
</script>

<StructurePanel :source="data">

## 結晶構造の組み立て方と見方

「☆ お気に入りに保存」で、表示中のセルの格子・原子位置・占有率をこのブラウザに保存できる。「構造例・お気に入り」から、結晶構造Viewerと生成AIによる結晶構造予測・探索のどちらでも開ける。サイトデータを消去すると保存した構造も削除される。

結晶系は格子の対称性を大きく分けた7種類の分類である。空間群は並進・回転・鏡映などを組み合わせた230種類の対称性を表す。番号から選ぶと、対応する結晶系と格子の中心化が設定される。

分率座標 $(x,y,z)$ の位置は、格子ベクトルを使って $\boldsymbol{r}=x\boldsymbol{a}+y\boldsymbol{b}+z\boldsymbol{c}$ と表せる。独立な原子位置に空間群の対称操作を施し、周期的に重なる点を除いて全原子位置を求める。空間群と元素数だけでは、物質の組成比や原子位置は決まらない。仮配置は対称性を確認するための例であり、物性計算には実験・計算で確かめた座標を使う。

- ユニットセルは入力格子、原始胞は元素配置を保つ最小体積の並進単位である。スーパーセルは入力格子を各軸に沿って繰り返す。境界上の複製は原子数に含めない。
- 方位 [uvw] は直接格子の方向、面 (hkl) の法線は逆格子の方向である。どちらも表示中のセルを基準とし、指定した側からセルの中心を見る。例えば $2\times1\times1$ のスーパーセルでの [110] は、元のセルの [210] に対応する。球の大きさは模式的で、結合線は原子間距離を基準に表示する。
- CIF は分率座標または標準軸の直交座標を読み、明示された対称操作を優先する。軸と原点の設定を確認すること。単一元素の部分占有は読み込める。混合サイト・磁気対称性を含む CIF の読み込みには対応していない。POSCAR・CONTCAR は記載された全原子を使う。
- XYZ は1フレームを使う。格子ベクトルを含まない場合は周期セルの辺長 a b c（Å）を入力する。斜交セルでは続けて α β γ（度）を指定する。

## 原子空孔の作り方

構造例で正方晶 BaTiO₃ を選び、スーパーセルを $2\times2\times2$ にする。格子欠陥の O 欄に 10 と入力すると、酸素の 24 サイトから 2 個を取り除く。実際の酸素欠損率は $2/24\times100\simeq8.33$ % で、残る原子は Ba 8 個、Ti 8 個、O 22 個である。

- **ランダム配置と規則配置**では、欠損を入れる前の対象原子数を $N$、指定した欠損率を $p$ % とし、$Np/100$ を四捨五入して空孔数を決める。セルの種類や倍率を変更すると、母構造から計算し直す。対象が少ないと空孔数が 0 になる場合がある。
- 同じ元素に複数の独立位置がある場合、サイト別に指定できる。正方晶 BaTiO₃ のユニットセルでは酸素が O1 に 1 個、O2 に 2 個ある。O2 だけを 50 % 欠損させると酸素全体では 3 個中 1 個が空孔になる。番号は元素ごとの入力順で、対称操作で展開した位置とその反復をまとめて扱う。指定方法を切り替えると、分割・統合される元素の欠損率は 0 に戻る。POSCAR、P1、独立位置が 100 を超える構造では元素別に指定する。
- **規則配置**では、a・b・c のいずれかの分率座標で層を区別し、層番号の間隔が均等になるように選ぶ。例えば c 方向に等価な O1 が 4 層あれば、50 % で第 1・第 3 層を除く。空孔数が層の途中で指定数に達する場合は、面内の座標順に等間隔で選ぶ。
- <strong>平均占有率（VCA 型）</strong>では、各原子の占有率を入力値の $(1-p/100)$ 倍にする。欠損率 10 % の酸素 24 サイトでは平均 21.6 原子となる。散乱への寄与を平均化する近似で、電子状態の計算や局所的な空孔の相関は含まない。
- **ランダム配置**では再配置で空孔の位置を無作為に選び直す。同じ入力順・セル・欠損率・配置番号で同じ配置を再現できる。破線の円は空孔の位置を手前に重ねた目印である。構造緩和や電荷補償、空孔の安定性の評価は行わない。

## 構造例と出力形式

「代表例」では異なる構造型を優先した。全件検索には化学式（例 Fe3GeTe2）、構造型、空間群番号が使える。[粉末 XRD](/tools/xrd) と [TEM](/tools/tem) も同じ構造例を使う。

「構造例」から金属、半導体、酸化物、窒化物などを選び、手入力に切り替えると格子定数や独立な原子位置を確認できる。格子定数は説明用の近似値である。[半導体の格子定数（APS）](https://7id.xray.aps.anl.gov/calculators/crystal_lattice_parameters.html)、[黒鉛の積層](https://aflow.org/p/W4SC/)、[ウルツ鉱型の座標](https://aflow.org/prototype-encyclopedia/6CGK/)、[Fe₄N の構造](https://doi.org/10.7498/aps.64.156301) を参照した。

画面の回転や境界原子の表示は出力座標に影響しない。入力時の選択的な原子固定条件（Selective dynamics）は保存されない。CIF は対称操作を展開した P1 とし、各サイトの占有率を記録する。全占有の構造では POSCAR の Direct（分率座標）と Cartesian（直交座標、Å）を選択できる。VASP 計算では出力ファイルの元素順に POTCAR を用意する。元素名のない旧形式を読み込んだ場合は、POSCAR も元素名を省き、CIF の出力は行わない。

## 単斜晶・斜方晶と層状構造

[斜方晶 HfO₂](https://mdr.nims.go.jp/datasets/2a7adb0e-fbb2-4c58-9a88-1a1208d84044?locale=en) は極性相 Pca2₁（空間群 29）で、極性軸は c 軸である。Atsushi Togo の NIMS 公開データ（mp-685097、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）から独立な 3 位置を取り、対称操作で Hf 4 個と O 8 個を生成する。[単斜晶 ZrO₂（表 I）](https://doi.org/10.1103/PhysRevB.81.085119) は空間群 14 である。斜方晶の [SnSe](https://arxiv.org/pdf/1608.01883#page=4) と [LiFePO₄](https://doi.org/10.1103/PhysRevB.92.024404) はともに空間群 62 で、単位胞の原子数はそれぞれ 8、28 である。[2H 型 MoS₂](https://github.com/OpenChemistry/crystals/blob/master/sulfides/2H-MoS2.cif) では層の重なりを [100] 方向から観察できる。

## 三元系の構造例と出典

Fe₃GeTe₂ は [Fe 欠損試料の構造精密化（表 2）](https://doi.org/10.1021/acs.cgd.1c00684) の格子定数と原子位置を使い、Fe1（4e）と Fe2（2c）を全占有にした理想組成である。単位胞には Fe1 が 4 個、Fe2 が 2 個ある。例えば Fe2 だけを 20 % 欠損させると、十分な反復数で組成は Fe₂.₈GeTe₂ となる。

[層状 LiCoO₂](https://doi.org/10.1103/PhysRevB.77.075119) と [LiNbO₃](https://pmc.ncbi.nlm.nih.gov/articles/PMC6458495/) は六方軸で表した。[黄銅鉱型 CuFeS₂](https://som.web.cmu.edu/StructuresAppendix.pdf#page=16) は硫黄の位置を理想化している。

[正方晶 BaTiO₃ の格子定数と分率座標（COD 1513252）](https://cmdworkshop.sakura.ne.jp/CMD37/texts_a/Polarization_Calculation.pdf#page=4) を使うと、酸素の独立位置を区別できる。例えば $5\times5\times1$ のセルで O2 の欠損率を 16 % にすると、50 個中 8 個が空孔となる。[立方晶 KTaO₃](https://www.sciencedirect.com/science/article/pii/S0921452607000804) では、面心にある三つの酸素は対称操作で互いに移り合う。

立方晶の [Co₂MnSi](https://arxiv.org/pdf/1808.05743#page=5) はフルホイスラー型、[NiMnSb](https://doi.org/10.1002/pssb.202100174) はハーフホイスラー型、[Mn₃GaN](https://pmc.ncbi.nlm.nih.gov/articles/PMC7439405/) は逆ペロブスカイト型の理想配置である。[NiMnSb の格子定数（表1）](https://doiserbia.nb.rs/ft.aspx?id=1450-53391900019A#page=3) は 5.913 Å とした。

[空間群と対称操作（spglib）](https://spglib.readthedocs.io/en/stable/) ・ [対称操作データとライセンス](/tools/crystal/groups.mjs) ・ [POSCAR 形式（VASP）](https://vasp.at/wiki/POSCAR)

## JARVIS の結晶構造を使う

「構造例」で化学式や JARVIS ID（例 JVASP-54）を検索できます。[Bussei Data & AI の層状物質](https://ai.bussei.jp/#layered-materials) と同じデラフォサイト型104件、MAX相126件、遷移金属ダイカルコゲナイドのバルク118件、Ruddlesden–Popper相75件を収録しました。「JARVIS 全件」または各材料群で絞り込めます。

K. Choudhary, [JARVIS-DFT 3D v11](https://doi.org/10.6084/m9.figshare.6815699.v11)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）の第一原理計算から格子と原子座標を抽出しました。対称操作による重複を避けるため、計算セルの全原子を分率座標で P1 として読み込みます。原資料の空間群番号を併記します。面指数は表示セル基準です。菱面体や体心格子の原始胞では慣用セルの指数と異なる場合があります。

</StructurePanel>
