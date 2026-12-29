---
layout: page
sidebar: false
aside: false
title: XAFSシミュレーション（FEFF10）
description: 吸収原子の周囲を立体表示し、XANES・EXAFS・フーリエ変換と散乱経路の関係を調べます。構造例はその場で解析でき、新しい構造の計算には手元の FEFF10 を使います。
toolPath: /tools/feff
---

<script setup>
import Feff from '../.vitepress/theme/tools/feff/Feff.vue'
</script>

<Feff>

## まず bcc Fe の最近接殻を調べる

Fe K 端の計算で「単一散乱」を選び、経路 0001 を押して「選択した1本」にします。格子定数は 2.863036 Å です。最近接距離 $\sqrt{3}a/2$ と経路の半長（約 2.4795 Å）、縮重度（8）を確認してください。FT の最大値を示す位置は位相シフトの影響を受けます。「比較用に保持」を押してから全経路に戻し、$R=3$ ～ $6$ Å の変化を調べてください。

## 収録した構造とサイトの平均

- **bcc Fe** は理想格子の Fe K 端です。熱振動による減衰を加える前の値を収録しています。
- **Fe₃GaTe₂** は [Chang らの表1](https://doi.org/10.1107/S160057672600230X) をもとに Fe を全占有とした理想構造（P6₃/mmc、No. 194）です。$a=4.0794$ Å、$c=16.0904$ Å、Fe1 と Fe2 の多重度は 4 と 2 です。Fe K 端で各サイトを選び、平均と比較してください。
- **fcc GST225** は [立方晶 Ge₂Sb₂Te₅ の岩塩型モデル](https://www.sciencedirect.com/science/article/abs/pii/S0304399108001757) です。$a=6.02$ Å の慣用セルを 3 × 3 × 5 に拡張し、Te の副格子を固定しました。もう一方の副格子には Ge 72、Sb 72、空孔 36 を乱数シード 225 で配置しました。局所緩和は行っていません。収録した Ge K 端はこの配置の Ge 3点の標本平均です。配置や標本数を変えた収束確認が必要です。

複数サイトでは $\mu(E)$ は共通の絶対エネルギー範囲で線形補間し、$\chi(k)$ は共通の波数上で重み付き平均してから FT を取ります。相対軸の原点はサイトのフェルミ準位の加重平均です。軸シフトを加えても各サイト間の相対差は保持されます。

## 新しい構造で FEFF10 を実行する

1. [結晶構造Viewer](/tools/crystal)、[粉末XRD](/tools/xrd)、[MD](/tools/md)、[DFT](/tools/dft) などで構造を選び、XAFS に渡します。CIF・元素名付き POSCAR・1フレームの XYZ も開けます。格子を持たない XYZ は有限系です。部分占有は具体的な元素と空孔の配置に展開してください。
2. 吸収サイトと吸収端を選びます。複数点を計算するときは同じ元素のサイト欄に表示される通し番号を指定します。偏光は構造データの直交座標で指定します。SCF・FMS・経路探索の半径とクラスター半径を増やし、結果が変わらなくなることを確認してください。ポテンシャルは吸収原子を区別し、周囲は元素ごとにまとめます。
3. 新規計算には [FEFF10](https://times-software.github.io/feff10/) の逐次実行モジュールと Python 3.9 以降を用意します。「この PC の FEFF10 で新規計算」から起動ファイルを保存します。Windows の標準の参照先は `C:\Program Files (x86)\JFEFF_FEFF10\feff10\bin` です。別の配置では `python feff-local.py --bin "FEFF10のbinフォルダー"` として起動してください。
4. Local key を入力して計算を開始します。接続先は自分の PC の 127.0.0.1、ポート 18745 です。キーはページを閉じると消えます。終了後は結果 ZIP を保存してください。計算中はタブと Python を開いたままにします。
5. 接続しない場合は「入力 ZIP」を同じフォルダーに保存し、`python feff-local.py feff-input.zip` を実行します。生成した `feff-input.result.zip` をこの画面で開きます。ZIP には入力条件、構造、FEFF のログ、サイト別のスペクトルと経路ファイルが含まれます。

## XANES と EXAFS

[FEFF10 マニュアル](https://times-software.github.io/feff10/assets/doc/feff10_users_guide.pdf) に従い、吸収端近傍は全多重散乱（FMS）、高エネルギー側は散乱経路展開で別々に計算します。全域図には各計算の吸収スペクトルを重ねます。吸収端直上では経路展開が収束しにくいため、後者は $k\geq3$ Å⁻¹ から描画します。重複域の差は両計算の適用範囲を検討する目安です。$\mu$ は FEFF の規格化出力で、試料厚さの計算に使う線減弱係数とは異なります。

## 経路の再合成

各経路の半長を $R$、縮重度を $N$、補正後の波数を $q$、複素波数を $p$ とします。FEFF の経路出力から振幅 $A$（減衰因子を含む）、位相 $\phi$、平均自由行程 $\lambda$、実波数を線形補間し、[Larch の経路計算](https://xraypy.github.io/xraylarch/xafs/feffpaths.html) に合わせて次式で合算します。

$$
q=\sqrt{k^2-\Delta E_0/3.809982116},\quad
p=\mathrm{Re}(p)+i/\lambda,\quad d=\Delta R-2\sigma^2/R
$$

$$
\chi(k)=\sum_j \mathrm{Im}\left[
\frac{N_j S_0^2 A_j}{q(R_j+\Delta R)^2}
\exp\left\{-2R_j/\lambda_j-2p_j^2\sigma^2+
 i(2qR_j+\phi_j+2p_j d_j)\right\}
\right].
$$

経路補正は全経路に共通です。波数の外挿はしません。上段の吸収スペクトルは FEFF10 で計算した時点の値です。下段の再合成値は出力桁数・補間方法により FEFF 本体の値とわずかに異なります。大きな構造変化は新しい座標で再計算してください。

$$
\tilde\chi(R)=\frac{\Delta k}{\sqrt{\pi}}\sum_i w_i k_i^n\chi(k_i)\exp(-2ik_i R)
$$

窓は指定区間全体の Hann 窓または矩形窓です。実験との比較では、基準試料によるエネルギー校正、規格化、波数範囲、重み、窓をそろえてください。MD の瞬間構造を多数平均する場合には熱変位と追加の $\sigma^2$ の二重計上に注意してください。

[FEFF10 の原著論文](https://arxiv.org/abs/2106.13334) ・ [XAFS の原理](https://notes.bussei.jp/exp/sr-xafs) ・ [試料厚さの計算](/tools/xafs)

</Feff>
