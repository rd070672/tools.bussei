// Direction convention: the first solver sends outgoing, the second returns incoming.
export const methods = {
  md: { code: 'MD', name: '分子動力学' },
  pf: { code: 'PF', name: 'フェーズフィールド' },
  dft: { code: 'DFT', name: '第一原理計算' },
  fem: { code: 'FEM', name: '有限要素法' },
  llg: { code: 'LLG', name: 'マイクロ磁気' }
}

export const models = [
  {
    id: 'md-pf',
    topic: '凝固・結晶成長',
    title: '固液界面の異方性と樹枝状成長',
    example: 'Ni・Cu・Al ／ 単一核・多核・平坦界面',
    outgoing: '界面速度係数',
    incoming: '局所温度・界面方位',
    sample: 'PF で固液界面を追跡し、先端と側面の温度・方位を抽出。対応する固液共存セルを MD で計算し、界面位置の時間変化から成長速度を求めます。',
    update: '平坦界面で校正した速度係数を PF に戻し、潜熱による温度変化を再計算。温度と界面速度の変化が許容範囲に入るまで同じ時間区間を解き直します。',
    check: '校正に使わない過冷度で MD と PF の平坦界面速度を照合し、異方性の有無による枝先の速度差を測ります。'
  },
  {
    id: 'dft-pf',
    topic: '析出・相分離',
    title: '整合ひずみと析出物の形態',
    example: 'Al–Cu ／ 単一析出物・複数の方位バリアント',
    outgoing: '化学エネルギー・格子定数',
    incoming: '組成・局所ひずみ',
    sample: 'PF で析出物の周囲から組成とひずみを抽出。代表的な原子配置ごとに DFT で母相と析出相のエネルギー差を求めます。',
    update: '有限温度のエントロピー項を別に与え、化学自由エネルギーと格子ミスフィットを更新。化学ポテンシャルと相分率の変化で収束を判定します。',
    check: '溶質の総量を確認し、整合ひずみを含めた場合と除いた場合で析出物の長短軸比を比較します。'
  },
  {
    id: 'dft-md',
    topic: '結合・原子拡散',
    title: '局所電子状態と原子の移動経路',
    example: 'Al・Si ／ 単空孔・粒界近傍',
    outgoing: 'エネルギー・原子間力',
    incoming: '局所原子配置',
    sample: 'MD で空孔の近傍を追跡し、原子間力の予測に不確かさが大きい配置を検出。境界条件をそろえた小規模な周期セルで DFT の力を求めます。',
    update: '新しい力とエネルギーで原子間ポテンシャルを再学習。更新前の状態から短い区間を再計算し、力の誤差が許容値を超えれば再度 DFT を呼びます。',
    check: '学習から外した配置で力の誤差を測り、空孔移動のエネルギー障壁とエネルギー保存性を確認します。'
  },
  {
    id: 'dft-fem',
    topic: '異方性弾性',
    title: '結晶方位と円孔周辺の応力集中',
    example: 'Si・Al・ダイヤモンド ／ 円孔付き平板・ダンベル試験片',
    outgoing: '応力・接線剛性',
    incoming: '変形勾配・結晶方位',
    sample: 'FEM で円孔周辺の変形を求め、代表点の変形勾配で結晶格子を変形。DFT で内部座標を緩和し、ひずみと全エネルギーの関係を評価します。',
    update: '応力と接線剛性を試験片の座標系へ変換し、平面応力条件を満たすよう更新。外力と内力の残差が十分に小さくなるまで反復します。',
    check: '一様引張で DFT のエネルギー曲線を再現した後、結晶方位を変えて孔縁応力と荷重–変位曲線を比較します。'
  },
  {
    id: 'md-fem',
    topic: 'き裂・粒界破壊',
    title: 'き裂先端の原子配列と界面剥離',
    example: 'Cu・Ni ／ 双結晶・片側切欠き試験片',
    outgoing: '界面反力・損傷履歴',
    incoming: '開口変位・温度',
    sample: 'FEM でき裂先端の開口変位と温度を抽出。履歴を保持した局所 MD セルに同じ変位増分を与え、粒界の反力を時間平均します。',
    update: '反力を界面要素に戻し、変位と力のつり合いを再評価。反復中は増分開始時の原子配置を復元し、収束後にだけ損傷を確定します。',
    check: '界面応力を開口変位で積分した分離仕事を照合し、試験片の荷重低下とき裂長さを追跡します。'
  },
  {
    id: 'pf-fem',
    topic: '組織・変形',
    title: '相変態と変形の局在化',
    example: '二相鋼・Ni 基合金 ／ 二相組織・析出物分散系',
    outgoing: '相分布・固有ひずみ',
    incoming: '応力・弾性エネルギー',
    sample: 'PF の相分率と変態ひずみを有限要素に投影し、相ごとの弾性定数を与えます。FEM で荷重下の応力とひずみを求めます。',
    update: 'FEM の弾性エネルギーを相場で微分し、変態の駆動力に反映。力のつり合いと相分率がともに収束するまで反復します。',
    check: '無荷重と一軸引張で相の成長方向を比較し、格子とメッシュの間で相の体積が保存されるか確認します。'
  },
  {
    id: 'pf-llg',
    topic: '組織・磁区',
    title: '磁場中の相分離と磁区形成',
    example: 'Fe–Cr–Co ／ 二相組織・組成ゆらぎ',
    outgoing: '組成・局所磁気定数',
    incoming: '磁気的な駆動力',
    sample: 'PF の組成分布から飽和磁化、交換スティフネス、異方性を空間的に割り当て、外部磁場下の磁化を LLG 方程式で緩和します。',
    update: '磁気自由エネルギーの組成微分を PF の化学ポテンシャルに加えます。磁気トルクと組成の反復差を確認してから次の熱処理時刻に進みます。',
    check: '無磁場と磁場中で組織の方向性を比較し、同じ磁場掃引条件で保磁力の変化を調べます。'
  },
  {
    id: 'dft-llg',
    topic: '磁気異方性',
    title: '界面の電子状態と磁化反転',
    example: 'Fe・Co ／ 単結晶薄膜・表面近傍',
    outgoing: '異方性・磁気トルク',
    incoming: '局所磁化方向',
    sample: 'LLG で磁化の回転が大きい領域を検出。代表方位に磁化を拘束したスピン軌道相互作用込みの DFT で、方位ごとのエネルギー差を求めます。',
    update: '方位依存エネルギーを補間し、異方性磁場を再評価。補間誤差の大きい方位で DFT を追加し、各磁場でトルクが収束するまで緩和します。',
    check: '未使用の磁化方向でエネルギー差を照合し、容易軸・困難軸に沿う磁化曲線を比較します。'
  },
  {
    id: 'llg-fem',
    topic: '磁歪・逆磁歪',
    title: '拘束応力と磁化回転',
    example: 'Ni・Fe–Ga ／ 片持ち梁・円孔付き薄膜',
    outgoing: '磁歪による固有ひずみ',
    incoming: '応力テンソル',
    sample: '磁場を一段階変え、LLG の磁化分布から磁歪ひずみを計算。FEM で固定端付近の応力集中と試料の変形を求めます。',
    update: '応力から磁気弾性有効磁場を計算して LLG に戻します。磁化と変位の変化がともに許容範囲に入るまで同じ磁場で反復します。',
    check: '自由端と拘束端の条件を変え、磁場に対する変位と応力に対する磁化の変化を照合します。'
  }
].map(model => {
  const [left, right] = model.id.split('-').map(key => methods[key])
  return { ...model, left, right, pair: left.code + '–' + right.code }
})

// Keep bookmarks valid when a proposal acquires its own simulator.
// Only catalogued coupled tools have a launch link.
export function modelForHash(hash) {
  return models.find(model => '#' + model.id === hash) ?? models[0]
}

export function simulatorFor(model, catalog) {
  return catalog.find(tool => tool.link === '/tools/' + model.id)?.link
}
