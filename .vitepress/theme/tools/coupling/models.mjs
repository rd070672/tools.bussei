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
  description:'EAM または NEP89 の原子計算から界面速度を推定し、潜熱による温度変化を戻します。',
  preset:mat,options:metal,shapes:seeds,control:'過冷度 (K)',range:[50,350,150,10],unit:time,
  exchange:['界面速度','界面温度'],
  metrics:['界面速度 (m/s)','界面温度 (K)',mass],
  maps:['固相率 φ','温度 (K)'],columns:['velocity_m_s','interface_K','solid_fraction'],
  audit:['結晶秩序の平均',atoms,'熱収支 T − Lφ/Cₚ (K)'],
  meta:['order','atoms','heat_balance_K'],resolution:['2 fs','1 fs'],
  limit:'標準条件は2,688原子と160×160格子です。単一の原子セルで界面を代表させます。',
  theory:'周期境界の FCC セル中央を加熱し、全体を調温します。近接結合の三つの逆格子成分から結晶秩序 Q を求めます。',
  feedback:'二つの界面を仮定し、結晶秩序の変化から速度を推定します。界面移流と熱拡散を解き、界面温度を反復更新します。',
  check:'乱数と時間刻みを変え、速度のばらつきと熱収支を確認します。異方性は入力値です。平衡融点や界面速度の実験校正は含みません。'
 },
 'md-fem':{
  defaultSteps:12,
  title:'原子間結合と界面剥離',
  description:'原子層の開口から得た界面反力を二重片持ち梁に戻し、き裂進展と荷重低下を追跡します。',
  preset:mat,options:metal,shapes:['完全結晶','片側切欠き','内部空孔群'],control:'最終端変位 (Å)',range:[.5,5,3,.1],unit:time,
  exchange:['界面反力','開口変位'],
  metrics:['公称引張応力 (GPa)','開口変位 (Å)','面積当たりの仕事 (J/m²)'],
  columns:['traction_GPa','opening_A','work_J_m2'],audit:[atoms,'端変位 (Å)','初期応力 (GPa)'],
  meta:['atoms','extension_A','prestress_GPa'],resolution:['2 fs','1 fs'],
  limit:'三次元 MD の開口と反力を、二重片持ち梁の界面に履歴依存の結合力として渡します。',
  theory:'300 K の FCC セルを二本の長さ 1 nm の棒要素で挟みます。上下の把持層に開口を与え、80 fs 区間後半の平均反力から初期応力を差し引きます。',
  feedback:'端変位と開口・棒伸びの和の差を割線法で 0.001 Å 未満にします。各試行で位置と速度を復元し、収束後に応力を開口で台形積分します。',
  check:'結合力の積分と界面散逸、端部反力と界面合力、原子層の接続とき裂進展を確認します。'
 },
 'dft-pf':{
  title:'Si–Ge の組成と相分離',
  description:'DFT または NEP89 で Si–Ge の混合エネルギーを計算し、組成の変化をセル計算に戻します。',
  preset:'平均 Ge 原子分率',options:['0.30','0.50','0.70'],shapes:seeds,control:'温度 (K)',range:[300,1200,750,10],unit:'s',
  exchange:['混合エネルギー','組成範囲'],
  metrics:[mean,c,'化学ポテンシャル幅 (meV)'],maps:['Ge 原子分率','化学ポテンシャル (eV)'],
  columns:['mean_Ge','range_Ge','range_mu_meV'],audit:['低濃度側 Ω (eV)','高濃度側 Ω (eV)',scf],
  meta:['omega_low_eV','omega_high_eV','scf_calls'],resolution:['30 Ry · 2³ k','60 Ry · 3³ k'],
  limit:'二原子セルの統計平均と組成依存の相互作用係数による近似です。',
  theory:'Ge 分率の上下端を 0.1 刻みで外側に丸め、Vegard 則で格子定数を設定します。各端で Ω = 2F(SiGe) − F(Si₂) − F(Ge₂) を求め、端の間を線形補間します。',
  feedback:'Ω(c)c(1−c) と理想混合項を微分し、32 nm 角の無流束場で Cahn–Hilliard 式を解きます。端が変わると未計算の格子定数で SCF を追加します。',
  check:'平均組成の保存、混合エネルギーの近似誤差、組成分布と構造因子を確認します。'
 },
 'dft-md':{
  title:'電子励起と結合振動',
  description:'光学モードの変位から電子状態と力を計算し、NEP89 または Tersoff による熱振動と結び付けます。',
  preset:mat,options:['Si','Ge','SiGe'],shape:'初期相対変位 (Å)',shapes:['−0.08','0','+0.08'],control:'初期相対速度 (km/s)',range:[-3,3,1,.1],unit:'fs',
  exchange:[force,gap],metrics:[force,gap,'エネルギー変動 (meV)'],
  columns:['force_eV_A','displacement_A','drift_meV'],audit:['速度 (Å/fs)','電子自由エネルギー (eV)',scf],meta:['speed_A_fs','free_eV','scf_calls'],
  resolution:['30 Ry · 2³ k · 2 fs','60 Ry · 3³ k · 1 fs'],
  limit:'[111] 光学モードだけを有限電子温度の DFT で補正し、未計算の変位区間で SCF を追加します。',
  theory:'ダイヤモンド型または閃亜鉛鉱型の二原子を [111] 方向に逆向きに変位させ、局所・非局所擬ポテンシャルとイオン間力を評価します。',
  feedback:'相対座標への射影力と換算質量を使い、速度 Verlet 法で次の配置を決めます。電子自由エネルギーと核の運動エネルギーの和を追跡します。',
  check:'電子数、励起の仕事を除いたエネルギー収支、振動周期と変位標本間隔の依存性を確認します。'
 },
 'dft-fem':{
  defaultSteps:16,defaultLevel:2,grids:[16,16,24],solverLevels:[0,1,0],
  title:'結晶異方性と応力集中',
  description:'結晶の変形エネルギーから異方性を求め、孔縁の応力集中とすべり系のせん断応力を解析します。',
  preset:'結晶・ポアソン比',options:['Al · 0.33','Al · 0.29','Si · 0.22'],shapes:plate,control:strain,range:[.1,1,.5,.05],unit:'step',
  exchange:['応力・接線剛性','結晶軸ひずみ'],metrics:['平均体積弾性率 (GPa)',react,peak],maps:[bulk,vm],
  columns:['K_GPa','nominal_MPa','peak_MPa'],audit:['公称ひずみ',f,scf],meta:['strain','force_residual_GPa','scf_calls'],
  resolution:['30 Ry · 4³ k · 16 × 16','50 Ry · 6³ k · 16 × 16','30 Ry · 4³ k · 24 × 24'],
  limit:'立方晶の三つの変形経路を平面応力要素に反映し、必要なひずみ範囲に応じて微視計算を追加します。',
  theory:'格子定数を 1.4% 刻みで変え、自由エネルギーの中心差分から K = V d²F/dV² を計算します。E = 3K(1−2ν) で各セルのヤング率に換算します。',
  feedback:'局所体積ひずみから必要な体積区間を選び、未計算の点で SCF を実行します。剛性の補間と平面応力解析を反復します。',
  check:'孔縁の応力分布、結晶方位ごとの分解せん断応力、電子計算と要素分割の収束を確認します。'
 },
 'pf-fem':{
  defaultSteps:56,defaultLevel:2,grids:[16,24,32],
  title:'変態ひずみと組織発展',
  description:'応力と温度によるバリアント選択を計算し、局所の変態ひずみと応力再分配を追跡します。',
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
  description:'時効中の相分離と磁区形成を連成し、選択した組織の磁場掃引から磁化反転を解析します。',
  preset:'平均 Ni 原子分率',options:['0.36','0.50','0.64'],shapes:seeds,control:field,range:[-200,200,40,5],unit:time,
  exchange:['局所磁気定数','磁気化学ポテンシャル'],
  metrics:[c,ms,'磁気寄与の平均 (μeV)'],maps:['Ni 原子分率',spin],
  columns:['composition_range','mean_mx','magnetic_mu_ueV'],audit:[mean,'拡散時間 (s)',moment],meta:['mean_Ni','diffusion_s','norm_error'],
  limit:'仮想二元合金の薄膜モデルです。拡散と磁化緩和には独立した時間刻みを使います。',
  theory:'交換・立方異方性・静磁気・ゼーマンエネルギーの組成微分を求めます。正則溶体の Ω は 0.16 eV、温度は 650 K と仮定します。',
  feedback:'0.4 ps の LLG に対して拡散を 0.05 s 進める設定です。共通の中点状態で両式を反復し、格子間の物質流束を対ごとに保存します。',
  check:'平均組成と磁化長の保存、自由エネルギーの低下、磁場掃引時の残留トルクを確認します。'
 },
 'dft-llg':{
  title:'交換相互作用と磁区形成',
  description:'スピン分極 DFT から原子間の交換相互作用と飽和磁化を求め、磁気異方性を更新しながら薄膜の磁区形成と磁化反転を計算します。',
  preset:'スピン軌道相互作用の倍率',options:['0.8','1.0','1.2'],shape:'初期角度の中心',shapes:['0.17 rad','0.68 rad','1.22 rad'],control:field,range:[-200,200,40,5],unit:time,
  exchange:['交換剛性と異方性磁場','最大トルク点の磁化方向'],
  metrics:['方位エネルギー差 (μeV)',ms,torque],maps:[spin,'有効磁場 Bₓ (mT)'],
  columns:['angular_energy_ueV','mean_mx','transverse_mT'],audit:['飽和磁化 (A/m)','異方性磁場 (mT)',moment,'磁場残差 (T)'],
  meta:['Ms_A_m','anisotropy_mT','norm_error','field_residual_T'],resolution:['70 Ry · 3³ k','120 Ry · 4³ k'],
  limit:'1 原子の原始胞と凍結ポテンシャルを用います。交換剛性は k 点と近接殻の打ち切りに敏感です。',
  theory:'横スピン応答から J(q) を計算し、逆変換した Jᵢⱼ の距離二乗モーメントを連続体の交換剛性に換算します。',
  feedback:'局所トルクが最大の方位で SOC を再計算し、許容差を超えた場合に異方性を再適合して LLG 区間を再積分します。',
  check:'近接殻ごとの累積交換剛性と未使用方位のエネルギー誤差を確認します。'
 }

}
export const studies=Object.fromEntries(Object.entries(models).map(([id,p])=>[id,{
  defaultSteps:8,defaultLevel:0,...p,shape:p.shape??initial,defaultMaterial:['dft-pf','dft-llg','pf-fem','pf-llg'].includes(id)?1:0,
  resolution:p.resolution??p.grids.map(n=>n+' × '+n), papers:experiments[id].papers
}]))
