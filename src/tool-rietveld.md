---
layout: page
sidebar: false
aside: false
title: 相同定・リートベルト解析
description: LaB₆、Y₂O₃、マンガン酸化物、α-Fe、γ′-Fe₄N の実測XRDで格子定数やピーク形状を精密化します。
toolPath: /tools/rietveld
---

<script setup>
import Rietveld from '../.vitepress/theme/tools/Rietveld.vue'
</script>

<Rietveld>

## 相同定と精密化の使い分け

構成元素で候補を絞り、最強線以外の反射も照合します。検索は単相を仮定するため、順位だけでは混相や未知相を決められません。[Notes｜相同定の条件と候補の比較](https://notes.bussei.jp/exp/xrd-rietveld#identify)

### 手元の構造を使うとき

[結晶構造Viewer](/tools/crystal)・[粉末XRD](/tools/xrd) から構造を渡すか、CIF・POSCAR を開きます。実測図を読み込み、波長と角度範囲を確認して「精密化を実行」を押します。

粉末XRD からは単色波長、角度範囲、半値全幅を引き継ぎます。ほかの構造の初期波長は Cu Kα₁（1.54056 Å）です。別の線源は粉末XRD で設定してから渡してください。

読み込んだ構造は全サイトを展開した P1 とし、軸比、角度、分率座標、占有率を固定して格子を一様に伸縮します。結果は CIF で保存するか、ビューアで確認できます。

## 実測図から何を読み取るか

公開実測例を選ぶと計算が始まります。差曲線は実測値から計算値を引いた値です。拡大は表示だけを変えます。解析区間を変更するには開始・終了角を指定して再計算します。

まず LaB₆ の 30.4° と 67.6° 付近を比べ、次に Y₂O₃ で Kα₂ の有無を切り替えます。[Notes｜実測5例の条件と精密化結果](https://notes.bussei.jp/exp/xrd-rietveld)

## α-Fe と γ′-Fe₄N の放射光測定

紫の目盛は試料、金色の目盛と破線は圧力標準の Au です。CSV では両相の強度を別々に確認できます。手元の測定ファイルに収録モデルを使う場合は Au を含まない単相計算になります。[Notes｜Au と試料の反射を分ける](https://notes.bussei.jp/exp/xrd-rietveld#iron)

## 計算する量

「背景・スケールのみ」で初期残差を確認し、格子定数、ゼロ点、幅の順に変数を追加します。「自動精密化」は初期値も探索します。[構造因子とピーク形状](https://notes.bussei.jp/exp/xrd-rietveld#structure) ・ [初期値の探索と標準誤差](https://notes.bussei.jp/exp/xrd-rietveld#fit)

## 解析結果を使う前に

チェックを外した量は固定されます。格子定数が初期値の ±2%、ゼロ点が ±0.6°、独立な分率座標が初期値の ±0.03 に達したら、解析範囲と差曲線を見直してください。スケール因子は相分率を示しません。

公開実測例は [GSAS-II](https://advancedphotonsource.github.io/GSAS-II-tutorials/CWInstDemo/FindProfParamCW.html)、[AutoFP](https://github.com/xpclove/autofp/tree/a81888f834ca62f1c71cb5763b7542864da8877d/example)、[Zenodo](https://doi.org/10.5281/zenodo.3959348) の原本と照合します。手元の測定ファイルは外部に送信しません。

HfO₂ の参照構造には、立方晶と正方晶は [Musfeldt らの補足資料](https://www.physics.rutgers.edu/~dhv/pubs/supp/ss_hfop/supp.pdf#page=5)、単斜晶は [Zhao・Vanderbilt の表 I](https://doi.org/10.1103/PhysRevB.65.233106)、斜方晶は [NIMS の mp-685097](https://mdr.nims.go.jp/datasets/2a7adb0e-fbb2-4c58-9a88-1a1208d84044?locale=en) を使います。

</Rietveld>
