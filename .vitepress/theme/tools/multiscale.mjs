// Direction convention: the first solver sends outgoing, the second returns incoming.
export const methods = {
  mc: { code: 'MC', name: 'モンテカルロ法' },
  md: { code: 'MD', name: '分子動力学' },
  pf: { code: 'PF', name: 'フェーズフィールド' },
  dft: { code: 'DFT', name: '平面波密度汎関数法' },
  fem: { code: 'FEM', name: '有限要素法' },
  llg: { code: 'LLG', name: 'マイクロ磁気' }
}

export const models = [
  {
    id: 'dft-md', name: '第一原理MD',
    topic: '結合振動と空孔移動',
    title: '結合振動と空孔移動',
    example: 'Si・Ge・SiGe ／ 光学振動、FCC Al ／ 空孔移動',
    outgoing: '経路に沿う力の補正',
    incoming: '集団変位・原子変位',
    sample: '光学振動は二つの電子温度の二原子基本胞で計算します。空孔移動では空孔を一つ含む Al の周期セルで原子を隣接格子点まで動かします。',
    update: '基礎ポテンシャルの経路応答を差し引き、MD の変位に応じて補間した DFT の力を加えます。',
    check: '外部仕事を除いたエネルギー収支を確認し、光学振動では周期、空孔移動では両サイトの占有と固定経路の障壁を調べます。'
  },
  {
    id: 'dft-pf', name: '第一原理フェーズフィールド',
    topic: '組成・相分離',
    title: 'Si–Ge の組成と相分離',
    example: 'Si–Ge ／ 組成ゆらぎ・濃化領域',
    outgoing: '混合エネルギーの近似式',
    incoming: '代表組成の範囲',
    sample: '二原子基本胞の Si₂・SiGe・Ge₂ を組成に応じた格子定数で計算し、対の出現確率でエネルギーを平均します。',
    update: '混合エネルギーと理想混合エントロピーから組成を更新します。代表組成が新しい区間に入るとセル計算を追加し、同じ時間区間を解き直します。',
    check: '平均組成の保存、混合エネルギーの近似誤差、組成分布と構造因子を確認します。'
  },
  {
    id: 'dft-fem', name: '第一原理FEM',
    topic: '非線形弾性',
    title: '結晶異方性と応力集中',
    example: 'Si・Ge・Al ／ 円孔板・ダンベル形・任意形状',
    outgoing: '応力・接線剛性',
    incoming: '結晶軸ひずみ',
    sample: '等方伸縮・直交伸縮・せん断のエネルギーから単結晶の弾性応答を求めます。内部座標も格子に従って変形し、独立の緩和は行いません。',
    update: '各要素で面外応力をゼロにし、面内の力を釣り合わせます。標本範囲を超えた変形経路では計算点を追加し、同じ荷重を再評価します。',
    check: '孔縁の応力分布、結晶方位ごとの分解せん断応力、電子計算と要素分割の収束を確認します。'
  },
  {
    id: 'dft-llg', name: '第一原理LLG',
    topic: '交換相互作用と磁気異方性',
    title: '交換相互作用と磁区形成',
    example: 'BCC Fe・FCC Co・FCC Ni ／ 単結晶薄膜',
    outgoing: '交換剛性・飽和磁化・異方性磁場',
    incoming: '局所磁化方向',
    sample: '横スピン応答から原子間の交換結合を推定し、長波長近似で交換スティフネスに換算します。',
    update: '局所トルクが最大の方位で SOC を再計算し、許容差を超えた場合に異方性を再適合して LLG 区間を再積分します。',
    check: '近接殻ごとの累積交換剛性と未使用方位のエネルギー誤差を確認します。'
  },
  {
    id: 'md-pf', name: 'MD×フェーズフィールド',
    topic: '凝固・結晶成長',
    title: '固液界面の移動と凝固',
    example: 'Ni・Cu・Al ／ 単一核・多核・平坦界面・波状界面',
    outgoing: '界面速度の推定値',
    incoming: '界面平均温度',
    sample: '周期 MD セルの結晶秩序の時間変化から、二つの固液界面を仮定して平均速度を推定します。',
    update: '速度を界面移流に使い、潜熱と熱拡散を計算します。区間中点の界面平均温度が MD 設定温度に合うまで反復します。異方性は入力値です。',
    check: '層ごとの結晶秩序から固液共存を確認し、回帰区間に対する速度の感度と熱収支を調べます。'
  },
  {
    id: 'md-fem', name: 'MD×FEM',
    topic: '界面剥離',
    title: '原子間結合と界面剥離',
    example: 'Cu・Ni・Al ／ 二重片持ち梁・界面空洞・スリット',
    outgoing: '開口と結合力の関係',
    incoming: '必要な開口範囲',
    sample: 'FCC 原子層を段階的に開き、保持中の平均反力から初期応力を差し引きます。各界面節点が同じ開口曲線を参照します。',
    update: '梁の開口が標本範囲を超えると MD 曲線を延長します。除荷には各節点の最大開口履歴を使い、力の平衡後に損傷を確定します。',
    check: '結合力の積分と界面散逸、端部反力と界面合力、原子層の接続とき裂進展を確認します。'
  },
  {
    id: 'pf-fem', name: 'フェーズフィールドFEM',
    topic: '組織・変形',
    title: '変態ひずみと組織発展',
    example: 'Fe–C・NiTi・NiAl のモデル ／ 二つの変態バリアント',
    outgoing: '固有ひずみ・弾性定数',
    incoming: '弾性駆動力',
    sample: '二つの秩序変数から変態ひずみと弾性率を求め、周期境界の平面応力要素で力のつり合いを解きます。',
    update: '応力と剛性差を変態の駆動力に反映し、組織を更新するたびに変位を再平衡化します。',
    check: '平均ひずみと温度を固定した区間での自由エネルギーの低下と、負荷方向によるバリアント選択を確認します。'
  },
  {
    id: 'pf-llg', name: 'フェーズフィールドLLG',
    topic: '組織・磁区',
    title: '組成変調と磁区形成',
    example: 'Fe–Cr–Co・Fe–Ni・Co–Cu ／ 有効二元系薄膜',
    outgoing: '組成依存の磁気定数',
    incoming: '磁気化学ポテンシャル',
    sample: '磁化を固定し、磁気自由エネルギーの組成微分を含む化学ポテンシャルで組成を更新します。',
    update: '新しい組成で磁気定数を更新し、磁化を有限時間緩和します。拡散と磁化には独立の時間刻みを用います。',
    check: '平均組成と磁化長の保存、自由エネルギーの低下、磁場掃引時の残留トルクを確認します。'
  },
  {
    id: 'md-mc', name: 'MD×MC',
    topic: '表面偏析',
    title: 'Cu–Niナノ粒子の表面偏析',
    example: 'Cu–Ni ／ 立方八面体・正八面体・球状粒子',
    outgoing: '緩和後の原子座標',
    incoming: '交換後の元素配置',
    sample: '自由表面を持つ FCC 粒子を作り、熱浴に接続して原子座標を緩和します。',
    update: '異種原子対の交換を多体エネルギー差で判定し、新しい元素配置で力を再計算します。',
    check: '元素数の保存と交換エネルギーの収支を確認し、表面組成の初期配置依存性を調べます。'
  },
  {
    id: 'mc-pf',
    name: 'MC×PF',
    topic: '磁気秩序と相分離',
    title: '磁気自由エネルギーと相分離',
    example: '二元合金モデル ／ 組成ゆらぎ・濃度波',
    outgoing: '磁気化学ポテンシャルの標本',
    incoming: '局所組成の範囲',
    sample: '組成ごとに正方格子のスピン相関を測り、磁気自由エネルギーの組成微分を推定します。',
    update: '標本を積分して自由エネルギーを求め、組成域が広がると標本を追加して同じ時間区間を再計算します。',
    check: '平均組成の保存と自由エネルギーの低下、標本間隔による結果の変化を確認します。'
  },
  {
    id: 'mc-fem',
    name: 'MC×FEM',
    topic: '弾性応答と変態',
    title: '変態バリアントと応力分布',
    example: '周期セル ／ 円形介在物・帯状領域・十字形領域',
    outgoing: '変態方位の分率差',
    incoming: '要素のひずみ差',
    sample: '二つの変態方位を格子の二状態で表し、ひずみ差に対する分率差を求めます。',
    update: '代表領域の応答を複数の要素で共有し、標本範囲を拡張しながら変位と分率を反復更新します。',
    check: '力の残差と分率差の更新誤差を別々に確認します。'
  }
].map(model => {
  const [left, right] = model.id.split('-').map(key => methods[key])
  const pair = left.code + ' x ' + right.code
  return { ...model, left, right, pair, label: pair + ' | ' + model.title }
})

// Keep bookmarks valid when a proposal acquires its own simulator.
// Only catalogued coupled tools have a launch link.
export function modelForHash(hash) {
  return models.find(model => '#' + model.id === hash) ?? models[0]
}

export function simulatorFor(model, catalog) {
  return catalog.find(tool => tool.link === '/tools/' + model.id)?.link
}
