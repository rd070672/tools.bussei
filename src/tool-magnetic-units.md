---
layout: page
sidebar: false
aside: false
title: 磁化・磁場の単位換算
description: 磁化、磁場、磁束密度の値を SI 単位系と CGS 単位系の間で換算します。
tool: magnetic-units
---

<script setup>
import ToolPanel from '../.vitepress/theme/tools/ToolPanel.vue'
</script>

<ToolPanel>

## 磁化・磁場の換算式と係数

入力値に換算係数を掛けて SI 単位に直し、出力単位の係数で割る。磁気モーメントの $1\,\mathrm{emu}$ は $10^{-3}\,\mathrm{A\,m^2}$、体積の $1\,\mathrm{cm^3}$ は $10^{-6}\,\mathrm{m^3}$ である。この比が体積磁化の換算係数 $10^3$ になる。

- **磁化 $M$**　体積当たりの磁気モーメントであり、$1\,\mathrm{emu/cm^3}=10^3\,\mathrm{A/m}$ である。質量磁化 $\sigma$ から換算する場合は、試料の密度 $\rho$ を用いて $M=\rho\sigma$ とする。$1\,\mathrm{emu/g}=1\,\mathrm{A\,m^2/kg}$ である。 例えば $\sigma=50\,\mathrm{emu/g}$、$\rho=8.0\,\mathrm{g/cm^3}$ なら、$M=400\,\mathrm{emu/cm^3}=4.0\times10^5\,\mathrm{A/m}$ となる。
- **磁場 $H$**　$1\,\mathrm{Oe}=10^3/(4\pi)\,\mathrm{A/m}$ として換算する。磁場軸にテスラが使われているときは、軸の表記が $\mu_0 H$ か $B$ かを確認する。
- **磁束密度 $B$**　$1\,\mathrm{G}=10^{-4}\,\mathrm{T}$ である。物質中では $\mathbf{B}=\mu_0(\mathbf{H}+\mathbf{M})$ が成り立つ。磁化が未知の試料内部の $B$ は、$H$ だけから決まらない。

真空の透磁率は $\mu_0\simeq4\pi\times10^{-7}\,\mathrm{H/m}$ とする。テスラ表示の $\mu_0 M$ と $\mu_0 H$ は、A/m で表した各量にこの値を掛ける。例えば $1\,\mathrm{kOe}$ なら $\mu_0 H\simeq0.1\,\mathrm{T}$ となる。

[磁気量の単位換算表（NIST）](https://www.nist.gov/system/files/documents/pml/electromagnetics/magnetics/magnetic_units.pdf) ・ [振動試料型磁力計による磁化測定](https://notes.bussei.jp/exp/vsm)

</ToolPanel>
