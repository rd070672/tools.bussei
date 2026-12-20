---
layout: page
sidebar: false
aside: false
title: エリンガム図
description: 酸化物・窒化物・炭化物・ホウ化物・硫化物の生成反応を重ねて描き、指定温度で標準生成ギブズエネルギーとその差を比較します。
toolPath: /tools/ellingham
---

<script setup>
import Ellingham from '../.vitepress/theme/tools/Ellingham.vue'
</script>

<Ellingham>

## 基準量と図の読み方

金属 M と軽元素 X から $\mathrm{M}_{x}\mathrm{X}_{y}$ を 1 mol 生成するときの標準生成ギブズエネルギーを $\Delta_{\mathrm{f}}G^\circ$ とする。初期表示では取り込まれる C、O、N、B、S の原子 1 mol 当たりにそろえる。ホウ化物の基準は β 菱面体晶のホウ素、炭素の標準状態は黒鉛、酸素と窒素はそれぞれ気体の O₂ と N₂ である。

$$
\Delta G^\circ_{\mathrm{per\ atom}}=\frac{\Delta_{\mathrm{f}}G^\circ}{y}
$$

例えば Fe₄N を 1 mol 作る反応は $4\mathrm{Fe}+\tfrac{1}{2}\mathrm{N}_{2}\rightarrow\mathrm{Fe}_{4}\mathrm{N}$ である。N₂ を 1 mol 消費する基準では反応式全体を 2 倍する。O₂ についても同じ換算を行い、炭化物・ホウ化物・硫化物では軽元素の原子 1 mol 基準を保つ。硫黄は各温度の [JANAF 基準相](https://janaf.nist.gov/tables/S-001.html) を用い、S₂ ガスを固定の基準としない。CO と CO₂ は気体の生成物として、消費した酸素量で換算する。

例えば 800 K で TiO₂ を基準にすると、ZrO₂ との差は O 原子 1 mol 当たり −73.39 kJ である。反応 TiO₂ + Zr → ZrO₂ + Ti は O を 2 mol 移すので、この差を 2 倍して −146.77 kJ を得る。反応式をそろえずに異なる軽元素の曲線を引き算しても、置換反応のエネルギーにはならない。

## 実際の雰囲気との関係

反応の進む向きは $\Delta G=\Delta G^\circ+RT\ln Q$ で決まる。$R$ は気体定数、$T$ は絶対温度、$Q$ は反応式の係数に従い活量から求める反応商である。純粋な凝縮相の活量を 1 とし、気体 X₂ を 1 mol 消費して固体のみを作る場合、理想気体近似では $Q=p^\circ/p_{\mathrm{X}_{2}}$ となる。

したがって C・O・N・B を含む系で生成物を予測するには、炭素やホウ素の活量、酸素・窒素分圧、合金中の金属の活量も必要になる。アンモニアによる窒化では NH₃ と H₂ の分圧が関わる。Fe₄N と Fe₂N は定比化合物として近似しており、組成幅や局所平衡、反応速度は扱わない。

## データと計算条件

- [NIST-JANAF 熱化学表](https://janaf.nist.gov/) の標準圧力は 0.1 MPa である。各物質の表で $\Delta_{\mathrm{f}}G^\circ$ のある温度点を直線で補間し、300～1200 K のうちデータのある範囲を表示する。固液両相をつないだ表では融解を含む。相転移付近の折れ曲がりは補間で丸まる。結晶相のみの表には準安定な領域も含む。SiC と Si₃N₄ は α 相を採用した。
- [ZrO₂ は JANAF](https://janaf.nist.gov/tables/O-052.html)、[HfO₂ は Pankratz（1982、p. 188）](https://pages.uoregon.edu/palandri/gastherm/%210_data/%21refs/%211990-pre/Pankratz%20and%20Mrazek%201982%20-%20Thermodynamic%20Properties%20of%20Elements%20and%20Oxides.pdf#page=196) の値を用いる。後者は kcal を 4.184 倍して kJ に換算し、酸素の標準圧力を 1 atm から 1 bar にそろえるため、HfO₂ 1 mol 当たり $+RT\ln(1.01325)$ を加えた。固体の圧力補正は無視した。[VO₂ の原表](https://janaf.nist.gov/tables/O-075.html) は V₂O₄ 基準なので半分にした。
- [Miettinen・Visuri（2024）の表50](https://oulurepo.oulu.fi/bitstream/handle/10024/53146/nbnfioulu-202412037033.pdf?sequence=1#page=132) から α-Mn と N₂ を基準とする窒化物の評価式を用いた。Mn₃N₂ は表の Mn₆N₄ の値を半分にし、MnN は窒素サイトが埋まった端成分とした。α-Mn の範囲内の 300～900 K に限って表示する。VN₀.₄₆₅ は JANAF の組成をそのまま用いた。
- [Miettinen ほか（2019）の表2](https://www.imim.pl/files/archiwum/Vol4_2019/06.pdf#page=3) に基づき、鉄・チタンのホウ化物はそれぞれ体心立方の Fe、六方最密の Ti を基準とする 300～1100 K に限った。例えば Fe₂B の化合物 1 mol 当たりの値は $-78.783+0.010398T$ kJ/mol である。
- [Duta ほかの表1](https://d-nb.info/1365041573/34#page=3) によると、300～900 K で化合物 1 mol 当たりの生成ギブズエネルギーは Fe₄N で $-17.25+0.0586T$、Fe₂N で $-6.23+0.0446T$ である。単位は kJ/mol、温度は K である。[Fe₄N と窒素分圧の関係](https://www.mdpi.com/2079-6412/13/2/257) も参照されたい。
- Fe₃C は [Hallstedt ほかの評価](https://doi.org/10.1016/j.calphad.2010.01.004) に基づき、セメンタイトのギブズエネルギーから α 鉄 3 mol と黒鉛 1 mol の値を引いた。[熱力学パラメーター](https://github.com/pycalphad/pycalphad/blob/develop/pycalphad/tests/databases/cfe_broshe.tdb) の常圧項と磁気寄与を用い、α 鉄を基準にできる 300～1100 K に表示を限定した。

FeO は定比組成の熱化学表に基づく。実際のウスタイトは鉄欠損を含み、常圧で約 570 °C より低い温度では平衡相ではない。曲線が描かれる範囲が、その相の安定領域を示すわけではない。[鉄の酸化スケールに関する解説](https://www.jstage.jst.go.jp/article/tetsutohagane/109/2/109_TETSU-2022-085/_html/-char/en)

</Ellingham>
