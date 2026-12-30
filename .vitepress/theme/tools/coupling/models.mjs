import {experiments} from '../experiments.mjs'
const metal=['Ni','Cu','Al'], seeds=experiments['md-pf'].shapes, plate=experiments['dft-fem'].shapes
const mat='物質', strain='引張ひずみ (%)',field='外部磁場 (mT)'
const time='ps', f='力の残差 (GPa)',ms='平均磁化 mₓ',vm='ミーゼス応力 (MPa)',peak='最大ミーゼス応力 (MPa)'
const moment='磁化長の最大誤差',react='公称応力 (MPa)',scf='SCF 計算数',atoms='原子数',torque='最大横磁場 (mT)'
const spin='磁化 mₓ', c='組成幅',mean='平均組成',mass='平均固相率'
const force='原子間力 (eV/Å)', gap='相対変位 (Å)',bulk='体積弾性率 (GPa)'
const initial='初期構造'
const models={
 'md-pf':{
  defaultSteps:12,
  title:'固液界面の移動と凝固',
  description:'3次元 EAM セルの結晶秩序から界面速度を推定し、潜熱による温度変化を原子計算に戻します。',
  preset:mat,options:metal,shapes:seeds,control:'過冷度 (K)',range:[50,350,150,10],unit:time,
  exchange:['界面速度','界面温度'],
  metrics:['界面速度 (m/s)','界面温度 (K)',mass],
  maps:['固相率 φ','温度 (K)'],columns:['velocity_m_s','interface_K','solid_fraction'],
  audit:['結晶秩序の平均',atoms,'熱収支 T − Lφ/Cₚ (K)'],
  meta:['order','atoms','heat_balance_K'],resolution:['2 fs','1 fs'],
  limit:'512原子の短時間測定です。熱揺らぎによる負の速度も表示します。',
  theory:'周期境界の FCC 4×4×8 セル中央を 2.35 Tₘ で 0.5 ps 加熱し、全体を 0.12 ps 調温します。近接結合の三つの逆格子成分から結晶秩序 Q を求めます。',
  feedback:'二つの界面を仮定し、直近最大 0.32 ps の ΔQ から v = Lz ΔQ/(2Δt) を推定します。界面移流と熱拡散を解き、界面温度の差が 0.25 K 未満になるまで原子を巻き戻して反復します。',
  check:'乱数と時間刻みを変え、速度のばらつきと熱収支を確認します。四回対称の係数 0.08 は仮定です。平衡融点や界面速度の実験校正は含みません。'
 },
 'md-fem':{
  defaultSteps:12,
  title:'金属界面の開口と反力',
  description:'切欠きのある原子セルと弾性棒を直列に接続し、荷重と開口変位を同時に決定します。',
  preset:mat,options:metal,shapes:['完全結晶','片側切欠き','内部空孔群'],control:'最終端変位 (Å)',range:[.5,5,3,.1],unit:time,
  exchange:['界面反力','開口変位'],
  metrics:['公称引張応力 (GPa)','開口変位 (Å)','面積当たりの仕事 (J/m²)'],
  columns:['traction_GPa','opening_A','work_J_m2'],audit:[atoms,'端変位 (Å)','初期応力 (GPa)'],
  meta:['atoms','extension_A','prestress_GPa'],resolution:['2 fs','1 fs'],
  limit:'原子領域は三次元、外側は一次元の棒要素です。切欠きは面内に周期反復します。',
  theory:'300 K の FCC セルを二本の長さ 1 nm の棒要素で挟みます。上下の把持層に開口を与え、80 fs 区間後半の平均反力から初期応力を差し引きます。',
  feedback:'端変位と開口・棒伸びの和の差を割線法で 0.001 Å 未満にします。各試行で位置と速度を復元し、収束後に応力を開口で台形積分します。',
  check:'同じ端変位で切欠きの有無を比較します。面積は欠陥を除く前の断面で、仕事は動的な負荷履歴に依存します。'
 },
 'dft-pf':{
  title:'Si–Ge の混合と組成発展',
  description:'組成域に対応した格子定数で Si、Ge、SiGe の電子状態を計算し、化学ポテンシャルを更新します。',
  preset:'平均 Ge 原子分率',options:['0.30','0.50','0.70'],shapes:seeds,control:'温度 (K)',range:[300,1200,750,10],unit:'s',
  exchange:['混合エネルギー','組成範囲'],
  metrics:[mean,c,'化学ポテンシャル幅 (meV)'],maps:['Ge 原子分率','化学ポテンシャル (eV)'],
  columns:['mean_Ge','range_Ge','range_mu_meV'],audit:['低濃度側 Ω (eV)','高濃度側 Ω (eV)',scf],
  meta:['omega_low_eV','omega_high_eV','scf_calls'],resolution:['30 Ry · 2³ k','60 Ry · 3³ k'],
  limit:'二原子規則構造による正則溶体近似です。ランダム合金の相図を確定する計算ではありません。',
  theory:'Ge 分率の上下端を 0.1 刻みで外側に丸め、Vegard 則で格子定数を設定します。各端で Ω = 2F(SiGe) − F(Si₂) − F(Ge₂) を求め、端の間を線形補間します。',
  feedback:'Ω(c)c(1−c) と理想混合項を微分し、32 nm 角の無流束場で Cahn–Hilliard 式を解きます。端が変わると未計算の格子定数で SCF を追加します。',
  check:'平均 Ge 分率、組成幅、Ω のカットオフ依存性を確認します。拡散係数 10⁻¹⁸ m²/s は設定値です。'
 },
 'dft-md':{
  title:'第一原理結合振動',
  description:'周期結晶の原子変位ごとに平面波 DFT の力を求め、光学振動の軌道を時間積分します。',
  preset:mat,options:['Si','Ge','SiGe'],shape:'初期相対変位 (Å)',shapes:['−0.08','0','+0.08'],control:'初期相対速度 (km/s)',range:[-3,3,1,.1],unit:'fs',
  exchange:[force,gap],metrics:[force,gap,'エネルギー変動 (meV)'],
  columns:['force_eV_A','displacement_A','drift_meV'],audit:['速度 (Å/fs)','電子自由エネルギー (eV)',scf],meta:['speed_A_fs','free_eV','scf_calls'],
  resolution:['30 Ry · 2³ k · 2 fs','60 Ry · 3³ k · 1 fs'],
  limit:'二原子基本胞の [111] 相対運動に限定しています。各ステップで SCF を解きます。',
  theory:'ダイヤモンド型または閃亜鉛鉱型の二原子を [111] 方向に逆向きに変位させ、局所・非局所擬ポテンシャルとイオン間力を評価します。',
  feedback:'相対座標への射影力と換算質量を使い、速度 Verlet 法で次の配置を決めます。電子自由エネルギーと核の運動エネルギーの和を追跡します。',
  check:'変位を変えて復元力の符号を確認し、時間刻みを半減したときのエネルギー変動を比較します。'
 },
 'dft-fem':{
  defaultSteps:16,defaultLevel:2,grids:[16,16,24],solverLevels:[0,1,0],
  title:'体積弾性と応力集中',
  description:'結晶の自由エネルギー曲線から体積弾性率を求め、試験片の局所ひずみに合わせて剛性を更新します。',
  preset:'結晶・ポアソン比',options:['Al · 0.33','Al · 0.29','Si · 0.22'],shapes:plate,control:strain,range:[.1,1,.5,.05],unit:'step',
  exchange:[bulk,'体積ひずみ'],metrics:['平均体積弾性率 (GPa)',react,peak],maps:[bulk,vm],
  columns:['K_GPa','nominal_MPa','peak_MPa'],audit:['公称ひずみ',f,scf],meta:['strain','force_residual_GPa','scf_calls'],
  resolution:['30 Ry · 4³ k · 16 × 16','50 Ry · 6³ k · 16 × 16','30 Ry · 4³ k · 24 × 24'],
  limit:'ポアソン比は入力値です。体積弾性率を等方弾性に換算し、結晶異方性は省略します。',
  theory:'格子定数を 1.4% 刻みで変え、自由エネルギーの中心差分から K = V d²F/dV² を計算します。E = 3K(1−2ν) で各セルのヤング率に換算します。',
  feedback:'局所体積ひずみから必要な体積区間を選び、未計算の点で SCF を実行します。剛性の補間と平面応力解析を反復します。',
  check:'平板の公称応力と円孔の最大応力を比較します。孔縁の階段近似にはメッシュ依存性があります。'
 },
 'pf-fem':{
  defaultSteps:56,defaultLevel:2,grids:[16,24,32],
  title:'変態ひずみと組織発展',
  description:'二相の剛性差と固有ひずみを有限要素に投影し、弾性エネルギーの変化を相変態の駆動力に戻します。',
  preset:'第二相のヤング率 (GPa)',options:['150','215','270'],shapes:seeds,control:strain,range:[-.4,.4,.15,.01],unit:'s',
  exchange:['変態ひずみ','弾性駆動力'],
  metrics:['平均秩序変数',peak,'自由エネルギー密度 (MJ/m³)'],maps:['秩序変数',vm],
  columns:['mean_phi','peak_MPa','energy_MJ_m3'],audit:[f,react],meta:['force_residual_GPa','nominal_MPa'],
  limit:'母相 200 GPa の二相弾性体です。時間は設定した界面移動度に依存します。',
  theory:'母相と第二相の剛性を秩序変数で補間し、固有ひずみ (0.009, −0.004, 0) を与えます。弾性エネルギーを変分し、剛性差と変態ひずみの両方を駆動力に含めます。',
  feedback:'64 nm 角の Allen–Cahn 方程式を陰的中点法で解き、各試行で節点の力を再平衡化します。二重井戸係数は 80 MJ/m³、勾配係数は 4×10⁻¹⁰ J/m です。',
  check:'一定変位での自由エネルギーの低下と、荷重の符号による組織変化を比較します。'
 },
 'pf-llg':{
  defaultSteps:96,defaultLevel:2,grids:[16,24,32],
  title:'組成変調と磁区形成',
  description:'局所組成によって磁化・交換・異方性を変化させ、反磁場を含む磁気自由エネルギーの微分を組成発展に反映します。',
  preset:'平均 Ni 原子分率',options:['0.36','0.50','0.64'],shapes:seeds,control:field,range:[-200,200,40,5],unit:time,
  exchange:['局所磁気定数','磁気化学ポテンシャル'],
  metrics:[c,ms,'磁気寄与の平均 (μeV)'],maps:['Ni 原子分率',spin],
  columns:['composition_range','mean_mx','magnetic_mu_ueV'],audit:[mean,'拡散時間 (s)',moment],meta:['mean_Ni','diffusion_s','norm_error'],
  limit:'Fe・Ni の端成分を補間したモデル合金です。拡散と磁化には異なる時間尺度を設定しています。',
  theory:'交換・立方異方性・静磁気・ゼーマンエネルギーの組成微分を求めます。正則溶体の Ω は 0.16 eV、温度は 650 K と仮定します。',
  feedback:'0.4 ps の LLG に対して拡散を 0.05 s 進める設定です。共通の中点状態で両式を反復し、格子間の物質流束を対ごとに保存します。',
  check:'平均 Ni 分率と磁化長の保存を確認し、磁場による組成幅の変化を比較します。'
 },
 'dft-llg':{
  title:'Fe の電子状態と磁化回転',
  description:'スピン分極 DFT の波動関数を使い、磁化方向ごとにスピン軌道相互作用を含む固有値問題を解き直します。',
  preset:'スピン軌道相互作用の倍率',options:['0.8','1.0','1.2'],shape:'初期角度の中心',shapes:['0.17 rad','0.68 rad','1.22 rad'],control:field,range:[-200,200,40,5],unit:time,
  exchange:['異方性磁場','平均磁化方向'],
  metrics:['方位エネルギー差 (μeV)',ms,torque],maps:[spin,'有効磁場 Bₓ (mT)'],
  columns:['angular_energy_ueV','mean_mx','transverse_mT'],audit:['飽和磁化 (A/m)','異方性磁場 (mT)',moment,'磁場残差 (T)'],
  meta:['Ms_A_m','anisotropy_mT','norm_error','field_residual_T'],resolution:['70 Ry · 3³ k','120 Ry · 4³ k'],
  limit:'BCC Fe の凍結ポテンシャル近似です。微小な磁気異方性の定量評価にはさらに密な k 点が必要です。',
  theory:'スピン分極 SCF から飽和磁化を求め、d 軌道に射影した SOC 行列を構築します。平均磁化に垂直な二方向で ±0.015 rad 回転し、占有バンド和の中心差分を取ります。',
  feedback:'[100] を基準とします。電荷密度を固定したまま磁化の中点方向で再対角化し、一様な異方性磁場の反復差が 2 μT 以下になるまで LLG 区間を解き直します。',
  check:'k 点と SOC 倍率を変え、方位エネルギー差の符号と数値感度を確認します。局所磁化ごとの完全相対論的 SCF は含みません。'
 },
 'llg-fem':{
  defaultSteps:16,defaultLevel:1,grids:[16,24],
  title:'磁歪と応力誘起磁化回転',
  description:'磁歪による固有ひずみを面内の力学平衡に反映し、局所応力から磁気弾性場を求めます。',
  preset:mat,options:['Ni','Fe','Py · B₁ = B₂ = 0'],shapes:plate,control:strain,range:[-.3,.3,.15,.01],unit:time,
  exchange:['磁歪ひずみ','応力テンソル'],
  metrics:[peak,ms,torque],maps:[spin,vm],columns:['peak_MPa','mean_mx','transverse_mT'],
  audit:[f,react,moment],meta:['force_residual_GPa','nominal_MPa','norm_error'],
  limit:'薄膜の面内変形を扱います。Py は磁歪をゼロにした対照条件です。',
  theory:'立方晶の弾性定数と B₁、B₂ から法線・せん断の固有ひずみを計算し、面内応力と固有ひずみの磁化微分から磁気弾性場を求めます。',
  feedback:'外部磁場 25 mT で磁化を更新し、各中点試行で力学平衡を解き直します。弾性定数と磁気定数は単独のマイクロ磁気ツールと共通です。',
  check:'同じ形状で引張と圧縮を切り替え、Ni・Fe の磁化応答と Py の対照条件を比較します。'
 }
}
export const studies=Object.fromEntries(Object.entries(models).map(([id,p])=>[id,{
  defaultSteps:8,defaultLevel:0,...p,shape:p.shape??initial,defaultMaterial:['dft-pf','dft-llg','pf-fem','pf-llg'].includes(id)?1:0,
  resolution:p.resolution??p.grids.map(n=>n+' × '+n), papers:experiments[id].papers
}]))
