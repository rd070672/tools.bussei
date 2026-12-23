---
layout: page
sidebar: false
aside: false
title: 反応経路とエネルギー障壁
description: NEB・CI-NEB・ストリング法で反応経路を比較し、障壁から遷移速度を求めます。
toolPath: /tools/neb
---
<script setup>
import Neb from '../.vitepress/theme/tools/neb/Neb.vue'
</script>

<Neb>

## 経路をどう比較するか

初期条件で点数を8から9に変え、最高点と解析解の差を比べます。両端は固定し、NEB は垂直方向の実力と接線方向のばね力を使います。CI-NEB は予備緩和後、最高点のばね力を外し実力の接線成分を反転します。ストリング法では垂直方向に緩和し、弧長に沿って点を再配置します。

U = H(1 − x²)² + Δ(1/2 + 3x/4 − x³/4) + 1.5[y − b(1 − x²)]²

x と y は Å 単位の数値、U は eV です。端点は (−1, 0) と (1, 0)、鞍点は x = 3Δ/(16H)、y = b(1 − x²) です。F は内部点での更新力の最大ノルムです。収束しても通常の NEB は鞍点をまたぐ場合があります。

## 障壁から時間へ

一次元鎖ではサイトエネルギーを 0 と Δ で交互に置き、区間 i の H を H × (0.90 + 0.10 cos(1.62 i)) にします。各方向の速度は ν exp(−Eₐ/kᵦT)、ν = 10¹³ s⁻¹ です。速度に比例して事象を選び、総速度を R、一様乱数を u として −ln(u)/R だけ時刻を進めます。

Off-lattice KMC では U = 0.42(1 − x²)² + 0.32(1 − y²)² + 0.12xy を使います。乱数で初期位置を選び、ニュートン法で勾配ゼロ、ヘッセ行列の負固有値が一つの点を抽出します。初訪問時の探索結果を再利用するため、乱数シードと探索数を変えて見落としを調べてください。

## 実構造での計算手順

ASE 3.29 と Quantum ESPRESSO を用意します。初期・最終の拡張 XYZ には、同じ周期セル、同じ元素順、整数の id 列を含めます。局所変化の前後を選び、周期像と ID の対応を目視で確認します。熱揺らぎを除くと両端が同じ構造に緩和する場合があります。

```sh
python neb-ase.py initial.extxyz final.extxyz --config qe.json --out run1
```

qe.json の例です。実行ファイルと擬ポテンシャルを指定し、交換相関汎関数、相対論効果、カットオフ、k 点、占有数と力の収束条件を対象系ごとに検証してください。下の数値は入力例です。

```json
{
  "command": "pw.x",
  "pseudo_dir": "/path/to/pseudo",
  "pseudopotentials": {"Ge":"Ge.UPF","Sb":"Sb.UPF","Te":"Te.UPF"},
  "kpts": [1, 1, 1],
  "input_data": {
    "system": {"ecutwfc": 60, "ecutrho": 480, "occupations": "smearing", "smearing": "mv", "degauss": 0.01},
    "electrons": {"conv_thr": 1e-9}
  }
}
```

固定セルで端点緩和、IDPP 補間、NEB、CI-NEB の順で実行し、profile.csv を出力します。各像を確認し、鞍点の虚振動が一つで両方向が目的の極小につながるか検証します。核生成の自由エネルギーには温度、核サイズ、界面を含む別のサンプリングが必要です。

[CI-NEB](https://doi.org/10.1063/1.1329672) · [Improved tangent](https://doi.org/10.1063/1.1323224) · [String method](https://doi.org/10.1063/1.2720838) · [Off-lattice KMC](https://doi.org/10.1063/1.1415500) · [ASE NEB](https://docs.ase-lib.org/ase/neb.html)

</Neb>
