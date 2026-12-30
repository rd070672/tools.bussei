<template>
<section class="guide">
 <details>
  <summary>電子占有と光学振動の読み方</summary>
  <p>Si 計算例の励起中心は 145 fs です。電子密度差の符号を結合中心と原子の近くで調べてください。第 5 バンド以上の占有数は、各変位の準位順に集計した値です。光生成キャリア数とは一致しません。</p>
  <p>グラフを選ぶと近い保存時刻に両図が移ります。Q と励起の力成分が同符号なら、その寄与は原点から離れる向きです。対距離のばらつきと集団振動のエネルギーから、局所振動が残る一方で集団運動が弱まる過程を追えます。</p>
  <p>周期列は Q が負から正へ移る時刻を線形補間したものです。スペクトルは全ステップで平均を除き、Hann 窓を掛けた片側振幅です。ピークの分解能は観測長に依存します。局所曲率が負のときは虚振動数の大きさを負号で表示します。</p>
 </details>
 <details>
  <summary>平面波 DFT と多原子 MD の力の結合</summary>
  <p>二つの副格子の平均変位差を [111] に射影して Q とします。MD から Q を受け取り、二原子基本胞で二つの電子温度の自己無撞着計算を行い、自由エネルギーと力を Hermite 補間します。電子密度と占有数は線形補間です。</p>
  <p>U = Uᴹᴰ(R) + N[(1−w)ΔF₀(Q) + wΔF₁(Q) − ΔUᴹᴰᵤₙᵢ(Q)]</p>
  <p>N は原子対数、Δ は Q = 0 からの差です。基礎ポテンシャルが含む一様変位の項を差し引き、補正力を両副格子に逆向きに加えます。予備調温後は速度 Verlet 法で積分し、重み w の変化による仕事を収支から差し引きます。</p>
  <p>パルスは幅内で sin² の形を取り、二重パルスでは w = w₁ + (1−w₁)w₂ とします。励起状態の混合は外部から指定する近似で、時間依存 DFT や電子・格子間散乱を解いていません。電子系の総吸収熱やフォノン寿命は求まりません。</p>
 </details>
 <details>
  <summary>計算精度と参考文献</summary>
  <p>標準条件は動作確認用です。k 点、カットオフ、追加バンド、変位間隔および時間刻みについて収束を確認してください。特に曲率は粗い標本や接続点に敏感です。NEP89 も Tersoff も励起電子の情報を持たず、系ごとの精度は未検証です。</p>
  <p><a href="https://doi.org/10.1103/PhysRevB.98.024304">Physical Review B 98, 024304 (2018)</a> · <a href="https://doi.org/10.1088/1361-6463/ae0b84">Electronic temperature dependence in Si and Cu</a></p>
  <p><a href="https://doi.org/10.1038/s43588-026-01009-6">Liang et al. (2026) · NEP89</a> · <a href="/tools/nep89-NOTICE.txt">CC BY 4.0</a></p>
 </details>
</section>
</template>
<style scoped>
section{margin:25px 0}details{padding:16px 0;border-top:1px solid var(--line)}
summary{font-weight:650;cursor:pointer}p{font-size:15px;line-height:1.9;margin-top:12px;overflow-wrap:anywhere}
a{color:var(--accent);text-decoration:underline}
</style>
