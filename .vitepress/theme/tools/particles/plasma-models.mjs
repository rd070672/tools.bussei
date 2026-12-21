export const plasma={
 orbit:['荷電粒子運動',{
  gyro:'サイクロトロン運動',drift:'E × B ドリフト',helix:'らせん軌道',accel:'平行電場による加速'}],
 pic:['プラズマ振動・不安定性',{
  cold:'冷たい電子の振動',two:'二流不安定性（対向ビーム）',landau:'ランダウ減衰',beam:'電子ビーム・プラズマ'}],
 sheath:['シース',{
  bias:'負バイアス電極',floating:'浮遊電位',debye:'デバイ遮蔽（微小電位）'}],
 impact:['イオン入射・衝突',{
  charge:'電荷交換衝突',free:'無衝突入射',thermal:'熱速度を持つイオン'}]
}
export const species={electron:'e⁻',H:'H⁺',He:'He⁺',Ar:'Ar⁺',Xe:'Xe⁺',N:'N₂⁺',custom:'任意の1価イオン'}
export const mass={H:1.008,He:4.0026,Ar:39.948,Xe:131.293,N:28.014}
export function plasmaDefaults(mode='orbit',model=Object.keys(plasma[mode][1])[0]){
 const a={mode,model,seed:42,species:mode==='orbit'?'electron':'Ar',amu:40,energy:5,pitch:90,phase:0,bz:10,ex:0,ez:0,cycles:5,res:100,
  density:1e16,te:3,cells:96,length:32,particles:6144,drift:3,beam:10,perturb:.025,dt:.06,steps:1400,k:1,
  voltage:80,mach:1.05,edge:.01,n:320,gasTemp:300,pressure:3,cross:5,ti:.08,ions:6000}
 return Object.assign(a,{drift:{ex:1800},helix:{pitch:55},accel:{ez:300,pitch:70},cold:{steps:700},two:{dt:.032,steps:1900,drift:3,length:32,k:1},landau:{length:4*Math.PI,perturb:.12,particles:16384,dt:.02,steps:1300},beam:{dt:.028,steps:1800,length:30,drift:4.5,k:1},debye:{voltage:.1},thermal:{ti:.5}}[model])
}
export const plasmaFields={
 species:['粒子種'],amu:['イオン質量 (u)',1,300],seed:['乱数シード',0,4294967295,1],
 energy:['初期エネルギー (eV)',.001,1000],pitch:['磁場との角度 (°)',0,180],phase:['初期位相 (°)',-360,360],bz:['Bz (mT)',.001,5000],ex:['Ex (V/m)',-1e7,1e7],ez:['Ez (V/m)',-1e7,1e7],cycles:['旋回周期数',1,100,1],res:['1周期の分割数',30,600,1],
 density:['電子密度 (m⁻³)',1e8,1e23],te:['電子温度 (eV)',.01,500],
 cells:['空間分割数',32,512,1],length:['領域長 / λD',3,256],particles:['電子超粒子数',256,65536,1],
 drift:['ビーム速度 / vₜ',.1,15],beam:['ビーム割合 (%)',1,50],
 perturb:['初期変位 kΔx',.0001,.5],dt:['ωₚₑ Δt',.002,.4],steps:['ステップ数',100,12000,1],k:['波のモード番号',1,12,1],
 voltage:['負バイアスの大きさ (V)',.001,5000],mach:['流入マッハ数',1,5],
 edge:['端部電場 eEλD / kBTₑ',.001,.3],n:['積分分割数',64,2048,1],
 gasTemp:['ガス温度 (K)',50,3000],pressure:['ガス圧力 (Pa)',.001,1e4],cross:['電荷交換断面積 (10⁻¹⁹ m²)',.001,100],
 ti:['イオン温度 (eV)',.0001,30],ions:['入射イオン試行数',100,150000,1]
}
export function plasmaControls(p){
 const ion=['species',...(p.species==='custom'?['amu']:[])]
 if(p.mode==='orbit')return [[...ion,'energy','pitch','bz','ex','ez','cycles','res'],['phase']]
 const base=['density','te']
 if(p.mode==='pic')return [[...base,'particles','cells','length',...(['two','beam'].includes(p.model)?['drift']:[]),...(p.model==='beam'?['beam']:[]),'steps','dt'],['perturb','k','seed']]
 if(p.model==='debye')return [[...base,'voltage','n'],[]]
 const main=[...ion,...base,...(p.model==='floating'?[]:['voltage']),'mach']
 if(p.mode==='sheath')return [main,['edge','n']]
 if(p.model==='charge')main.push('pressure','cross','gasTemp')
 if(p.model!=='free')main.push('ti')
 return [[...main,'ions'],['edge','n','seed']]
}
export function checkPlasma(p){
 if(!Object.hasOwn(plasma,p.mode)||!Object.hasOwn(plasma[p.mode][1],p.model))throw Error('Invalid model')
 for(const k of plasmaControls(p).flat()){
  const [label,a,b,s]=plasmaFields[k],v=p[k]
  if(k==='species'?!Object.hasOwn(species,v)||p.mode!=='orbit'&&v==='electron':!Number.isFinite(v)||v<a||v>b||s===1&&!Number.isInteger(v))throw Error(label+' ('+a+' – '+b+')')
 }
 if(p.model==='debye'&&p.voltage>=p.te)throw Error('線形遮蔽では電圧 (V) を電子温度 (eV) より小さくしてください。')
 if(p.mode==='pic'&&p.particles<p.cells*4)throw Error('1セルあたり4粒子以上にしてください。')
 if(p.mode==='pic'&&p.model==='two'&&p.particles%2)throw Error('対向ビームには偶数の粒子を指定してください。')
}
