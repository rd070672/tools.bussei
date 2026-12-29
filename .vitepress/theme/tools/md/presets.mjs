import {tables} from './eam.mjs'
// Temperatures in K, lengths in angstrom, mass in u, energies in eV and time in fs.
const fcc=(name,symbol,mass,a,hot)=>({name,species:[symbol],mass,nn:a/Math.SQRT2,structure:'close',models:['eam'],count:256,T:300,hot,dt:1})
export const kb=8.617333262e-5, conversion=.00964853321233, pressureUnits=d=>d===3?160.2176634:16.02176634
export const materials={
 Ar:{name:'Ar（アルゴン）',species:['Ar'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:65,hot:200,dt:5},
 Kr:{name:'Kr（クリプトン）',species:['Kr'],mass:83.798,sigma:3.59,epsilon:173*kb,T:95,hot:290,dt:5},
 Cu:{name:'Cu（銅）',species:['Cu'],mass:63.546,a:3.61,e:.012382,T:300,nanoT:1200,hot:2200,dt:2},
 Ni:{name:'Ni（ニッケル）',species:['Ni'],mass:58.6934,a:3.52,e:.015707,T:400,nanoT:1500,hot:2600,dt:2},
 Fe:{name:'α-Fe（鉄・体心立方）',species:['Fe'],mass:55.845,nn:2.866*Math.sqrt(3)/2,structure:'bcc',models:['fs'],count:250,T:300,hot:2600,dt:1},
 Si:{name:'Si（共有結合・ダイヤモンド構造）',species:['Si'],mass:28.085,nn:5.431*Math.sqrt(3)/4,structure:'diamond',models:['sw','tersoff'],T:300,hot:2200,dt:1},
 C:{name:'C（ダイヤモンド）',species:['C'],mass:12.011,nn:3.567*Math.sqrt(3)/4,structure:'diamond',models:['tersoff'],T:300,hot:3500,dt:.5},
 Ge:{name:'Ge（ゲルマニウム）',species:['Ge'],mass:72.63,nn:5.658*Math.sqrt(3)/4,structure:'diamond',models:['tersoff'],T:300,hot:1800,dt:1},
 SiC:{name:'3C-SiC（炭化ケイ素・閃亜鉛鉱型）',species:['Si','C'],mass:28.085,massB:12.011,nn:4.32106*Math.sqrt(3)/4,structure:'zincblende',models:['tersoff'],T:300,hot:3200,dt:.5},
 SiGe:{name:'SiGe（等原子比・ランダム固溶体）',species:['Si','Ge'],mass:28.085,massB:72.63,nn:5.5445*Math.sqrt(3)/4,structure:'diamond',randomAlloy:true,models:['tersoff'],T:300,hot:2000,dt:1},
 NaCl:{name:'NaCl（イオン結合・岩塩構造）',species:['Na','Cl'],mass:22.98977,massB:35.45,nn:2.82,structure:'rocksalt',models:['tf'],T:300,hot:1400,dt:1},
 KCl:{name:'KCl（塩化カリウム）',species:['K','Cl'],mass:39.0983,massB:35.45,nn:3.146,structure:'rocksalt',models:['tf'],T:300,hot:1400,dt:1},
 MgO:{name:'MgO（酸化マグネシウム）',species:['Mg','O'],mass:24.305,massB:15.999,nn:2.106,structure:'rocksalt',models:['buck','buck17'],count:512,T:300,hot:3500,dt:.5},
 Al:fcc('Al（アルミニウム）','Al',26.98154,4.05,1700),
 Ag:fcc('Ag（銀）','Ag',107.8682,4.09,2000),
 Au:fcc('Au（金）','Au',196.96657,4.08,2200),
 CuNi:{...fcc('CuNi（等原子比）','Cu',63.546,3.57,2400),species:['Cu','Ni'],massB:58.6934,randomAlloy:true},
 NiAl:{name:'NiAl（B2）',species:['Ni','Al'],mass:58.6934,massB:26.98154,nn:2.887*Math.sqrt(3)/2,structure:'bcc',models:['eam'],count:250,T:300,hot:2500,dt:1},
 CuZr:{name:'CuZr（B2）',species:['Cu','Zr'],mass:63.546,massB:91.224,nn:3.26*Math.sqrt(3)/2,structure:'bcc',models:['eam'],count:432,T:300,hot:2200,dt:1},
 SiO2:{name:'SiO₂（理想クリストバライト）',species:['Si','O'],mass:28.085,massB:15.999,ratio:3,nn:7.45*Math.sqrt(3)/8,structure:'silica',models:['bks'],count:648,T:300,hot:4000,dt:.5},
 KA:{name:'A–B（Kob–Andersen 型）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:40,hot:230,dt:5,frac:20,ab:1.5,bb:.5,sab:.8,sbb:.88},
 mix:{name:'A–B（等径・弱い異種結合）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:80,hot:190,dt:5,frac:50,ab:.3,bb:1,sab:1,sbb:1},
 size:{name:'A–B（原子サイズ差）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:65,hot:190,dt:5,frac:35,ab:1.1,bb:.9,sab:.91,sbb:.82}
}
export const potentials={lj:'Lennard-Jones',binary:'二成分 Lennard-Jones',morse:'Morse（モデル）',sc:'Sutton–Chen（金属・古典多体）',
 eam:'EAM（金属・合金）',customEam:'EAM（入力ファイル）',bks:'BKS（SiO₂・DSF 近似）',
 gupta:'Gupta（金属）',fs:'Finnis–Sinclair（鉄）',sw:'Stillinger–Weber（共有結合）',tersoff:'Tersoff（結合次数）',
 tf:'Tosi–Fumi（イオン結合）',buck:'Buckingham（形式電荷 ±2e）',buck17:'Buckingham（部分電荷 ±1.7e）',dpa:'DPA-4.1-Max-OAM-PFT（汎用ML）'}
export const adjustable=key=>['lj','binary','morse'].includes(key)
export const ionic=key=>['tf','buck','buck17','bks'].includes(key)
export const ratio=m=>m.ratio??(m.massB?2:1)
export const countFloor=p=>p.potential==='dpa'?(materials[p.material].structure?8:4):limits.count[1]
export function choices(material,mode='motion',dim=3,input=null){
 const m=materials[material]
 const local=m.models?[...m.models]:m.a?['sc','gupta','morse']:m.frac?['binary','morse']:['lj','morse']
 // Shared URLs encode option indices. Si previously offered SW then DPA.
 if(mode==='motion'&&dim===3&&!m.frac)local.splice(material==='Si'?1:local.length,0,'dpa')
 if(mode==='motion'&&dim===3&&tables[material]){
  if(!local.includes('eam'))local.push('eam')
  if(input)local.push('customEam')
 }
 return local
}
const simple=['Ar','Kr','Cu','Ni'],metals=['Cu','Ni','Ar','Kr'],binary=['KA','size','mix']
export const modes={
 motion:['原子の運動',[...simple,'Si','NaCl',...binary,'Fe','C','Ge','SiC','SiGe','KCl','MgO','Al','Ag','Au','CuNi','NiAl','CuZr','SiO2']],
 strain:['引張・圧縮',metals],
 crack:['き裂進展',metals],
 boundary:['粒界',metals],
 nano:['ナノ粒子',metals],
 film:['薄膜形成',metals],
 friction:['摩擦・摩耗',metals]
}
export const isBulk=mode=>mode==='motion'
export const cycle=p=>isBulk(p.mode)&&p.schedule==='ramp'&&p.ensemble!=='NVE'
export const ensembles=mode=>isBulk(mode)?['NVT','NPT','NVE']:['NVT','NVE']
// Atoms and steps needed to pass the stress peak, keep the boundary joined and grow a sintering neck.
const scales={strain:[600,10000],boundary:[600,4000],nano:[300,15000]}
export function defaults(mode='motion',material=modes[mode][1][0]){
 const m=materials[material],crack=mode==='crack',scale=scales[mode],temp=crack?10:mode==='nano'&&m.nanoT||m.T
 return {mode,material,potential:crack?'morse':choices(material)[0],ensemble:'NVT',
  dim:isBulk(mode)?3:2,count:scale?.[0]??m.count??(m.structure?216:crack?480:isBulk(mode)?256:192),incident:48,
  steps:scale?.[1]??(mode==='film'||crack?5000:['MgO','SiO2'].includes(material)?500:material==='CuZr'?1500:3000),dt:m.dt,seed:42,arrangement:'random',
  initial:temp,target:temp,hot:m.hot,pressure:.0001,tau:40*m.dt,schedule:'constant',
  structure:m.structure??'close',spacing:material==='KA'?.97:1,
  frac:m.frac??0,ab:m.ab??1,bb:m.bb??1,sab:m.sab??1,sbb:m.sbb??1,massRatio:1,
  sigma:m.sigma??(m.nn??m.a/Math.SQRT2)/2**(1/6),epsilon:m.epsilon??(material==='Ni'?.43:.34),
  alpha:crack?9:6,angle:25,strain:crack?.10:.20,loading:'tension',notch:30,cohesion:.45,gripStrength:1,impact:m.a?.5:.025,
  surface:'flat',offsetY:0,velocityY:0,startX:'auto',leftShift:3,peakLayers:2,ridges:2,slide:200,hold:25,cooling:50,shape:'pair',gap:mode==='friction'?null:1.15}
}
export function collisionExample(surface){
 const p=defaults('friction')
 if(surface==='rough')return {...p,surface,peakLayers:3,startX:'manual',leftShift:4,offsetY:-2}
 return {...p,startX:'aligned',slide:0,offsetY:5,velocityY:-100}
}
export function thermals(p,progress){
 if(p.ensemble==='NVE')return []
 if(!cycle(p))return [p.target]
 const ramp=1-(p.cooling+p.hold)/100
 if(progress<ramp)return [p.initial+(p.hot-p.initial)*progress/ramp]
 const down=Math.max(0,(progress-1+p.cooling/100)*100/p.cooling)
 return [p.hot+(p.target-p.hot)*down]
}
export const options={
 arrangement:{random:'ランダム固溶体',layers:'拡散対（x 方向に二層）'},
 schedule:{constant:'一定温度',ramp:'加熱・保持・冷却'},
 structure:{close:'最密配置（2D 三角・3D FCC）',simple:'正方格子・単純立方',bcc:'体心立方（BCC）'},
 startX:{auto:'左から（自動）',aligned:'ずらさない',manual:'左へのずれを指定'},
 loading:{tension:'引張',compression:'圧縮',shear:'せん断'},
 shape:{pair:'2粒子の焼結',single:'単一粒子'},
 dim:{2:'2D',3:'3D'}
}
export const limits={
 arrangement:['元素の配置'],
 initial:['初期温度 (K)',0,5000,1],
 target:['目標温度 (K)',1,5000,1],
 hot:['保持温度 (K)',1,5000,1],
 hold:['保持区間 (%)',0,80,1],cooling:['冷却区間 (%)',5,95,1],
 pressure:['目標圧力 (GPa)',0,20,.0001],
 tau:['温度緩和時間 (fs)',1,10000,1],
 steps:['ステップ数',1,50000,1],dt:['時間刻み (fs)',.05,10,.05],
 seed:['乱数シード',0,4294967295,1],count:['原子数',64,10000,1],
 incident:['入射原子数',1,400,1],notch:['初期切欠き長さ（幅の%）',10,60,1],
 gripStrength:['つかみ部の結合強さ（倍率）',1,3,.05],
 cohesion:['中央面の結合強さ（倍率）',.2,1,.05],
 schedule:['温度履歴'],
 dim:['次元'],structure:['初期格子'],spacing:['原子間隔の倍率',.93,2,.01],
 frac:['B 原子の割合 (%)',1,99,1],massRatio:['質量比 B/A',.25,4,.05],
 ab:['εAB / εAA',.1,2,.05],bb:['εBB / εAA',.2,2,.05],sab:['σAB / σAA',.7,1.05,.01],sbb:['σBB / σAA',.7,1.05,.01],
 sigma:['σAA (Å)',1,6,.01],epsilon:['εAA (eV)',.001,1,.001],alpha:['α r₀',3,9,.1],
 angle:['方位差 (°)',0,90,1],loading:['変形方法'],strain:['最終ひずみ（絶対値）',0,.35,.01],
 impact:['入射エネルギー (eV)',.001,2,.001],
 offsetY:['初期の y ずれ (Å)',-150,150,.01],velocityY:['y 方向の駆動速度 (m/s)',-1000,1000,.1],
 startX:['上側試料の初期位置'],leftShift:['左へのずれ（原子列数）',0,200,1],
 slide:['滑り速度 (m/s)',0,1000,1],
 peakLayers:['凹凸の高低差（原子層）',1,8,1],ridges:['滑り方向の周期数',1,12,1],
 shape:['粒子の配置'],gap:['表面間隔 / 最近接距離',.95,1.8,.05]
}
// Gap is measured along the surface normal in units of the in-plane
// nearest-neighbor distance. A null setting follows the current lattice.
export const layerSpacing=dim=>dim===2?Math.sqrt(.75):Math.SQRT1_2
export const contactGap=p=>p.gap===null?layerSpacing(p.dim):p.gap
export const minimumGap=dim=>.9*layerSpacing(dim)
// Reserve room for the initial state within the trajectory coordinate budget.
export const snapshotStride=(n,steps)=>Math.ceil(steps/Math.min(100,Math.floor(300000/n)-1))
export function controls(p){
 const fixed=materials[p.material].structure
 const special={motion:fixed?[]:['structure'],strain:['loading','strain'],crack:['notch','strain',...(adjustable(p.potential)?['cohesion','gripStrength']:[])],boundary:['angle'],nano:['shape',...(p.shape==='pair'?['gap']:[])],film:['incident','impact'],friction:['slide','gap','startX',...(p.startX==='manual'?['leftShift']:[]),...(p.surface==='rough'?['peakLayers','ridges']:[])]}
 return [...(fixed||['dpa','eam','customEam'].includes(p.potential)?[]:['dim']),'count',...(p.material==='CuNi'&&!p.viewerCell?['arrangement']:[]),'initial',...(p.ensemble==='NVE'?[]:['target',...(isBulk(p.mode)?['schedule']:[]),...(cycle(p)?['hot','hold','cooling']:[])]),
  ...(p.ensemble==='NPT'?['pressure']:[]),...(special[p.mode]||[]),
  ...(materials[p.material].frac?['frac']:[]),'steps','dt','seed','spacing',
  ...(p.ensemble==='NVE'?[]:['tau']),...(adjustable(p.potential)?['sigma','epsilon']:[]),
  ...(p.potential==='morse'?['alpha']:[]),...(materials[p.material].frac?['ab','bb','sab','sbb','massRatio']:[]),
  ...(p.mode==='friction'?['offsetY','velocityY']:[])]
}
export function validate(p){
 if(!modes[p.mode]?.[1].includes(p.material)||!choices(p.material,p.mode,p.dim,p.eamInput).includes(p.potential)||!ensembles(p.mode).includes(p.ensemble))throw Error('材料と計算条件の組み合わせを確認してください。')
 const fixed=materials[p.material].structure
 if(fixed&&(p.dim!==3||p.structure!==fixed))throw Error('材料に対応する3次元の初期格子を選んでください。')
 if(p.count%ratio(materials[p.material]))throw Error(p.material==='SiO2'?'Si と O の比を 1 対 2 に保つため、原子数は3の倍数にしてください。':'組成比を 1 対 1 に保つため、原子数は偶数にしてください。')
 for(const k of controls(p)){
  const contact=k==='gap'&&p.mode==='friction'
  const [label,lo,max,step]=limits[k],v=contact?contactGap(p):p[k]
  const min=contact?minimumGap(p.dim):k==='count'?countFloor(p):lo
  if(options[k]?(!Object.hasOwn(options[k],v)||k==='dim'&&!Number.isInteger(v)):
    !Number.isFinite(v)||v<min||v>max||step===1&&!Number.isInteger(v))throw Error(label+(options[k]?'':' ('+min+' – '+max+')'))
 }
 if(p.mode==='friction'&&!['flat','rough'].includes(p.surface))throw Error('接触面の形状を選択してください。')
 if(p.dim===2&&p.structure==='bcc')throw Error('BCC は3次元で選択してください。')
 if(cycle(p)&&p.cooling+p.hold>100)throw Error('保持と冷却の合計は100%以下にしてください。')
}
