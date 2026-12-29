export const modes={elastic:'弾性変形',plastic:'塑性変形',crack:'き裂進展',heat:'熱伝導',em:'電磁場'}
const tensile={length:40,height:20,thickness:1,young:200,nu:.3,neck:30,strain:.05,steps:20}
const presets={
 elastic:tensile,
 plastic:{...tensile,strain:.3,yieldStress:250,hardening:2000},
 crack:{length:60,height:10,thickness:1,young:70,nu:.3,initial:15,opening:.3,gc:.5,steps:40},
 transient:{length:40,height:20,k:50,left:120,right:20,source:20,density:7800,capacity:460,duration:20,steps:40},
 steady:{length:40,height:20,k:50,left:120,right:20,source:20},
 electric:{length:40,height:20,voltage:100,epsilon:5},
 magnetic:{length:40,height:20,current:5,mu:10}
}
export const choices={heat:{transient:'非定常伝熱',steady:'定常伝熱'},em:{electric:'静電場',magnetic:'静磁場'}}
export function defaults(mode='elastic',kind=choices[mode]?Object.keys(choices[mode])[0]:mode){
 const p={mode,kind,n:16,...presets[kind]}
 if(mode==='elastic'||mode==='plastic')p.shape='neck'
 return p
}
export const shaped=p=>p.shape==='circle'||p.shape==='custom'
export const inputs={
 cx:['円孔中心 x (mm)',0,1e6],cy:['円孔中心 y (mm)',0,1e6],radius:['円孔半径 (mm)',.001,5e5],
 length:['長さ (mm)',1,1e6],height:['高さ (mm)',1,1e6],thickness:['板厚 (mm)',.01,1e6],
 young:['ヤング率 (GPa)',.1,1000],nu:['ポアソン比',-.9,.49],neck:['中央の幅減少率 (%)',0,60],
 strain:['最大公称ひずみ (%)',.001,2],steps:['増分数',2,100],
 yieldStress:['初期降伏応力 (MPa)',1,5000],hardening:['等方硬化係数 (MPa)',0,100000],
 initial:['初期き裂長さ (mm)',.01,1e6],opening:['最大開口変位 (mm)',.001,1e5],gc:['臨界エネルギー解放率 (N/mm)',.001,100],
 k:['熱伝導率 (W/m·K)',.01,5000],left:['左端温度 (°C)',-273.15,5000],right:['右端・初期温度 (°C)',-273.15,5000],
 source:['中央の発熱密度 (MW/m³)',0,10000],density:['密度 (kg/m³)',1,30000],capacity:['比熱 (J/kg·K)',1,10000],duration:['終了時刻 (s)',.001,1e13],
 voltage:['左端電位 (V)',-10000,10000],epsilon:['中央の比誘電率',1,10000],current:['左導体の電流密度 (A/mm²)',-1000,1000],mu:['中央の比透磁率',1,10000]
}
export const divisions=[8,16,24,32]
export const keys=p=>Object.keys(presets[p.kind]).filter(k=>k!=='neck'||!shaped(p)).concat(p.shape==='circle'?['cx','cy','radius']:[])
export function validate(p){
 if(p.shape!=null&&(!['elastic','plastic'].includes(p.mode)||!['neck','circle','custom'].includes(p.shape)))throw Error('試験片形状を確認してください。')
 if(!Object.hasOwn(modes,p.mode)||!(choices[p.mode]?Object.hasOwn(choices[p.mode],p.kind):p.kind===p.mode)||!divisions.includes(p.n))throw Error('モデルと分割数を確認してください。')
 for(const key of keys(p)){
  const [,min,max]=inputs[key],v=p[key]
  if(!Number.isFinite(v)||v<min||v>max||key==='steps'&&!Number.isInteger(v))throw Error(inputs[key][0]+'　'+min+' ～ '+max+(key==='steps'?'（整数）':''))
 }
 if(p.length<p.height||p.length>10*p.height)throw Error('長さは高さの1〜10倍にしてください。')
 if(p.mode==='crack'){
  const tip=Math.round(2*p.n*p.initial/p.length)
  if(tip<1||tip>2*p.n-2)throw Error('初期き裂は1分割以上とし、右端まで2分割以上残してください。')
 }
}
export const labels={
 ux:'変位 x (mm)',uy:'変位 y (mm)',mises:'ミーゼス応力 (MPa)',sx:'垂直応力 x (MPa)',sy:'垂直応力 y (MPa)',tau:'せん断応力 xy (MPa)',plastic:'相当塑性ひずみ (%)',
 strain:'公称ひずみ (%)',nominal:'公称応力 (MPa)',load:'荷重 (N)',peak:'最大ミーゼス応力 (MPa)',maxPlastic:'最大相当塑性ひずみ (%)',
 opening:'開口変位 (mm)',crack:'き裂長さ (mm)',release:'次の増分の G (N/mm)',
 temperature:'温度 (°C)',flux:'熱流束 (W/m²)',qx:'熱流束 x (W/m²)',qy:'熱流束 y (W/m²)',time:'時刻 (s)',hot:'最高温度 (°C)',center:'中心温度 (°C)',maxFlux:'最大熱流束 (W/m²)',
 potential:'電位 (V)',electric:'電場強度 (V/m)',ex:'電場 x (V/m)',ey:'電場 y (V/m)',maxE:'最大電場強度 (V/m)',centerV:'中心電位 (V)',
 vector:'磁気ベクトルポテンシャル Az (T·m)',magnetic:'磁束密度 (T)',bx:'磁束密度 x (T)',by:'磁束密度 y (T)',maxB:'最大磁束密度 (T)',current:'片側電流 (A)'
}
export const histories={
 elastic:['strain','nominal','load','peak'],plastic:['strain','nominal','maxPlastic','load','peak'],
 crack:['opening','crack','load','peak'],transient:['time','center','hot','maxFlux']
}
export function region(p,g,{i,j}){
 const x=(i+.5)/g.nx,y=(j+.5)/g.ny
 if(Math.abs(y-.5)>.25)return 0
 if(Math.abs(x-.5)<.125)return 1
 if(p.kind==='magnetic'&&Math.abs(x-.25)<.0625)return 2
 if(p.kind==='magnetic'&&Math.abs(x-.75)<.0625)return 3
 return 0
}
