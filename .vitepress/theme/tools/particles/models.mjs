export const mc={
 spin:['磁性・スピン',{
  ferro:'強磁性 Ising',anti:'反強磁性 Ising',ferri:'フェリ磁性',
  xy:'XY モデル',heisenberg:'Heisenberg モデル',glass:'スピングラス（±J）',
  dilute:'希釈磁性体',frustrated:'三角格子の反強磁性'}],
 alloy:['合金・規則化',{
  binary:'二元合金',ternary:'三元合金',order:'規則・不規則変態',
  separate:'相分離',sro:'短範囲規則',boundary:'粒界偏析',surface:'表面偏析'}],
 grain:['結晶組織',{
  normal:'正常粒成長',abnormal:'異常粒成長',recryst:'再結晶',pin:'粒界ピン止め',anisotropy:'粒界異方性',sinter:'焼結・気孔移動'}],
 kinetic:['拡散・反応',{
  walk:'ランダムウォーク',vacancy:'空孔拡散',interstitial:'格子間拡散',couple:'相互拡散',fast:'粒界拡散',adatom:'表面拡散',growth:'薄膜成長',gas:'吸着・脱離'}],
 perc:['パーコレーション',{
  site:'サイト占有',bond:'ボンド連結',disk:'円形粒子',rod:'棒状粒子',plate:'板状粒子断面',pore:'多孔質材料',network:'抵抗ネットワーク'}]
}
export const vector=m=>m==='xy'||m==='heisenberg'
export const thermal=p=>p.mode==='spin'||p.mode==='alloy'
export const is3=p=>['sc','bcc','fcc'].includes(p.lattice)
export function mcDefaults(mode='spin',model=Object.keys(mc[mode][1])[0]){
 const p={mode,model,n:48,h:48,nz:4,steps:2400,seed:42,bc:'periodic',lattice:'square',init:'random',
  temp:2.2,end:1,schedule:'fixed',warm:30,field:0,j:1,j2:0,K:0,moment:.6,prob:.5,method:'metro',
  b:50,cc:20,ab:-1,ac:.4,bcost:-.3,second:0,ensemble:'fixed',chem:0,swap:'global',seg:1.5,
  grains:65,radius:2,volume:4,gain:5,stored:.7,nuclei:6,anis:.6,orient:24,pore:15,
  atoms:80,kelvin:600,barrier:.5,attempt:1e12,spacing:.3,gb:.34,bond:.12,flux:100,desorb:1e4,
  fill:.59,aspect:6,alignment:0,conductance:1,contact:0}
 const base={alloy:{steps:2500,temp:1.1},grain:{n:128,h:128,grains:180,temp:.32,steps:1500,init:'voronoi'},
  kinetic:{steps:100000},perc:{n:96,h:96,steps:3000,bc:'open'}}
 // Long enough to pass equilibration and leave 50 or more effective samples for most seeds.
 const long={steps:20000}
 const presets={
  ferro:long,anti:{j:-1,...long},ferri:{j:-1,...long},frustrated:{j:-1,temp:.5,lattice:'tri'},xy:{temp:.8,...long},heisenberg:{temp:.5,...long},
  glass:{temp:.9,steps:12000},dilute:{prob:.15,temp:1.4,...long},ternary:{b:35},binary:long,order:{temp:.95,...long},separate:{ab:1,temp:.65,swap:'local',...long},
  sro:{temp:1.5,b:30},boundary:{b:12,ab:0,temp:.65},surface:{b:12,ab:0,temp:.65,bc:'open'},
  pin:{radius:1.5,volume:8,steps:3000},recryst:{steps:400,stored:1,nuclei:12},sinter:{temp:.65,init:'voronoi',pore:20,steps:3000},walk:{atoms:1000,steps:3e6},vacancy:{n:128,h:128,atoms:500,steps:3e6},interstitial:{n:128,h:128,atoms:500,steps:3e6},
  fast:{n:96,h:96,atoms:300,kelvin:400,steps:3e6},
  growth:{n:96,h:96,steps:1e6,barrier:.9},adatom:{atoms:400,barrier:.55},couple:{n:96,h:128,steps:600000},gas:{n:128,h:128,flux:2500,steps:60000},
  bond:{fill:.5},network:{fill:.69,n:40,h:40,steps:40},rod:{fill:.35,radius:1},plate:{fill:.48,aspect:4},disk:{fill:.62,radius:3},pore:{fill:.55,radius:3}}
 return Object.assign(p,base[mode],presets[model])
}
export const mcOptions={
 bc:{periodic:'周期境界',open:'自由境界'},
 lattice:{square:'正方格子',tri:'三角格子',honey:'蜂の巣格子',sc:'単純立方',bcc:'BCC',fcc:'FCC'},
 init:{random:'ランダム',aligned:'一方向',alternating:'副格子順',split:'左右分割',voronoi:'等軸粒（Voronoi）',elongated:'伸長粒'},
 schedule:{fixed:'温度一定',ramp:'直線昇温・降温'},
 method:{metro:'Metropolis',bath:'熱浴法',wolff:'Wolff'},
 ensemble:{fixed:'Canonical',semi:'Semi-grand canonical'},swap:{global:'全域交換',local:'隣接交換'}
}
export const mcFields={
 n:['横の格子数',8,192,1],h:['縦の格子数',8,192,1],nz:['奥行きの格子数',3,32,1],seed:['乱数シード',0,4294967295,1],bc:['境界条件'],lattice:['格子構造'],init:['初期状態'],
 temp:['換算温度 kBT',.001,100],end:['終了温度 kBT',.001,100],schedule:['温度履歴'],warm:['平衡化区間 (%)',0,90,1],method:['更新方法'],
 field:['磁場エネルギー h',-10,10],j:['交換相互作用 J₁',-10,10],j2:['第二近接 J₂',-5,5],K:['一軸異方性 K',-10,10],
 moment:['副格子のモーメント比',.01,2],prob:['負の結合の割合',0,1],
 b:['B (%)',1,99],cc:['C (%)',1,98],ab:['ωAB',-10,10],ac:['ωAC',-10,10],bcost:['ωBC',-10,10],second:['第二近接の異種対エネルギー',-10,10],
 ensemble:['アンサンブル'],swap:['交換範囲'],chem:['Δμ (B − A)',-10,10],seg:['偏析エネルギー利得',-10,10],
 grains:['初期結晶粒数',2,1500,1],radius:['半径・半幅（格子）',.5,15],volume:['第二相面積率 (%)',.1,40],gain:['優先粒の移動度比',1,50],
 stored:['蓄積エネルギー',0,10],nuclei:['再結晶核数',1,64,1],anis:['粒界異方性の強さ',0,.95],orient:['方位の種類数',2,360,1],pore:['初期気孔率 (%)',1,60],
 atoms:['移動粒子数',1,20000,1],kelvin:['温度 (K)',100,4000],barrier:['移動障壁 (eV)',.001,3],attempt:['試行周波数 (s⁻¹)',1,1e16],spacing:['格子間隔 (nm)',.01,100],gb:['粒界障壁 (eV)',.001,3],bond:['結合エネルギー (eV)',0,.7],flux:['入射束 (ML/s)',1e-6,1e10],desorb:['脱離速度 (s⁻¹)',1e-6,1e14],
 fill:['目標占有率',0,1],aspect:['アスペクト比',1,30],alignment:['水平への配向度',0,1],conductance:['結合コンダクタンス (S)',1e-10,1e6],contact:['接触抵抗 (Ω)',0,1e10]
}
export function mcControls(p){
 const m=p.model,spin=p.mode==='spin',grain=p.mode==='grain',kin=p.mode==='kinetic',perc=p.mode==='perc'
 const main=[],more=['seed']
 if(thermal(p)){
  main.push('temp','schedule')
  if(p.schedule==='ramp')main.push('end')
  else more.push('warm')
  if(spin){
   main.push('j','field')
   if(m==='ferri')main.push('moment')
   if(['dilute','glass'].includes(m))main.push('prob')
   if(m==='heisenberg')main.push('K')
   if(!vector(m))more.push('method')
   if(m!=='frustrated')main.push('lattice')
  }else{
   main.push('b','ab')
   if(m==='ternary')main.push('cc','ac','bcost')
   if(['boundary','surface'].includes(m))main.push('seg')
   if(m!=='ternary')more.push('ensemble')
   if(p.ensemble==='semi')more.push('chem')
   else more.push('swap')
   main.push('lattice')
  }
  if(is3(p))main.push('nz')
  if(p.lattice==='square')more.push(spin?'j2':'second')
  more.push('init')
  if(m!=='surface')more.push('bc')
 }else if(grain){
  main.push('grains','temp','init',...({pin:['radius','volume'],recryst:['nuclei','stored'],abnormal:['gain'],anisotropy:['anis','orient'],sinter:['pore']}[m]||[]))
  more.push('bc')
 }else if(kin){
  if(m==='gas')main.push('flux','desorb')
  else{
   main.push('kelvin','barrier','attempt','spacing')
   if(!['growth','couple'].includes(m))main.push('atoms')
   if(['growth','adatom'].includes(m))main.push('bond')
   if(m==='growth')main.push('flux')
   if(m==='fast')main.push('gb')
  }
 }else{
  main.push('fill')
  if(['disk','rod','plate','pore'].includes(m))main.push('radius')
  if(['rod','plate'].includes(m))main.push('aspect','alignment')
  if(m==='network')main.push('conductance','contact')
 }
 main.push('n','h','steps')
 return [main,more]
}
export function mcField(p,k){
 if(k==='method'&&p.model!=='ferro')return [mcFields.method[0],['metro','bath']]
 if(k==='init')return ['初期状態',p.mode==='grain'?['voronoi','elongated','random']:['random','alternating','split',...(p.mode==='spin'?['aligned']:[])]]
 if(k==='prob'&&p.model==='dilute')return ['非磁性サイトの割合',0,.95]
 if(k==='steps'&&p.method==='wolff')return ['クラスター更新回数',10,100000,1]
 if(k==='steps')return p.mode==='kinetic'?['イベント数',100,5000000,1]:p.mode==='perc'?['独立試行数',1,10000,1]:['ステップ数 (MCS)',10,p.mode==='grain'?50000:100000,1]
 if(k==='atoms'&&p.model==='vacancy')return ['空孔数',1,20000,1]
 return mcFields[k]
}
