import { models } from './multiscale.mjs'
import { catalog as studies } from './coupling/models.mjs'

export const coupled = models.map(({id, name, topic, label}) => ({
  text: label, link: '/tools/' + id,
  keywords: id.toUpperCase() + ' ' + name + ' ' + topic, summary: studies[id].description
}))
const model = id => coupled.find(item => item.link === '/tools/' + id)

// 主分野だけで全ツールを一度ずつ掲載する。関連分野と手法は同じ項目を参照する。
export const fields = [
  {
    id: 'thermo', text: '元素・組成・熱力学',
    related: ['alloy-order', 'dft-pf', 'mc-pf'],
    items: [
      { text: '元素周期表と物性データ', link: '/tools/elements', keywords: '元素物性値', summary: '周期表で最大3元素を選び、密度、融点、電気抵抗率などを比較します。' },
      { text: '組成の換算（at.%・wt.%）', link: '/tools/composition', keywords: 'at.%⇔wt.%変換 質量分率 原子分率', summary: '合金の組成を原子百分率（at.%）と質量百分率（wt.%）の間で換算します。' },
      { text: '混合エンタルピーの計算', link: '/tools/mixing', keywords: '混合エンタルピー計算', summary: '合金の混合エンタルピーを計算し、指定した組成範囲で最小値と最大値を求めます。' },
      { text: 'エリンガム図', link: '/tools/ellingham', summary: '酸化物や窒化物などの標準生成ギブズエネルギーを 300～1200 K の範囲で比較します。' }
    ]
  },
  {
    id: 'crystals', text: '結晶構造・回折',
    related: ['local-structure', 'trajectory', 'feff', 'interface'],
    items: [
      { text: '結晶構造Viewer', link: '/tools/crystal', keywords: '結晶構造ビューア 結晶構造ビュアー 結晶構造ビューワー Crystal Structure Viewer', summary: 'CIF や POSCAR を読み込み、結晶構造を立体表示します。原子空孔を含む構造も作成できます。' },
      { text: '生成AIによる結晶構造予測・探索', link: '/tools/crystal-ai', keywords: 'Chemeleon2 カメレオン 拡散モデル 結晶構造予測 CSP 生成AI VAE LDM Chemeleon-DNG 逆設計 物性 バンドギャップ 化学式 空間群 お気に入り', summary: '空間群、化学式、目標物性から結晶構造を生成し、候補を保存して比較できます。' },
      { text: '逆格子とブリルアンゾーン', link: '/tools/brillouin', keywords: 'バンド構造 kパス 第一BZ 高対称点', summary: '逆格子点と第一ブリルアンゾーンを立体表示し、バンド計算に使う高対称点を結ぶ経路をたどります。' },
      { text: '結晶方位と極点図', link: '/tools/pole-figure', keywords: '結晶方位・極点図計算', summary: '結晶面や結晶方位を極点図に示し、面間隔、面同士の角度、方位間の角度を求めます。' },
      { text: '合金の原子配列と短距離秩序', link: '/tools/alloy-order', keywords: '短範囲規則度 合金の原子配置 二元合金 三元合金 不規則合金 ランダム合金 固溶体 SQS SRO α モンテカルロ法 Warren Cowley POSCAR CIF Fe-Si Co-Mn-Al Co2MnAl ホイスラー L21 B2 A2', summary: 'Fe–Si などの二元合金で目標の短範囲規則度に近い配置を生成し、Co₂MnAl の規則・不規則配置も比較できます。' },
      { text: '粉末X線回折解析', link: '/tools/xrd', keywords: '粉末XRD解析 粉末回折 X線回折 解析', summary: '結晶構造とX線の波長から粉末回折パターンを計算し、各ピークの面指数と面間隔を調べます。' },
      { text: '相同定・リートベルト解析', link: '/tools/rietveld', keywords: '粉末XRD 相同定 精密化 Rietveld bcc Fe Fe4N 窒化鉄 リードベルト X線回折 結晶構造 精密化 格子定数 ペロブスカイト', summary: '実測図と構造モデルを照合し、格子定数やピーク形状を精密化して差曲線を調べます。' },
      { text: 'TEM像・電子回折解析', link: '/tools/tem', keywords: 'TEM像・電子回折 電子線回折 ePDF', summary: '原子空孔の有無による透過電子顕微鏡（TEM）像と電子回折図形の違いを比較します。' }
    ]
  },
  {
    id: 'spectroscopy', text: '電子状態・分光',
    related: ['brillouin', 'mae', 'mean-free-path', 'trajectory'],
    items: [
      { text: '第一原理計算（DFT）', link: '/tools/dft', keywords: 'DFT 密度汎関数理論 平面波 バンド構造 状態密度 電子密度 スピン 磁性 擬ポテンシャル GTH PBE LDA DOS SCF', summary: '結晶の電子状態を計算し、バンド構造、状態密度、磁気モーメントや格子定数を調べます。' },
      { text: 'X線吸収端と蛍光X線', link: '/tools/xray', keywords: 'X線吸収端・蛍光X線', summary: '周期表から元素を選び、X線吸収端と蛍光X線のエネルギーを調べます。' },
      { text: 'XAFS測定用の試料厚さ', link: '/tools/xafs-thickness', keywords: 'XAFS試料厚さ計算 X線吸収微細構造 吸収端', summary: '透過法・蛍光法の測定条件に合わせて、窒化ホウ素（BN）で希釈した試料の厚さや秤量値を求めます。' },
      { text: 'XAFSシミュレーション（FEFF10）', link: '/tools/feff', keywords: 'XANES EXAFS 多重散乱 吸収端 散乱経路 局所構造 フーリエ変換', summary: '結晶やMDの原子配置を使い、吸収端付近のスペクトルと散乱経路ごとのEXAFSを比較します。' },
      { text: 'XPS結合エネルギーの検索', link: '/tools/xps', keywords: 'XPS結合エネルギー検索', summary: 'X線光電子分光（XPS）の結合エネルギーを検索し、ピークに対応する軌道や化学状態を調べます。' },
      { text: 'Clebsch–Gordan係数の計算', link: '/tools/clebsch-gordan', keywords: 'Clebsch–Gordan係数計算 角運動量 クレブシュ ゴルダン X線磁気円二色性', summary: '二つの角運動量を合成する係数を計算し、XMCD の例で円偏光の向きによる遷移の違いを調べます。' }
    ]
  },
  {
    id: 'motion', text: '原子・粒子の運動',
    related: ['alloy-order', 'local-structure', 'md-pf', 'md-fem'],
    items: [
      { text: '分子動力学シミュレーション', link: '/tools/md', keywords: 'MD 分子動力学 Sutton–Chen EAM LAMMPS XYZ ポテンシャル 融解 凝固 拡散 アモルファス き裂進展 引張 圧縮 粒界 ナノ粒子 薄膜形成 摩擦 摩耗 NVE NVT NPT', summary: '原子間力から原子の運動を計算し、温度や圧力、構造の変化を調べます。' },
      { text: 'モンテカルロシミュレーション', link: '/tools/monte-carlo', keywords: 'モンテカルロ Ising Potts スピン 規則化 結晶粒 拡散 KMC パーコレーション', summary: '磁気秩序、合金の原子配置、粒成長、拡散、粒子の連結性を確率モデルで比較します。' },
      { text: '粗視化・粒子シミュレーション', link: '/tools/particles', keywords: 'CGMD BD DEM 粗視化MD 高分子 Kremer–Grest FENE WCA 無機粒子 コロイド DLVO 磁性流体 粉末 圧粉 焼結 複合材料 電極 導電経路', summary: '高分子鎖、無機粒子の凝集、磁場配向、粉末の充填・焼結と導電経路を計算します。' },
      { text: '原子構造・軌跡データ解析', link: '/tools/trajectory', keywords: 'MD 軌跡解析 GST225 LAMMPS XYZ CNA RDF MSD PTM CSP 結合角 配位多面体 リング 結晶核 ボロノイ 拡散係数 局所ひずみ 結晶粒 構造因子', summary: '記録済みの原子配置を再生し、局所構造や結晶粒、原子の移動を解析します。' },
      { text: '反応経路とエネルギー障壁', link: '/tools/reaction-path', keywords: 'NEB CI-NEB String off-lattice オンザフライ KMC 鞍点 拡散 活性化エネルギー DFT GST225 MD 局所構造 CIF POSCAR PZT HfO2 分極反転', summary: '共通の結晶構造と DFT で経路走査、NEB、CI-NEB、オンザフライ KMC、Off-lattice KMC を計算します。' },
      model('dft-md'),
      model('md-mc')
    ]
  },
  {
    id: 'phases', text: '相変態・組織形成',
    related: ['mixing', 'monte-carlo', 'pf-fem', 'pf-llg', 'mc-fem'],
    items: [
      { text: '結晶化速度の解析', link: '/tools/kinetics', keywords: 'Kissinger Avrami JMAK DSC 非晶質 アモルファス', summary: '昇温測定と等温測定から見かけの活性化エネルギーやAvrami指数を求めます。' },
      { text: '結晶化過程の局所構造解析', link: '/tools/local-structure', keywords: 'Ge2Sb2Te5 GST225 Al Fe Si アルミニウム 鉄 シリコン 四面体 FCC BCC 結晶化 局所秩序 環構造 GAP MD CNA Te6 配位 空孔 4員環 6員環 前駆 核生成 相変化メモリ', summary: 'GST225・Al・Fe・Si の MD 軌跡から、結晶化に伴う配位数と局所秩序の変化を追跡します。' },
      { text: '核生成・結晶成長シミュレーション', link: '/tools/nucleation-growth', keywords: '核生成 結晶成長 ナノ結晶 アモルファス 多結晶 ボロノイ Voronoi 粒径分布 粒界 金属ガラス', summary: 'アモルファス中の結晶成長とボロノイ多結晶を比較し、粒径分布と粒界の面積率を調べます。' },
      { text: 'フェーズフィールドシミュレーション', link: '/tools/phase-field', keywords: 'フェーズフィールド 二元合金 デンドライト 凝固 樹枝状晶 Allen-Cahn Cahn-Hilliard Ni-Cu Si-As 熱拡散 粒成長 再結晶 スピノーダル分解 析出 粗大化 マルテンサイト 規則 不規則 き裂 腐食 酸化 体積膨張 異方性 弾性エネルギー', summary: '酸化・体積膨張を含む10種類のモデルで自由エネルギーの項を選び、二次元の分布と時系列を比較できます。' },
      model('dft-pf'),
      model('md-pf'),
      model('mc-pf')
    ]
  },
  {
    id: 'films', text: '薄膜・界面・成膜',
    related: ['md', 'md-fem', 'micromagnetics', 'fdtd'],
    items: [
      { text: '基板・薄膜の格子不整合', link: '/tools/interface', keywords: '結晶界面設計 格子不整合', summary: '基板と薄膜の格子ミスマッチを調べ、選んだ結晶面を接合した界面モデルを作成します。' },
      { text: '薄膜応力と基板の反り', link: '/tools/film-stress', keywords: '薄膜応力・反り計算', summary: '成膜前後の基板の反りから薄膜の面内応力を求め、熱処理による変化を見積もります。' },
      { text: '平均自由行程の計算', link: '/tools/mean-free-path', keywords: '平均自由行程計算 スパッタ MBE', summary: '固体中の電子の非弾性平均自由行程と、気体分子や成膜粒子の平均自由行程を見積もります。' },
      { text: 'プラズマシミュレーション', link: '/tools/plasma', keywords: '荷電粒子 サイクロトロン ドリフト デバイ長 PIC プラズマ振動 シース イオン 衝突', summary: '荷電粒子の運動、電子の集団振動、電極シース、基板へのイオン入射を計算します。' }
    ]
  },
  {
    id: 'magnetism', text: '磁性・スピン',
    related: ['clebsch-gordan', 'monte-carlo', 'mc-pf', 'electromagnetics'],
    items: [
      { text: '磁化・磁場の単位換算', link: '/tools/magnetic-units', keywords: '磁化・磁場単位変換 単位変換 Oe emu', summary: '磁化、磁場、磁束密度の値を SI 単位系と CGS 単位系の間で換算します。' },
      { text: '強磁性共鳴（FMR）の解析', link: '/tools/fmr', keywords: 'FMR・ダンピング定数解析 共鳴条件 線幅', summary: '共鳴磁場や共鳴周波数を計算し、線幅の周波数依存性からダンピング定数 α を求めます。' },
      { text: '結晶磁気異方性の計算', link: '/tools/mae', keywords: 'MAE 磁気異方性定数 DFT ノンコリニア SOC スピン軌道相互作用 磁化容易軸 Fe Co Ni FeCo Fe50Co50 B2 規則合金 Fe3GeTe2 Fe3GaTe2 YIG', summary: '磁化方向に対する全エネルギーの変化から、結晶磁気異方性エネルギーと異方性定数を求めます。' },
      { text: '磁歪と磁気弾性定数の換算', link: '/tools/magnetostriction', keywords: '磁歪・磁気弾性定数変換 磁気ひずみ', summary: '弾性定数を使って磁歪定数と磁気弾性定数を相互に換算し、磁気弾性エネルギー密度を求めます。' },
      { text: '反磁場係数の計算', link: '/tools/demag', keywords: '反磁界 消磁率 形状異方性 楕円体 直方体', summary: '寸法比から主軸方向の反磁場係数と、一様磁化を仮定した反磁場エネルギーを求めます。' },
      { text: '磁壁幅と交換長の計算', link: '/tools/domain-wall', keywords: '磁壁幅・交換長計算', summary: '交換スティフネス、有効磁気異方性定数、飽和磁化から磁壁幅と交換長を求めます。' },
      { text: 'マイクロ磁気シミュレーション', link: '/tools/micromagnetics', keywords: 'LLG 磁区 磁化過程 マイクロマグネティクス', summary: '薄膜の形状、寸法、材料定数、磁場を指定し、磁化分布の時間変化を計算します。' },
      model('dft-llg'),
      model('pf-llg')
    ]
  },
  {
    id: 'mechanics', text: '材料力学・破壊',
    related: ['film-stress', 'magnetostriction', 'md'],
    items: [
      { text: '有限要素法（FEM）シミュレーション', link: '/tools/fem', keywords: 'FEM 有限要素解析 弾性変形 塑性変形 き裂進展 熱伝導 ミーゼス応力 熱流束 ダンベル形 円孔 長穴 任意形状 サロゲート', summary: '試験片の応力やき裂長さ、温度を二次元の三角形要素で計算し、分布と断面を比較します。' },
      model('dft-fem'),
      model('md-fem'),
      model('pf-fem'),
      model('mc-fem')
    ]
  },
  {
    id: 'optics', text: '電磁場・光学',
    related: ['plasma', 'fem', 'demag'],
    items: [
      { text: '表皮深さの計算', link: '/tools/skin-depth', keywords: '表皮深さ計算 表皮効果 導電率', summary: '周波数、抵抗率、比透磁率から、導体内で電流密度の振幅が表面の 1/e になる深さを求めます。' },
      { text: 'FDTDシミュレーション', link: '/tools/fdtd', keywords: '電磁波 光学 反射 屈折 スリット 多層膜 電波吸収 導波路 共振器 フォトニック結晶 FDTD', summary: '電磁波の伝搬を可視化し、多層膜の反射率・透過率・吸収率や共振特性を調べます。' },
      { text: '電磁界シミュレーション', link: '/tools/electromagnetics', keywords: '静磁場 電磁誘導 磁束線 磁石 コイル 渦電流 静電場 電流分布 FEM', summary: '磁石やコイル、電極、導体の形状と物性を選び、磁束密度・電位・電流分布を調べます。' }
    ]
  },
]
export const catalog = fields.flatMap(field => field.items)
const lookup = new Map(catalog.map(item => [item.link.slice('/tools/'.length), item]))
for (const field of fields) {
  for (const item of field.items) item.category = field.text
  field.related = field.related.map(id => lookup.get(id))
}

