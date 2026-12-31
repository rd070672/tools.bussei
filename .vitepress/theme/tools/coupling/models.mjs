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
  exchange:['界面速度の推定値','界面平均温度'],
  metrics:['界面速度 (m/s)','界面温度 (K)',mass],
  maps:['固相率 φ','温度 (K)'],columns:['velocity_m_s','interface_K','solid_fraction'],
  audit:['結晶秩序の平均',atoms,'熱収支 T − Lφ/Cₚ (K)'],
  meta:['order','atoms','heat_balance_K'],resolution:['2 fs','1 fs'],
  limit:'単一の原子セルで界面を代表させます。固液共存が失われると二界面の速度推定は成立しません。',
  theory:'周期 MD セルの結晶秩序の時間変化から、二つの固液界面を仮定して平均速度を推定します。',
  feedback:'速度を界面移流に使い、潜熱と熱拡散を計算します。区間中点の界面平均温度が MD 設定温度に合うまで反復します。異方性は入力値です。',
  check:'層ごとの結晶秩序から固液共存を確認し、回帰区間に対する速度の感度と熱収支を調べます。'
 },
 'md-fem':{
  defaultSteps:12,
  title:'原子間結合と界面剥離',
  description:'原子層の開口から得た界面反力を二重片持ち梁に戻し、き裂進展と荷重低下を追跡します。',
  preset:mat,options:metal,shapes:['完全結晶','片側切欠き','内部空孔群'],control:'最終端変位 (Å)',range:[.5,5,3,.1],unit:time,
  exchange:['開口と結合力の関係','必要な開口範囲'],
  metrics:['公称引張応力 (GPa)','開口変位 (Å)','面積当たりの仕事 (J/m²)'],
  columns:['traction_GPa','opening_A','work_J_m2'],audit:[atoms,'端変位 (Å)','初期応力 (GPa)'],
  meta:['atoms','extension_A','prestress_GPa'],resolution:['2 fs','1 fs'],
  limit:'三次元 MD の開口と反力を、二重片持ち梁の界面に履歴依存の結合力として渡します。',
  theory:'FCC 原子層を段階的に開き、保持中の平均反力から初期応力を差し引きます。各界面節点が同じ開口曲線を参照します。',
  feedback:'梁の開口が標本範囲を超えると MD 曲線を延長します。除荷には各節点の最大開口履歴を使い、力の平衡後に損傷を確定します。',
  check:'結合力の積分と界面散逸、端部反力と界面合力、原子層の接続とき裂進展を確認します。'
 },
 'dft-pf':{
  title:'混合エネルギーと相分離',
  description:'DFT または NEP89 で混合エネルギーを求め、平均組成や温度を変えて相分離・均一化の過程を組成マップで追跡します。',
  preset:'平均 Ge 原子分率',options:['0.30','0.50','0.70'],shapes:seeds,control:'温度 (K)',range:[300,1200,750,10],unit:'s',
  exchange:['混合エネルギーの近似式','代表組成の範囲'],
  metrics:[mean,c,'化学ポテンシャル幅 (meV)'],maps:['Ge 原子分率','化学ポテンシャル (eV)'],
  columns:['mean_Ge','range_Ge','range_mu_meV'],audit:['低濃度側 Ω (eV)','高濃度側 Ω (eV)',scf],
  meta:['omega_low_eV','omega_high_eV','scf_calls'],resolution:['30 Ry · 2³ k','60 Ry · 3³ k'],
  limit:'二原子セルの統計平均と組成依存の相互作用係数による近似です。',
  theory:'二原子基本胞の Si₂・SiGe・Ge₂ を組成に応じた格子定数で計算し、対の出現確率でエネルギーを平均します。',
  feedback:'混合エネルギーと理想混合エントロピーから組成を更新します。代表組成が新しい区間に入るとセル計算を追加し、同じ時間区間を解き直します。',
  check:'平均組成の保存、混合エネルギーの近似誤差、組成分布と構造因子を確認します。'
 },
 'dft-md':{
  title:'結合振動と空孔移動',
  description:'光学振動や空孔への原子移動に沿った DFT のエネルギーと力で、多原子 MD を補正します。',
  preset:mat,options:['Si','Ge','SiGe'],shape:'初期相対変位 (Å)',shapes:['−0.08','0','+0.08'],control:'初期相対速度 (km/s)',range:[-3,3,1,.1],unit:'fs',
  exchange:['経路に沿う力の補正','集団変位・原子変位'],metrics:[force,gap,'エネルギー変動 (meV)'],
  columns:['force_eV_A','displacement_A','drift_meV'],audit:['速度 (Å/fs)','電子自由エネルギー (eV)',scf],meta:['speed_A_fs','free_eV','scf_calls'],
  resolution:['30 Ry · 2³ k · 2 fs','60 Ry · 3³ k · 1 fs'],
  limit:'光学振動は [111] の集団変位、空孔移動は FCC Al の [110] 経路を補正します。誘導したジャンプから拡散係数は求まりません。',
  theory:'多原子 MD の副格子間変位を [111] に射影し、二原子基本胞で電子温度の異なる二つの状態を計算します。',
  feedback:'一様な光学振動に対する基礎ポテンシャルの寄与を差し引き、補間した DFT の力で補正します。全原子の力を毎ステップ DFT で解く方式ではありません。',
  check:'外部仕事を除いたエネルギー収支を確認し、光学振動では周期、空孔移動では両サイトの占有と固定経路の障壁を調べます。'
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
  theory:'等方伸縮・直交伸縮・せん断のエネルギーから単結晶の弾性応答を求めます。内部座標も格子に従って変形し、独立の緩和は行いません。',
  feedback:'各要素で面外応力をゼロにし、面内の力を釣り合わせます。標本範囲を超えた変形経路では計算点を追加し、同じ荷重を再評価します。',
  check:'孔縁の応力分布、結晶方位ごとの分解せん断応力、電子計算と要素分割の収束を確認します。'
 },
 'pf-fem':{
  defaultSteps:56,defaultLevel:2,grids:[16,24,32],
  title:'変態ひずみと組織発展',
  description:'応力と温度によるバリアント選択を計算し、局所の変態ひずみと応力再分配を追跡します。',
  preset:'第二相のヤング率 (GPa)',options:['150','215','270'],shapes:seeds,control:strain,range:[-.4,.4,.15,.01],unit:'s',
  exchange:['固有ひずみ・弾性定数','弾性駆動力'],
  metrics:['平均秩序変数',peak,'自由エネルギー密度 (MJ/m³)'],maps:['秩序変数',vm],
  columns:['mean_phi','peak_MPa','energy_MJ_m3'],audit:[f,react],meta:['force_residual_GPa','nominal_MPa'],
  limit:'変態ひずみと二つのバリアントをもつ平面応力モデルです。材料別の係数は現象観察用です。',
  theory:'二つの秩序変数から変態ひずみと弾性率を求め、周期境界の平面応力要素で力のつり合いを解きます。',
  feedback:'応力と剛性差を変態の駆動力に反映し、組織を更新するたびに変位を再平衡化します。',
  check:'平均ひずみと温度を固定した区間での自由エネルギーの低下と、負荷方向によるバリアント選択を確認します。'
 },
 'pf-llg':{
  defaultSteps:96,defaultLevel:2,grids:[16,24,32],
  title:'組成変調と磁区形成',
  description:'時効中の相分離と磁区形成を連成し、選択した組織の磁場掃引から磁化反転を解析します。',
  preset:'平均 Ni 原子分率',options:['0.36','0.50','0.64'],shapes:seeds,control:field,range:[-200,200,40,5],unit:time,
  exchange:['組成依存の磁気定数','磁気化学ポテンシャル'],
  metrics:[c,ms,'磁気寄与の平均 (μeV)'],maps:['Ni 原子分率',spin],
  columns:['composition_range','mean_mx','magnetic_mu_ueV'],audit:[mean,'拡散時間 (s)',moment],meta:['mean_Ni','diffusion_s','norm_error'],
  limit:'仮想二元合金の薄膜モデルです。拡散と磁化緩和には独立した時間刻みを使います。',
  theory:'磁化を固定し、磁気自由エネルギーの組成微分を含む化学ポテンシャルで組成を更新します。',
  feedback:'新しい組成で磁気定数を更新し、磁化を有限時間緩和します。拡散と磁化には独立の時間刻みを用います。',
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

// The atomistic MD–MC worker has its own parameters and trajectory format.
export const catalog={...studies,'md-mc':{
  title:'ナノ粒子の表面偏析',
  description:'粒子の形状や温度を変え、表面と内部の組成差や、粒子の中心から表面までの濃度分布を調べます。',
  exchange:['緩和後の原子座標','交換後の元素配置'],
  limit:'清浄な孤立粒子の古典 EAM 計算です。交換回数から実時間の拡散速度は求まりません。',
  check:'元素数の保存と交換エネルギーの収支を確認し、表面組成の初期配置依存性を調べます。'
}}
catalog['mc-pf']={
  title:'磁気自由エネルギーと相分離',description:'二元合金の磁気的な秩序が組成のゆらぎを増幅する条件を調べます。',
  exchange:['磁気化学ポテンシャルの標本','局所組成の範囲'],
  limit:'二次元の有効スピン模型で磁気項を近似し、拡散は相対時間で解きます。',check:'平均組成の保存と自由エネルギーの低下、標本間隔による結果の変化を確認します。'
}
catalog['mc-fem']={
  title:'変態バリアントと応力分布',description:'弾性母材に埋め込んだ領域で、変形の向きが選ばれる過程と応力の再分配を調べます。',
  exchange:['変態方位の分率差','要素のひずみ差'],
  limit:'平面応力の周期セルに、局所ひずみを固定した二状態の平衡応答を適用します。',check:'力の残差と分率差の更新誤差を別々に確認します。'
}
