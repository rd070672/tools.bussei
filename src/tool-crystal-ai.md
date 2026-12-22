---
layout: page
sidebar: false
aside: false
title: 生成AIによる結晶構造探索
description: 生成AIで結晶構造の候補を作り、原子配列や粉末X線回折パターンを比較します。選んだ構造をそのまま他の計算に使えます。
toolPath: /tools/crystal-ai
---

<script setup>
import CrystalAI from '../.vitepress/theme/tools/crystal-ai/CrystalAI.vue'
</script>

<CrystalAI>

## AI はどのように結晶を生成するか

「新規生成」では [Chemeleon2](https://github.com/hspark1212/chemeleon2) の MP-20 基本モデルを使います。原子数を固定し、潜在拡散モデル（LDM）で乱数から各原子の特徴を生成します。変分オートエンコーダ（VAE）のデコーダが、特徴を元素種、分率座標、格子定数に変換します。式はセル内の原子数で示します。

「再生」では DDIM の全 50 ステップから 11 段階を取り出して復元します。途中で元素が変わることがあります。この順序は結晶成長の時間を表しません。初期表示は生成済みの例です。新規生成では各候補のシードを 1 ずつ増やします。

「組成別の例」では [Chemeleon-DNG](https://github.com/hspark1212/chemeleon-dng) の Alex-MP-20 CSP モデルで、元素ごとの原子数を固定して生成した候補を比較します。ここでは追加の推論は行いません。

## 同じ組成なら回折図形も同じか

「組成別の例」で Fe₃GeTe₂ を選び、候補 1 と既知構造を比較してください。Cu Kα₁ 線で既知構造の 002 反射は 2θ ≈ 10.82° に現れます。候補 1、2 にもこの反射が現れるか、最強ピークはどこにあるかを調べてください。既知構造は[結晶構造ビューア](/tools/crystal/)と共通の全占有モデルです。

## 候補の評価と計算条件

- 密度はセル内の原子の質量の和をセル体積で割った値です。最短原子間距離には周期境界を越えた隣接原子も含めます。表示を 2 × 2 × 2 にしても、保存・転送には元のセルを使います。
- 生成結果は構造緩和前の仮説です。体積が原子当たり 1～250 Å³ の範囲外、格子が極端に歪んでいる、または原子位置が重複する候補は除きます。通過しても安定性、合成可能性、新規性は保証されません。
- 組成別の例での次元は原子のつながりの幾何学的な判定です。空間群は許容距離 0.1 Å で推定します。保存する CIF は原子位置を保持するため全サイトを P1 で記載します。エネルギー、局所磁気モーメント、力は [MatGL の CHGNet](https://huggingface.co/materialyze/CHGNet-PES-MatPES-PBE-1M-2026.9) の予測値です。エネルギーは形成エネルギーや凸包からの距離とは異なります。
- [学習済みモデル](https://huggingface.co/hspark1212/chemeleon2-checkpoints)の主要な重みを 8 bit に量子化しました。元の PyTorch 版とは乱数列と数値精度が異なります。[ライセンス](/chemeleon2/mp20-v1/LICENSE.txt)

</CrystalAI>