export const multiscale = {
  id: 'multiscale', text: 'マルチスケール計算',
  items: [...coupled,
    { text: '連成計算の概要', link: '/tools/multiscale', keywords: '双方向連成 マルチフィジックス MD-PF DFT-PF DFT-MD DFT-FEM MD-FEM PF-FEM PF-LLG DFT-LLG MD-MC 凝固 析出 界面 破壊 磁歪', summary: '電子・原子・組織・構造体を結ぶ十一の連成計算を、対象現象から選んで実行できます。' }
  ]
}
export const overview = multiscale.items.at(-1)
overview.category = multiscale.text
export const tools = [...catalog, overview]

export const methods = [
  { id: 'quantum', solvers: ['dft'], text: '電子・量子', items: ['dft', 'feff', 'mae', 'clebsch-gordan'] },
  { id: 'atomistic', solvers: ['md', 'mc'], text: '原子・分子', items: ['md', 'monte-carlo', 'reaction-path', 'alloy-order', 'trajectory', 'local-structure'] },
  { id: 'coarse', text: '粒子・粗視化', items: ['particles'] },
  { id: 'mesoscale', solvers: ['pf', 'llg'], text: 'メゾスケール', items: ['phase-field', 'micromagnetics', 'nucleation-growth'] },
  { id: 'continuum', solvers: ['fem'], text: '連続体・場', items: ['fem', 'fdtd', 'electromagnetics', 'plasma'] },
  { id: 'data', text: 'データ駆動', items: ['crystal-ai'] }
].map(({items, solvers = [], ...group}) => ({
  ...group,
  items: items.map(id => lookup.get(id)),
  related: coupled.filter(item => item.link.slice('/tools/'.length).split('-').some(code => solvers.includes(code)))
}))

export const views = [
  { id: 'catalog', text: '分野から探す' },
  { id: 'simulations', text: '計算手法から探す' },
  { id: multiscale.id, text: multiscale.text }
]
