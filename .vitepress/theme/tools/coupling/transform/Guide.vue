<template>
<section>
 <details>
  <summary>変態組織と応力再分配の読み方</summary>
  <p>Fe–C の保存例で初期から再生し、橙の A と青の B の面積、平均応力、最大応力点を追います。A の伸長軸は初期設定で X、B は Y です。結晶方位は画像上で X から Y に向けて測ります。</p>
  <p>選択の偏り σ : (ε*A − ε*B) が正なら、その応力状態では A の変態仕事が大きくなります。局所成長には化学項、界面、剛性差も寄与します。全駆動力は制約を課す前の値です。</p>
  <p>相分率は補間関数の面積平均です。各相の平均応力には同じ重みを使います。正負反転では指定ひずみを最大負荷時点で与え、終了時に符号を反転します。</p>
 </details>
 <details>
  <summary>二つのバリアントと自由エネルギー</summary>
  <p>h(η) = η²(3 − 2η) · 0 ≤ ηA, ηB · ηA + ηB ≤ 1<br>
   f = Σᵢ [Wηᵢ²(1 − ηᵢ)² + Δs(T − T₀)hᵢ + κ|∇ηᵢ|²/2] + PηA²ηB² + e : C : e / 2<br>
   e = ε − hA ε*A − hB ε*B · E = E₀ + (E₁ − E₀)(hA + hB)</p>
  <p>変態ひずみの二つの主値を交換し、同じ角度だけ回転したものを A と B に使います。共通のポアソン比の下でヤング率を補間します。昇温・冷却は一様で時間に対し線形です。</p>
  <p>∂ηᵢ/∂t = −M δF/δηᵢ<br>−∂fₑₗ/∂ηᵢ = h′ᵢ [σ : ε*ᵢ − fₑₗ(E₁ − E₀)/E]</p>
  <p>Allen–Cahn 式を陽的に進め、許容領域へ射影します。各試行で変位を再平衡化し、平均ひずみと温度を固定した緩和区間での自由エネルギー低下と更新幅を確認して時間刻みを調整します。</p>
 </details>
 <details>
  <summary>周期有限要素法と検証指標</summary>
  <p>相場の各格子に平面応力の双一次四角形要素を対応させ、平均ひずみに周期変位を重ねます。軸負荷では他の平均応力をゼロとし、横拘束では横・せん断ひずみをゼロとします。要素の応力表示は中央の値、弾性エネルギーは要素積分値の体積平均です。</p>
  <p>均質な参照剛性の逆作用を FFT で求め、共役勾配法の前処理に使います。残差は節点不釣合い力を要素辺長と厚さで割った値と自由方向の平均応力の最大絶対値です。</p>
  <p>各増分で組織を固定して変位と温度を更新します。W は弾性エネルギー変化、Q は温度による自由エネルギー変化、D はその後の相場緩和による低下の累積です。収支は集計の整合性を示し、時間刻み・格子の収束は別途確認が必要です。</p>
 </details>
 <details>
  <summary>適用範囲と先行研究</summary>
  <p>先行研究のバリアント競合と応力誘起変態を参考にした二次元の微小ひずみモデルです。実合金の結晶学、塑性、潜熱、転位、三次元拘束、大変形は含みません。核は初期配置として与えます。</p>
  <p><a href="https://www.sciencedirect.com/science/article/abs/pii/S0749641909000989">Interface propagation and microstructure evolution in phase field models of stress-induced martensitic phase transformations</a></p>
  <p><a href="https://www.sciencedirect.com/science/article/abs/pii/S004578251830392X">Finite element procedure and simulations for a multiphase phase field approach to martensitic phase transformations at large strains and with interfacial stresses</a></p>
  <p><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7796425/">Phase Field Study of the Microstructural Dynamic Evolution and Mechanical Response of NiTi Shape Memory Alloy under Mechanical Loading</a></p>
 </details>
</section>
</template>
<style scoped>
section{margin:26px 0}details{border-top:1px solid var(--line);padding:15px 0}
summary{cursor:pointer;font-weight:650}p{font-size:15px;line-height:1.9;margin-top:12px;overflow-wrap:anywhere}
a{color:var(--accent);text-decoration:underline}
</style>
