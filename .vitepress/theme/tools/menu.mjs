// ヘッダー、トップ、ツールページで同じ並びと説明を使う。
export const groups = [
  {
    text: '単位換算・物性計算',
    items: [
      { text: '磁化・磁場単位変換', link: '/tools/magnetic-units', summary: '磁化と磁場を SI 単位系と CGS 単位系の間で換算します。' },
      { text: 'FMR・ダンピング定数解析', link: '/tools/fmr', summary: '共鳴条件を計算し、線幅の周波数依存性から α を求めます。' },
      { text: '磁歪・磁気弾性定数変換', link: '/tools/magnetostriction', summary: '磁歪と磁気弾性定数を相互に換算し、エネルギー密度を求めます。' },
      { text: '磁壁幅・交換長計算', link: '/tools/domain-wall', summary: '交換スティフネスや磁気異方性から磁壁幅と交換長を求めます。' },
      { text: '表皮深さ計算', link: '/tools/skin-depth', summary: '周波数や抵抗率から、電磁場が導体に浸透する深さを求めます。' },
      { text: 'at.%⇔wt.%変換', link: '/tools/composition', summary: '合金の組成を原子百分率と質量百分率の間で換算します。' }
    ]
  },
  {
    text: '物性データ検索',
    items: [
      { text: 'X線吸収端・蛍光X線', link: '/tools/xray', summary: '周期表から元素を選び、吸収端と蛍光X線のエネルギーを調べます。' },
      { text: 'XPS結合エネルギー検索', link: '/tools/xps', summary: '元素やピーク位置から、軌道と化学状態の候補を調べます。' },
      { text: '元素物性データベース', link: '/tools/elements', summary: '周期表で元素を選び、密度・融点・電気抵抗率などを比較します。' },
      { text: 'エリンガム図', link: '/tools/ellingham', summary: '酸化物・窒化物など5分類の生成ギブズエネルギーを 300～1200 K で比較します。' }
    ]
  },
  {
    text: '材料解析・実験設計',
    items: [
      { text: '結晶構造ビューア', link: '/tools/crystal/', summary: 'CIF・POSCAR や手入力から結晶を立体表示し、空孔を配置します。' },
      { text: '結晶方位・極点図計算', link: '/tools/pole-figure', summary: '結晶面や方向を極点図に重ね、面間隔と二つの面や方向がなす角を求めます。' },
      { text: '粉末XRDシミュレーション', link: '/tools/xrd', summary: '粉末回折パターンを描き、各ピークの面指数と面間隔を調べます。' },
      { text: 'TEM像・電子回折', link: '/tools/tem', summary: '欠損前後の像と回折図形を比較し、原子対分布関数を解析します。' },
      { text: '結晶界面設計', link: '/tools/interface', summary: '基板と薄膜の格子ミスマッチを比較し、接合構造を作ります。' },
      { text: '薄膜応力・反り計算', link: '/tools/film-stress', summary: '成膜前後の反りから面内応力を推定し、熱処理による変化を調べます。' },
      { text: '混合エンタルピー計算', link: '/tools/mixing', summary: '混合エンタルピーが最小・最大となる合金組成を探します。' },
      { text: '二元系状態図シミュレーション', link: '/tools/binary-phase', summary: 'Ag–Cu 系や正則溶体の状態図から、平衡相の組成と割合を求めます。' },
      { text: 'XAFS試料厚さ計算', link: '/tools/xafs', summary: '透過法・蛍光法の試料厚さと、BN を含む秤量値を求めます。' },
      { text: 'Clebsch–Gordan係数計算', link: '/tools/clebsch-gordan', summary: '角運動量の合成係数を求め、XMCD の偏光と吸収端による遷移の違いを調べます。' },
      { text: '平均自由行程計算', link: '/tools/mean-free-path', summary: '電子・気体分子・スパッタや MBE の成膜粒子の衝突を見積もります。' }
    ]
  }
].map(({ text, items }) => ({
  text, items: items.map(item => ({ ...item, category: text }))
}))

export const tools = groups.flatMap(group => group.items)
