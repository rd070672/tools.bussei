import { tools } from './menu.mjs'

// Each topic defines both directions. A query selects a model, never the
// parameters or results of the originating calculation.
const topics = [
  ['引張変形', 'FEMでは応力分布と降伏を、分子動力学では原子の並びと公称応力の変化を調べます。',
    'fem?mode=plastic', 'md?mode=strain'],
  ['き裂の進展', 'FEMは開口型、フェーズフィールドは面外せん断、分子動力学は切欠きの上下を引き離す条件です。',
    'fem?mode=crack', 'phase-field?mode=crack', 'md?mode=crack'],
  ['温度分布の時間変化', 'FEMでは中央の発熱、フェーズフィールドでは凝固に伴う潜熱が温度分布に与える影響を調べます。',
    'fem?mode=heat', 'phase-field?mode=solid'],
  ['円孔の周囲に生じる集中', '円孔の周囲で、引張による応力と通電による電流密度がそれぞれどこで高くなるかを比べます。',
    'fem?mode=elastic&shape=circle', 'electromagnetics?mode=current&model=hole'],
  ['導電体による遮蔽', '電磁界では交流磁場の遮蔽を、FDTDでは導電膜に入射した電磁波の反射と透過を調べます。',
    'electromagnetics?mode=ac&model=screen', 'fdtd?mode=layers&model=shield'],
  ['表皮効果', '周波数と材料定数をそろえ、表皮深さの理論値と平板内の電流密度分布を見比べます。',
    'skin-depth', 'electromagnetics?mode=ac&model=skin'],
  ['電極付近の電位', '平行平板間の静電場とプラズマシースを比べ、空間電荷によって電位の勾配がどう変わるかを調べます。',
    'electromagnetics?mode=electro&model=plates', 'plasma?mode=sheath&model=bias'],
  ['複合材料の電気伝導', '抵抗網では結合のつながり方を、複合材料の電磁界解析では導電率の分布を変え、電流の通り道を調べます。',
    'monte-carlo?mode=perc&model=network', 'electromagnetics?mode=current&model=mix'],
  ['融液からの凝固', '分子動力学では冷却中の原子配列を、フェーズフィールドでは固液界面の移動を追います。',
    'md?mode=melt', 'phase-field?mode=solid'],
  ['粒成長と粒界移動', '核から成長して粒同士が接触する段階と、接触後に粒界が移動して小さな粒が消える段階を区別して比べます。',
    'nano', 'phase-field?mode=grain', 'monte-carlo?mode=grain&model=normal'],
  ['再結晶の進み方', '蓄積エネルギーを変え、Potts模型とフェーズフィールドで加工組織が新しい粒に置き換わる様子を比べます。',
    'monte-carlo?mode=grain&model=recryst', 'phase-field?mode=recrystal'],
  ['合金の相分離', '格子上で異種原子が分かれる過程と、連続的な濃度の揺らぎが成長する過程を比べます。',
    'monte-carlo?mode=alloy&model=separate', 'phase-field?mode=spinodal'],
  ['合金の規則化', '原子の副格子占有と、連続的な秩序変数で表した規則領域の広がりを比べます。',
    'monte-carlo?mode=alloy&model=order', 'phase-field?mode=order'],
  ['最近接原子の短距離秩序', '目標の規則度から作った配置と、原子対のエネルギーから得た配置で、同じ原子対の Warren–Cowley 係数を比べます。',
    'sqs', 'monte-carlo?mode=alloy&model=sro'],
  ['拡散と平均二乗変位', '原子の軌跡と格子上の跳躍から平均二乗変位を求め、次元と追跡対象をそろえて拡散係数を比べます。',
    'md?mode=diffusion', 'monte-carlo?mode=kinetic&model=walk'],
  ['熱活性化による原子の移動', '反応経路から求めた障壁と、速度論的モンテカルロ法に入力する障壁を対応させ、温度と待ち時間の関係を調べます。',
    'neb', 'monte-carlo?mode=kinetic&model=vacancy'],
  ['薄膜の成長', '分子動力学では入射原子の運動を、速度論的モンテカルロ法では堆積と表面拡散を追います。',
    'md?mode=film', 'monte-carlo?mode=kinetic&model=growth'],
  ['焼結と気孔の変化', 'ナノ粒子の接合部が成長する様子と、格子模型で気孔が移動する様子を比べます。',
    'md?mode=nano', 'monte-carlo?mode=grain&model=sinter'],
  ['結晶化率の時間変化', '核生成と成長から得た結晶化率の時間変化を、等温保持の JMAK 解析で調べます。',
    'nano', 'kinetics'],
  ['平衡格子定数', '同じ結晶構造で、DFTによる構造緩和と分子動力学ツールの静的エネルギー計算から平衡格子定数を求めます。',
    'dft', 'md?mode=motion'],
  ['空孔形成エネルギー', '同じ元素と結晶構造で、完全結晶と原子を一つ除いた結晶のエネルギーを比べます。',
    'dft', 'md?mode=motion'],
  ['バンドギャップの予測', '結晶構造をそろえ、機械学習による予測値とDFTのバンド構造から読み取った値を比べます。',
    'crystal-ai', 'dft'],
  ['磁化と磁気秩序', '格子スピンの熱平衡と、LLG方程式で磁化が緩和する過程を比べます。',
    'monte-carlo?mode=spin&model=heisenberg', 'micromagnetics'],
  ['結晶磁気異方性と磁化容易軸', '磁化方向によるエネルギー差から異方性定数を求め、薄膜の磁化が向きやすい方向を調べます。',
    'mae', 'micromagnetics'],
  ['磁場に対する共鳴応答', '強磁性共鳴の式から求めた周波数の前後で交流磁場を加え、磁化の振幅を比べます。',
    'fmr', 'micromagnetics'],
  ['試料形状と反磁場', '一様磁化を仮定した反磁場エネルギーと、磁化分布を緩和させた場合の違いを調べます。',
    'demag', 'micromagnetics'],
  ['磁壁内の磁化回転', '180°磁壁の理論幅を求め、マイクロ磁気計算で磁化が反転する領域の広がりと比べます。',
    'domain-wall', 'micromagnetics'],
  ['磁化方向と磁歪', '磁歪定数から求めた磁気弾性エネルギーと、磁化回転に伴う薄膜のひずみを調べます。',
    'magnetostriction', 'micromagnetics'],
  ['粉末回折と格子定数', '結晶構造から計算した回折ピークと、実測図に合わせて格子定数を精密化した結果を比べます。',
    'xrd', 'rietveld'],
  ['回折から求める面間隔', '同じ結晶面について、粉末X線回折のピークと電子回折の斑点を面間隔で対応付けます。',
    'xrd', 'tem'],
]

const menu = new Map(tools.map(tool => [tool.link, tool.text]))
const byTool = new Map()
for (const [title, note, ...routes] of topics) {
  const targets = routes.map(route => {
    const id = route.split('?')[0]
    return { id, text: menu.get('/tools/' + id), link: '/tools/' + route }
  })
  for (const { id } of targets) {
    if (!byTool.has(id)) byTool.set(id, [])
    byTool.get(id).push({ title, note, links: targets.filter(target => target.id !== id) })
  }
}

export const methodsFor = id => byTool.get(id) ?? []
