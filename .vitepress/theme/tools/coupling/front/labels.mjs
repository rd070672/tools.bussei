export const atomFields={
 q:['結晶秩序 Q',''],
 U:['原子ポテンシャル','eV'],
 disp:['調温後からの変位','Å'],
 cn:['配位数',''],
 speed:['速さ','km/s'],
 F:['力の大きさ','eV/Å']
}
export const pfFields={
 phi:['固相率 φ',''],
 difference:['初期状態からの固相率変化',''],
 T:['温度 T','K'],
 under:['局所過冷度','K'],
 front:['界面分布 4φ(1−φ)',''],
 slope:['固相率の勾配強度','nm⁻¹'],
 gradient:['温度勾配の大きさ','K/nm'],
 delta:['固相率の時間変化','ps⁻¹'],
 source:['潜熱による昇温速度','K/ps'],
 velocity:['界面重み付き移流速度','m/s']
}
export const layers=[
 ['層内の原子数',''],['層平均の結晶秩序',''],
 ['層内の運動温度','K'],['層平均ポテンシャル','eV'],
 ['層平均配位数',''],['動径分布関数 g(r)','']
]
export const measures={
 mdShift:['MD 一界面の推定移動量','nm'],
 pfShift:['PF 平均法線移動量','nm'],
 speed:['界面速度・回帰値','m/s'],
 raw:['界面速度・区間差分','m/s'],
 scatter:['回帰傾きの標準誤差','m/s'],
 Q:['平均結晶秩序',''],
 mdT:['MD 運動温度','K'],
 target:['MD 設定温度','K'],
 msd:['平均二乗変位','Å²'],
 cn:['平均配位数',''],
 pressure:['ビリアル圧力','GPa'],
 potential:['ポテンシャルエネルギー','eV/atom'],
 kinetic:['運動エネルギー','eV/atom'],
 total:['原子系の全エネルギー','eV/atom'],
 solid:['平均固相率',''],
 interfaceT:['PF 界面温度','K'],
 meanT:['平均温度','K'],
 maxT:['最高温度','K'],
 minT:['最低温度','K'],
 area:['固相面積','nm²'],
 length:['界面長の推定値','nm'],
 equivalent:['面積等価半径','nm'],
 exchange:['外周からの正味受熱量 / 熱容量','K'],
 drift:['熱収支のずれ','K'],
 residual:['温度残差','K'],
 iterations:['反復回数',''],
 sub:['PF 分割数','']
}
export const errors={
 thermalFit:'固液の分離やエネルギー差を確認できません。温度・格子膨張率を見直すか、熱源係数を指定してください。',
 rate:'補正間隔と時間刻みの積を 10 fs 以下にしてください。',
 bad:'材料・初期構造・境界条件を確認してください。',
 box:'最短辺が EAM、近接判定、動径分布の各カットオフの2倍を超えるようにしてください。',
 sampling:'保存間隔は連成ステップ数以下、速度再調整間隔は区間の MD ステップ数以下にしてください。',
 temperature:'温度の下限は 50 K です。温度勾配・冷却速度と過冷度を確認してください。',
 memory:'原子数は65,536以下、推定メモリは768 MiB以下、保存分布は350 MiB以下にしてください。保存間隔を広げると容量を減らせます。',
 order:'固相側の秩序基準を液相側より大きくしてください。',
 widthRange:'界面幅 W は格子幅の1.5倍以上、領域幅の1/4以下にしてください。',
 nucleus:'短半径を格子幅以上にし、長半径を領域の半幅未満にしてください。',
 waveRange:'界面振幅を領域の半幅以下にしてください。',
 packing:'核が収まりません。半径または個数を減らしてください。',
 subdivision:'PF の必要分割数が大きすぎます。時間比または拡散率を下げてください。',
 interface:'界面が消失したか温度が範囲外です。最後に確定した状態まで表示します。',
 iteration:'界面温度が収束しません。PF 時間比を下げるか、最大反復回数を増やしてください。',
 numeric:'原子計算が不安定です。格子定数・加熱温度・時間刻みを確認してください。',
 file:'ファイル形式・材料と入力条件を確認してください。',
 load:'計算例を読み込めませんでした。現在の条件で計算を実行できます。',
 eam:'EAM 表を読み込めません。元素と係数ファイルを確認してください。'
}
export function measured(s,k,window){
  if(k==='scatter'&&Math.min(s.index,window)<2)return null
  if((k==='speed'||k==='raw')&&!s.index)return null
  return s[k]
}
export const fmt=v=>!Number.isFinite(v)?'—':v!==0&&(Math.abs(v)<.001||Math.abs(v)>1e5)?v.toExponential(2):Number(v.toPrecision(5)).toString()
