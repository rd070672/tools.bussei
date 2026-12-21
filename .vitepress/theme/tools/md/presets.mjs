// Temperatures in K, lengths in angstrom, mass in u, energies in eV and time in fs.
export const kb=8.617333262e-5, conversion=.00964853321233, pressureUnits=d=>d===3?160.2176634:16.02176634
export const materials={
 Ar:{name:'Ar（アルゴン）',species:['Ar'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:65,hot:200,dt:5},
 Kr:{name:'Kr（クリプトン）',species:['Kr'],mass:83.798,sigma:3.59,epsilon:173*kb,T:95,hot:290,dt:5},
 Cu:{name:'Cu（銅）',species:['Cu'],mass:63.546,a:3.61,e:.012382,T:300,hot:2200,dt:2},
 Ni:{name:'Ni（ニッケル）',species:['Ni'],mass:58.6934,a:3.52,e:.015707,T:400,hot:2600,dt:2},
 KA:{name:'A–B（Kob–Andersen 型）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:40,hot:230,dt:5,frac:20,ab:1.5,bb:.5,sab:.8,sbb:.88},
 mix:{name:'A–B（等径・弱い異種結合）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:80,hot:190,dt:5,frac:50,ab:.3,bb:1,sab:1,sbb:1},
 size:{name:'A–B（原子サイズ差）',species:['A','B'],mass:39.948,sigma:3.405,epsilon:119.8*kb,T:65,hot:190,dt:5,frac:35,ab:1.1,bb:.9,sab:.91,sbb:.82}
}
export const potentials={lj:'Lennard-Jones',binary:'二成分 Lennard-Jones',morse:'Morse（モデル）',sc:'Sutton–Chen（多体）'}
export function choices(material){
 const m=materials[material]
 return m.a?['sc','morse']:m.frac?['binary','morse']:['lj','morse']
}
const simple=['Ar','Kr','Cu','Ni'],metals=['Cu','Ni','Ar','Kr'],binary=['KA','size','mix']
export const modes={
 motion:['原子の運動',[...simple,'KA']],
 melt:['融解・凝固',simple],
 diffusion:['拡散',[...simple,'KA','size']],
 glass:['アモルファス形成',binary],
 strain:['引張・圧縮',metals],
 defect:['結晶欠陥',metals],
 boundary:['粒界',metals],
 separation:['相分離',['mix','size','KA']],
 nano:['ナノ粒子',metals],
 film:['薄膜形成',metals],
 heat:['熱伝導',metals],
 friction:['摩擦・摩耗',metals]
}
export const isBulk=mode=>['motion','melt','diffusion','glass','defect','separation'].includes(mode)
export const cycle=mode=>['melt','glass'].includes(mode)
export function ensembles(mode){
 if(mode==='heat')return ['baths']
 if(isBulk(mode))return ['NVT','NPT','NVE']
 return ['NVT','NVE']
}
export function defaults(mode='motion',material=modes[mode][1][0]){
 const m=materials[material],hot=mode==='melt'?Math.round(m.hot*1.35):m.hot
 const fluid=['diffusion','separation'].includes(mode),temp=fluid?(mode==='separation'?m.T:Math.round(hot*.84)):m.T
 return {mode,material,potential:choices(material)[0],ensemble:ensembles(mode)[0],
  dim:['boundary','film','heat','friction','strain','nano'].includes(mode)?2:3,
  size:4,steps:cycle(mode)?3000:mode==='film'||mode==='heat'?1800:1000,dt:m.dt,seed:42,
  initial:mode==='glass'?hot:temp,target:temp,hot,pressure:.0001,tau:40*m.dt,
  structure:'close',spacing:material==='KA'?.97:fluid?1.11:mode==='melt'?1.025:1,
  frac:m.frac??0,ab:m.ab??1,bb:m.bb??1,sab:m.sab??1,sbb:m.sbb??1,massRatio:1,
  sigma:m.sigma??m.a/Math.SQRT2/2**(1/6),epsilon:m.epsilon??(material==='Ni'?.43:.34),
  alpha:6,angle:25,strain:.12,loading:'tension',vacancies:1,impact:m.a?.5:.025,
  slide:200,gradient:Math.round(m.T*.7),hold:25,cooling:50,shape:'pair',gap:1.15}
}
export function thermals(p,progress){
 if(p.mode==='heat')return [p.target+p.gradient/2,p.target-p.gradient/2]
 if(p.ensemble==='NVE')return []
 if(!cycle(p.mode))return [p.target]
 const ramp=1-(p.cooling+p.hold)/100
 if(progress<ramp)return [p.initial+(p.hot-p.initial)*progress/ramp]
 const down=Math.max(0,(progress-1+p.cooling/100)*100/p.cooling)
 return [p.hot+(p.target-p.hot)*down]
}
export const options={
 structure:{close:'最密配置（2D 三角・3D FCC）',simple:'正方格子・単純立方',bcc:'体心立方（BCC）'},
 loading:{tension:'引張',compression:'圧縮',shear:'せん断'},
 shape:{pair:'2粒子の焼結',single:'単一粒子'},
 dim:{2:'2D',3:'3D'}
}
export const limits={
 initial:['初期温度 (K)',0,5000,1],
 target:['目標温度 (K)',1,5000,1],
 hot:['保持温度 (K)',1,5000,1],
 hold:['保持区間 (%)',0,80,1],cooling:['冷却区間 (%)',5,95,1],
 pressure:['目標圧力 (GPa)',0,20,.0001],
 tau:['温度緩和時間 (fs)',1,10000,1],
 steps:['ステップ数',1,20000,1],dt:['時間刻み (fs)',.05,10,.05],
 seed:['乱数シード',0,4294967295,1],size:['セルの反復数',4,6,1],
 dim:['次元'],structure:['初期格子'],spacing:['原子間隔の倍率',.93,2,.01],
 frac:['B 原子の割合 (%)',1,99,1],massRatio:['質量比 B/A',.25,4,.05],
 ab:['εAB / εAA',.1,2,.05],bb:['εBB / εAA',.2,2,.05],sab:['σAB / σAA',.7,1.05,.01],sbb:['σBB / σAA',.7,1.05,.01],
 sigma:['σAA (Å)',1,6,.01],epsilon:['εAA (eV)',.001,1,.001],alpha:['α r₀',3,9,.1],
 angle:['方位差 (°)',0,90,1],loading:['変形方法'],strain:['最終ひずみ（絶対値）',0,.35,.01],
 vacancies:['空孔数',0,10,1],impact:['入射エネルギー (eV)',.001,2,.001],
 slide:['滑り速度 (m/s)',0,1000,1],gradient:['両端の温度差 (K)',0,4000,1],
 shape:['粒子の配置'],gap:['表面間隔 / 最近接距離',.95,1.8,.05]
}
export function controls(p){
 const special={motion:['structure'],diffusion:['vacancies'],defect:['vacancies'],strain:['loading','strain'],boundary:['angle'],nano:['shape',...(p.shape==='pair'?['gap']:[])],film:['impact'],friction:['slide','gap'],heat:['gradient']}
 return ['dim','initial',...(p.ensemble==='NVE'?[]:['target',...(cycle(p.mode)?['hot','hold','cooling']:[])]),
  ...(p.ensemble==='NPT'?['pressure']:[]),...(special[p.mode]||[]),
  ...(materials[p.material].frac?['frac']:[]),'steps','dt','size','seed','spacing',
  ...(p.ensemble==='NVE'?[]:['tau']),...(p.potential==='sc'?[]:['sigma','epsilon']),
  ...(p.potential==='morse'?['alpha']:[]),...(materials[p.material].frac?['ab','bb','sab','sbb','massRatio']:[])]
}
export function validate(p){
 if(!modes[p.mode]?.[1].includes(p.material)||!choices(p.material).includes(p.potential)||!ensembles(p.mode).includes(p.ensemble))throw Error('材料と計算条件の組み合わせを確認してください。')
 for(const k of controls(p)){
  const [label,min,max,step]=limits[k],v=p[k]
  if(options[k]?(!Object.hasOwn(options[k],v)||k==='dim'&&!Number.isInteger(v)):
    !Number.isFinite(v)||v<min||v>max||step===1&&!Number.isInteger(v))throw Error(label+(options[k]?'':' ('+min+' – '+max+')'))
 }
 if(p.dim===2&&p.structure==='bcc')throw Error('BCC は3次元で選択してください。')
 if(cycle(p.mode)&&p.ensemble!=='NVE'&&p.cooling+p.hold>100)throw Error('保持と冷却の合計は100%以下にしてください。')
 if(p.mode==='heat'&&p.target<=p.gradient/2)throw Error('低温側が 0 K を超えるように設定してください。')
}
