import {extended} from './phase-extensions.mjs'

export const hints={
 oxidation:'φ = 1 が酸化物、0 が金属です。表面の核から酸化が進む様子を、体積比 R = 1 と 1.3 で比較できます。',
 grain:'粒界が移動し、小さな粒が消える過程を観察します。単一円形粒では半径の2乗の変化を調べられます。',
 recrystal:'蓄積エネルギーの低い新粒（カラー）が加工組織（灰色）を置き換えます。E を 0 にした結果と比較してください。',
 spinodal:'均一な母相に微小な濃度揺らぎを与えます。平均濃度を保ちながら濃度の標準偏差がどう変わるか調べます。',
 precip:'大きさの違う粒子を配置します。小さな粒子が溶け、大きな粒子が成長する条件を探してください。',
 martensite:'正負の変態ひずみが二つのバリアントに対応します。周期緩和の有無で帯の向きを比較してください。',
 order:'η の正負は逆位相の規則領域、0 は不規則状態です。4次式で a の符号を変え、規則化の有無を比較します。',
 crack:'左端に切欠きを置き、上下端に逆向きの面外変位を与えます。損傷度が 1 に近い部分がき裂です。',
 corrosion:'上側が電解液、下側が金属です。溶解の駆動力と拡散移動度を変え、界面の後退と金属濃度を比較します。'
}
export const labels={
 meanT:'平均温度 (K)',peakT:'最高温度 (K)',meanDrive:'平均化学駆動力 (kJ/mol)',gasG:'平均温度での ΔG (kJ/mol)',
 storedMean:'平均蓄積エネルギー',positive:'正のバリアント面積率 (%)',scheduleT:'設定温度 (K)',landau:'2次の係数 a',
 oxide:'酸化物面積率 (%)',inventory:'平均全酸素量',expansion:'平均自由体積膨張率 (%)',pressure:'平均拘束圧力',
 particles:'析出粒子数',largestArea:'最大粒子の面積（格子数）',
 grains:'残存粒数',diameter:'平均円相当径 D',diameter2:'平均径の2乗 D²',
 recrystallized:'再結晶面積率 (%)',radius2:'円形粒の R²',
 energy:'平均自由エネルギー',elasticEnergy:'平均弾性エネルギー',
 mean:'平均濃度',deviation:'濃度の標準偏差',rich:'高濃度域の面積率 (%)',
 amplitude:'平均絶対値 ⟨∣η∣⟩',meanEta:'平均値 ⟨η⟩',
 tip:'き裂先端 x（d ≥ 0.8）',strain:'負荷ひずみ',damage:'平均損傷度',
 loss:'金属の減少率 (%)',depth:'最大侵食深さ'
}
export function maps(p){
 if(p.mode==='oxidation'){
  const list=[['oxide','酸化物相 φ',0,1]]
  if(p.useOxygen)list.push(['oxygen','可動酸素濃度 c',0,Math.max(1,p.oxygen)])
  if(p.useExpansion)list.push(['expansion','自由体積膨張率 (%)',Math.min(0,100*(p.pbr-1)),Math.max(0,100*(p.pbr-1))],['pressure','拘束圧力（圧縮正）'])
  if(extended(p))list.push(['temperature_K','温度 (K)'],['drive_kJ_mol','化学駆動力 (kJ/mol)'])
  return list
 }
 if(p.layout)return [['id','粒番号'],['boundary','粒界指標',0,1],['diameter','円相当径',0,.5*p.n],...(p.mode==='recrystal'&&extended(p)?[['stored','蓄積エネルギー密度']]:[])]
 if(p.mode==='crack')return [['damage','損傷度 d',0,1],['displacement','面外変位 u',p.useStrain?-p.load*p.n/2:0,p.useStrain?p.load*p.n/2:0],['elastic','弾性エネルギー密度'],...(extended(p)?[['toughness','破壊靱性 Gc']]:[])]
 if(p.mode==='corrosion')return [['metal','金属相 φ',0,1],['concentration','金属濃度 c',0,1],['mu','化学ポテンシャル μ']]
 const result=p.a!=null?[['eta',p.mode==='order'?'規則度 η':'変態ひずみ η',-1.25,1.25],['derivative','δF/δη']]:
  [['concentration','濃度 c',0,1],['mu','μₓ = δF/δx']]
 if(p.mode==='precip')result.push(['deltaC','初期からの濃度変化 Δc',-.7,.7])
 if(p.elastic!=='off')result.push(['elasticDerivative','δFₑₗ/δq'])
 if(extended(p)&&['spinodal','precip'].includes(p.mode))result.push(['localMobility','局所移動度 M'])
 return result
}

const colors=['#142344','#196e9e','#64d1c4','#f9e888','#d35135']
const difference=['#193572','#3484c5','#f5f6fa','#ea6b46','#a01532']
export const ramp=key=>'linear-gradient(90deg,'+(key==='deltaC'?difference:colors).join(',')+')'
const paletteFor=colors=>Array.from({length:257},(_,i)=>{
 const x=i/64,k=Math.min(3,Math.floor(x))
 return [1,3,5].map(j=>parseInt(colors[k].slice(j,j+2),16)*(1-x+k)+parseInt(colors[k+1].slice(j,j+2),16)*(x-k))
})
const standard=paletteFor(colors),changes=paletteFor(difference)
function grainColor(v,p){
 if(!v)return [18,22,29]
 if(p.mode==='recrystal'&&v<=p.count)return Array(3).fill(80+v*31%100)
 return [0,1,2].map(k=>151+88*Math.cos(2*Math.PI*(v*.618034+k/3)))
}
export function paint(canvas,p,frame,index,range){
 const {n}=p,[lo,hi]=range
 canvas.width=canvas.height=n
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(n,n)
 const ids=!!p.layout&&!index
 const palette=p.mode==='precip'&&index===2?changes:standard
 const colors=ids&&frame.areas.map((_,id)=>grainColor(id,p))
 frame.fields[index].forEach((v,i)=>{
  const rgb=ids?colors[v]:palette[Math.round(Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*256)]
  const f=ids?Math.max(.28,1-frame.fields[1][i]*1.4):1
  for(let k=0;k<3;k++)image.data[4*i+k]=rgb[k]*f
  image.data[4*i+3]=255
 })
 ctx.putImageData(image,0,0)
}
