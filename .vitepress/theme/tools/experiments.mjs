const plate=['平板','円孔','ダンベル']
const seeds=['単一核','多核','波状界面']
const mixture=[...seeds.slice(0,2),'組成ゆらぎ']
const contrast=['弱','中','強']
const field='外部磁場', shear='せん断ひずみ', stress='せん断応力', peak='最大応力振幅', spin='平均磁化 mₓ', torque='最大トルク', charge='電荷偏り q', phase='相場 φ', concentration='組成 c', spread='組成の範囲幅'
export const experiments={
  'md-pf':{
    columns:['mobility', 'interface_temperature', 'solid_fraction'],
    exchange:['移動度指標 D*','界面温度'],
    title:'凝固と結晶成長',
    description:'界面温度で液体の分子動力学を解き、原子の移動度と潜熱が結晶成長に及ぼす影響を調べます。',
    preset:'原子質量比', options:['Ni · 1.000','Cu · 1.083','Al · 0.460'], shapes:seeds, control:'初期過冷度',
    metrics:['移動度指標 D*','界面温度','平均固相率'], maps:['固相率 φ','温度 T'],
    limit:'Ni・Cu・Al の違いは質量比のみです。二次元の模擬液体を使い、実金属の凝固速度は予測しません。',
    theory:'φ(1−φ) で重み付けした界面温度を周期境界の36粒子に与えます。反発型の WCA ポテンシャルと速度 Verlet 法を使い、60ステップの温度調整後、100ステップの平均二乗変位から D* = MSD/(4Δt) を求めます。',
    feedback:'48×48 格子の Allen–Cahn 式に移動度 7D* (1 + 0.26 cos 4θ) を与え、温度拡散に潜熱 0.36Δφ を加えます。θ は界面法線の角度です。短時間の D* と四回対称性は仮定で、固液共存セルの界面速度は測定していません。',
    check:'過冷度を変え、界面温度の上昇と固相率の増加を比較します。断熱条件では T − 0.36φ の空間平均が一定です。',
    papers:[['Mendelev et al. (2010)','https://doi.org/10.1088/0965-0393/18/7/074002','液相拡散と界面速度係数の相関'],['Bragard et al. (2002)','https://arxiv.org/abs/cond-mat/0112163','界面異方性と樹枝状成長']]
  },
  'dft-pf':{
    columns:['peak_abs_charge', 'composition_range', 'mean_composition'],
    exchange:['電荷偏り q','組成 c'],
    title:'電子状態と相分離',
    description:'組成に応じた電子密度の変化を化学ポテンシャルに戻し、二相分離を計算します。',
    preset:'組成依存性', options:contrast,shapes:mixture,control:'混合温度',
    metrics:['最大電荷偏り',spread,'平均組成'],maps:[concentration,charge],
    theory:'サイト間の準位差を Δ = 4s(c − 0.5) とし、電子エネルギーの組成微分 4sq に理想混合の項 T ln[c/(1−c)] を加えます。',
    feedback:'μ に勾配項 −0.58∇²c を加え、無流束境界で ∂c/∂t = ∇·(M∇μ) を解きます。実合金の自由エネルギーや整合ひずみは含みません。',
    check:'混合温度を変え、平均組成が保存されることと組成幅の増減を確認します。',
    papers:[['Vaithyanathan et al. (2004)','https://www.sciencedirect.com/science/article/abs/pii/S135964540400134X','第一原理計算と Al–Cu 合金の析出形態']]
  },
  'dft-md':{
    columns:['atomic_force', 'bond_length', 'energy'],
    exchange:['原子間力','結合長'],
    title:'電子状態と結合振動',
    description:'結合長から電子基底状態を求め、そのエネルギー勾配で二原子の相対運動を解きます。',
    preset:'準位差 Δ',options:['0','1.1','2.0'],shape:'初期結合長',shapes:['0.92','1.08','1.25'],control:'初期速度',
    metrics:['原子間力','結合長','全エネルギー'],
    theory:'ホッピング t = exp(1−r) と反発エネルギー t⁴/2 を与えます。電子基底状態の停留条件を使うと、結合力は 2t⁴ − 2t√(1−q²) です。',
    feedback:'換算質量を1とし、時間区間の中点で力と結合長を反復する Born–Oppenheimer 型の計算です。空孔移動や機械学習ポテンシャルの訓練は含みません。',
    check:'結合長の振動周期と全エネルギーの変動を確認します。',
    papers:[['Car & Parrinello (1985)','https://doi.org/10.1103/PhysRevLett.55.2471','電子状態と原子運動の同時計算。本モデルでは電子の仮想質量を使いません。']]
  },
  'dft-fem':{
    columns:['min_secant_modulus', 'peak_shear_strain', 'peak_abs_stress'],
    exchange:['割線剛性','せん断ひずみ'],
    title:'電子状態と応力集中',
    description:'各要素のせん断変形を電子模型に渡し、剛性の変化と孔縁の応力を計算します。',
    preset:'変形感度 a',options:['0.4','0.8','1.2'],shapes:plate,control:shear,
    metrics:['最小割線剛性','最大せん断ひずみ',peak],maps:[shear,stress],
    theory:'各セルの二乗ひずみ g に対して t = exp(−ag)、Δ = 0.6 とします。エネルギー密度 g/2 + E を微分し、割線剛性 G = 1 + 4at√(1−q²) を求めます。',
    feedback:'変位を等分に増やし、各段階でひずみと剛性を更新します。等方的な面外せん断に限定し、結晶方位の効果は省略します。',
    check:'平板で一様応力を確認し、同じ公称ひずみで円孔やくびれによる応力集中を比較します。',
    papers:[['Toda et al. (2010)','https://doi.org/10.1016/j.ijmecsci.2009.09.035','第一原理計算に基づくダイヤモンドの押込み解析']]
  },
  'md-fem':{
    columns:['traction', 'opening', 'work'],
    exchange:['界面反力','開口変位'],
    title:'原子間結合と界面剥離',
    description:'棒の変形と界面原子の運動を同時に解き、開口に伴う荷重低下を追跡します。',
    preset:'結合の深さ',options:['0.7','1.0','1.3'],shape:'棒の合成剛性',shapes:['4','6','9'],control:'引張速度 × 10',
    metrics:['界面反力','開口変位','累積仕事'],
    limit:'一次元の棒と対称な二原子の模型です。結晶粒界の三次元構造や不可逆損傷は含みません。',
    theory:'左右の一次棒要素を静的縮約し、合成剛性 K と端変位 u から反力 K(u−δ) を計算します。開口 δ を局所セルのばね端に与え、Morse 結合を持つ原子対を粘性減衰下で積分します。',
    feedback:'各試行で直前の確定配置を復元し、80刻みの後半で平均した反力を棒へ返します。つり合い後にだけ原子配置と速度を確定します。',
    check:'反力が最大になる開口を比較します。累積仕事は反力と開口増分の積の和で、粘性散逸も含みます。',
    papers:[['Yamakov et al. (2006)','https://www.sciencedirect.com/science/article/pii/S0022509606000421','原子計算に基づく界面の凝集力則']]
  },
  'pf-fem':{
    columns:['mean_phase', 'peak_abs_stress', 'mean_elastic_energy'],
    exchange:['固有せん断ひずみ','弾性駆動力'],
    title:'相変態と弾性緩和',
    description:'相分布から固有ひずみと剛性を求め、変形のエネルギーを相変態に反映します。',
    preset:'変態ひずみ',options:['0.156','0.240','0.324'],shapes:seeds,control:shear,
    metrics:['平均相場',peak,'平均弾性エネルギー'],maps:[phase,stress],
    theory:'G = 1 + φ、固有せん断ひずみを eφ とします。弾性エネルギーの相場微分は弾性ひずみの二乗平均の半分から eτ を引いた値です。',
    feedback:'Allen–Cahn 式の二重井戸と勾配項に弾性駆動力を加え、相分布が変わるたびに力のつり合いを解き直します。',
    check:'同じ核で負荷の符号を変え、平均相場と弾性エネルギーの変化を比較します。',
    papers:[['International Journal of Mechanical Sciences (2023)','https://www.sciencedirect.com/science/article/abs/pii/S0020740323000656','析出物の成長に対する不均一弾性の効果']]
  },
  'pf-llg':{
    columns:['composition_range', 'mean_magnetic_mu', 'mean_mx'],
    exchange:['組成・異方性','磁気化学ポテンシャル'],
    title:'磁場中の相分離と磁区',
    description:'組成に依存する異方性と磁化による化学ポテンシャルの変化を同時に計算します。',
    preset:'異方性の組成依存性',options:contrast,shapes:mixture,control:field,
    metrics:[spread,'平均磁気化学ポテンシャル',spin],maps:[concentration,'磁化 mₓ'],
    theory:'異方性エネルギー −kc mₓ² の組成微分 −k mₓ² を化学ポテンシャルに、磁化微分の負値 2kc mₓ を有効磁場に加えます。k = 0.46s です。',
    feedback:'二重井戸と勾配項を含む保存型の組成発展と LLG を同じ中点で反復します。多元合金の熱力学データは使いません。',
    check:'磁場の有無で磁化と組成幅を比較します。組成の空間平均は一定です。',
    papers:[['Fe–Cr–Co (2026)','https://www.sciencedirect.com/science/article/pii/S0364591626000106','磁場下の相分離に対する磁気エネルギーの寄与']]
  },
  'dft-llg':{
    columns:['peak_anisotropy_field', 'mean_mx', 'peak_torque'],
    exchange:['異方性磁場','磁化 mₓ'],
    title:'電子状態と磁化回転',
    description:'磁化方向による電子エネルギーの変化を有効磁場に変換し、磁化回転を追跡します。',
    preset:'方位依存性',options:contrast,shape:'初期角度の中心',shapes:['0.25 rad','0.78 rad','1.35 rad'],control:field,
    metrics:['最大異方性磁場',spin,torque],maps:['磁化 mₓ',charge],
    theory:'準位差 Δ = 0.8 + b mₓ²、b = 0.55s を仮定し、電子エネルギーの磁化微分から異方性磁場 −2bqmₓ を求めます。',
    feedback:'各格子点で磁化が変わるたびに電子密度を解き直します。方位依存性は現象論的に与え、スピン軌道相互作用の第一原理計算は行いません。',
    check:'初期角度を変え、トルクの減衰と磁化方向の変化を追跡します。',
    papers:[['Phys. Rev. B 47, 14932 (1993)','https://doi.org/10.1103/PhysRevB.47.14932','表面磁気異方性の電子論']]
  },
  'llg-fem':{
    columns:['peak_abs_stress', 'mean_mx', 'peak_torque'],
    exchange:['固有せん断ひずみ','せん断応力'],
    title:'磁歪と応力誘起磁化回転',
    description:'磁化方向から固有せん断ひずみを求め、応力による磁化回転を計算します。',
    preset:'磁歪係数 b',options:['−0.28','0.18','0.38'],shapes:plate,control:shear,
    metrics:[peak,spin,torque],maps:['磁化 mₓ',stress],
    theory:'磁歪による固有ひずみを b mₓm_z とし、剛性 G = 2 でせん断応力 τ を計算します。磁気弾性場は bτ(m_z, 0, mₓ) です。',
    feedback:'外部磁場 0.12 と z 軸の異方性磁場 0.24m_z に磁気弾性場を加え、LLG と力学平衡を反復します。',
    check:'磁歪係数の符号を変え、孔縁の応力と平均磁化を比較します。',
    papers:[['UC eScholarship','https://escholarship.org/uc/item/6dk6p6wv','力学とマイクロ磁気の双方向連成']]
  }
}

export const ranges={
 "md-pf": [
  0.18,
  0.58,
  0.38
 ],
 "dft-pf": [
  0.45,
  1.3,
  0.65
 ],
 "dft-md": [
  -0.3,
  0.3,
  0.1
 ],
 "dft-fem": [
  0.03,
  0.28,
  0.16
 ],
 "md-fem": [
  0.25,
  1.4,
  0.95
 ],
 "pf-fem": [
  -0.25,
  0.25,
  0.15
 ],
 "pf-llg": [
  -0.7,
  0.7,
  0.25
 ],
 "dft-llg": [
  -1,
  1,
  -0.4
 ],
 "llg-fem": [
  -0.5,
  0.5,
  0.24
 ]
}
