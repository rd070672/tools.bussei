<template>
  <section class="guide">
    <details>
      <summary>観察手順と判定基準</summary>
      <ol>
        <li>原子配置を XZ 方向から観察し、中央の液体と両端の結晶を層平均の結晶秩序で確認します。全体が液化または結晶化した区間では二界面の速度推定は成立しません。</li>
        <li>動径分布は周期境界の全原子対を球殻体積と平均数密度で規格化しています。秩序の低い層で配位数と変位も確認してください。</li>
        <li>PF の固相率と温度を切り替え、白線付近の温度上昇と固相率の時間変化を比較します。原子セルは界面を代表する局所系です。二つの図の座標は直接対応しません。</li>
        <li>連成ステップを選ぶと両図・断面・数値が同時に変わります。分布の保存間隔を広げた場合も履歴 CSV は全ステップを収録します。</li>
      </ol>
    </details>
    <details>
      <summary>分子動力学・結晶秩序・界面速度</summary>
      <p>三次元の周期 FCC セルに EAM または NEP89 の原子間力を適用し、速度 Verlet 法で積分します。中央層の加熱中は外層を固定します。全体の調温後を時刻ゼロとし、変位は周期境界をまたいで追跡します。</p>
      <code>qᵢ = ⟨ Σₐ cos(4π Δrₐ / a) / 3 ⟩ⱼ　 Qᵢ = clip((qᵢ − qₗ)/(qₛ − qₗ), 0, 1)</code>
      <p>近接結合の X・Y・Z 成分を用いる FCC 方位依存の秩序指標です。液相・固相基準は操作的なしきい値です。全原子平均 Q を体積率の近似として使います。</p>
      <code>v = (Lz / 2) dQ/dt</code>
      <p>周期セル内の二つの平坦界面が同じ速さで動くと仮定し、Q の時系列を最小二乗直線で近似します。正値は凝固、負値は融解です。時刻ゼロの速度は未測定のためゼロで記録します。</p>
      <p>回帰の標準誤差は残差からの推定で、3点未満はゼロと記録します。熱揺らぎの時間相関を含む信頼区間ではありません。過冷度・セル厚・乱数を変えて再現性を確認してください。</p>
    </details>
    <details>
      <summary>組織発展・潜熱・双方向連成</summary>
      <code>∂φ/∂t = Dφ [∇²φ + 4φ(1−φ)(2φ−1)/W²] + v [1 + ε cos m(θ−θ₀)] |∇φ|</code>
      <code>∂T/∂t = Dₜ ∇²T + (L/Cₚ) ∂φ/∂t</code>
      <p>φ は固相で1、液相で0です。界面勾配には風上差分を使い、拡散と移流の安定条件に応じて PF 時間を細分化します。初期温度は領域中心で融点から過冷度を引いた値です。</p>
      <p>φ(1−φ) で重み付けした界面温度の区間両端の平均を MD に渡し、速度を PF に戻します。温度残差が許容差を超えた場合は区間開始時の原子配置・速度と場に戻って反復します。</p>
      <p>時間比1で両者の経過時間が一致します。1を超える設定では MD の推定速度を長い PF 区間にわたり保持する近似です。熱収支のずれは平均 T − (L/Cₚ)φ の初期値からの差から外周の正味受熱分を引いた量です。</p>
      <p>移動量の基準は調温直後です。MD は Lz ΔQ/2、PF は各区間の固相面積変化を区間両端の平均界面長で割った値の累積です。正は凝固、負は融解を表します。曲率と時間比の影響で両者は異なります。</p>
      <p>局所速度は単一セルで代表させ、方位依存性は入力した係数で与えます。界面長は勾配強度の面積積分です。複数核の面積等価半径は固相の総面積から算出します。</p>
    </details>
    <details>
      <summary>先行研究・係数・適用限界</summary>
      <p><a href="https://doi.org/10.1088/0965-0393/18/7/074002">Mendelev et al. (2010)</a> · <span>FCC 金属の固液界面移動と速度係数</span></p>
      <p><a href="https://arxiv.org/abs/cond-mat/0112163">Bragard et al. (2002)</a> · <span>界面異方性と樹枝状成長</span></p>
      <p><a href="https://doi.org/10.1103/PhysRevB.67.092101">E, Engquist &amp; Huang (2003)</a> · <span>局所計算によるマクロモデルの補完</span></p>
      <p><a href="https://doi.org/10.1038/s43588-026-01009-6">Liang et al. (2026) · NEP89</a> · <a href="/tools/nep89-NOTICE.txt">CC BY 4.0</a></p>
      <p>NEP89 は半径 6 Å の動径記述子と 5 Å の角度記述子から原子エネルギーを推定し、全エネルギーの負勾配で力を求めます。モデルを変更したら融点と過冷度を再評価してください。固液界面速度の精度は未校正です。</p>
      <p><a href="/tools/eam/README.txt">LAMMPS · CuNi.eam.alloy / Al_jnp.eam</a></p>
      <p>文献は原子計算と凝固組織の関係を参考にしています。係数・小規模セル・時間比は探索用の設定です。定量予測には各ポテンシャルの平衡融点、方位別速度、サイズ・格子幅・時間刻みの収束検証が必要です。</p>
    </details>
  </section>
</template>

<style scoped>
.guide{margin:28px 0}
details{padding:17px 0;border-top:1px solid var(--line)}
summary{cursor:pointer;font-weight:650}
p,li{font-size:15px;line-height:1.9;margin-top:12px}
ol{padding-left:23px;list-style:decimal}
a{color:var(--accent);text-decoration:underline}
code{display:block;padding:14px;margin-top:12px;background:var(--vp-c-bg-soft);white-space:normal;overflow-wrap:anywhere;border-radius:8px}
</style>
