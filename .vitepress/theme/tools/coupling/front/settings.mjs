import {validRate} from '../multirate.mjs'
import {tables} from '../../md/eam.mjs'
import {materials} from '../../md/presets.mjs'

export const metals=['Ni','Cu','Al']
export const geometries=['単一核','多核','平坦界面','波状界面']
export const groups=[
 ['材料と寸法',[
  ['nx','MD 単位胞数 X','',4,24,7],
  ['ny','MD 単位胞数 Y','',4,24,6],
  ['nz','MD 単位胞数 Z','',6,64,16],
  ['n','PF 一辺の格子数','',32,512,128],
  ['length','PF 一辺の長さ','nm',5,1000,48],
  ['mass','原子質量','u',1,300,58.6934],
  ['lattice','基準格子定数','Å',2,7,3.52],
  ['dilation','格子膨張率','%',-5,15,2.4],
  ['tm','基準融点','K',300,4000,1728],
  ['under','過冷度','K',-500,2000,480],
  ['latent','潜熱係数 L/Cₚ','K',0,2000,510],
  ['seed','乱数シード','',1,2147483647,17]
 ]],
 ['原子運動と融解',[
  ['dt','MD 時間刻み','fs',.1,3,2],
  ['hotFraction','中央加熱層の割合','%',10,85,50],
  ['heatRatio','加熱温度 / 融点','',1,4,2.35],
  ['heatSteps','局所加熱ステップ','',0,20000,250],
  ['relaxSteps','全体調温ステップ','',0,20000,60],
  ['thermostat','速度再調整間隔','step',1,100,5],
  ['neighbor','近接判定半径 / 格子定数','',.72,1.5,.87],
  ['qLow','液相側の秩序基準','',-1,1,.14],
  ['qHigh','固相側の秩序基準','',-1,1,.64],
  ['bins','Z 方向の層数','',4,128,32],
  ['rdfBins','動径分布の分割数','',16,300,96],
  ['rdfMax','動径分布の上限','Å',2,30,6]
 ]],
 ['核と界面',[
  ['x','中心 X','%',0,100,50],
  ['y','中心 Y','%',0,100,50,'round'],
  ['radius','初期半径','nm',.2,400,8,'round'],
  ['aspect','短径 / 長径','',.1,1,1,'round'],
  ['count','核の数','',2,100,7,'many'],
  ['wave','界面振幅','nm',0,200,2,'wave'],
  ['cycles','界面の波数','',1,32,3,'wave'],
  ['width','界面幅パラメータ W','nm',.05,50,1.2],
  ['angle','結晶方位','°',-180,180,15],
  ['symmetry','回転対称数','',1,12,4],
  ['anisotropy','速度異方性','',0,.95,.16],
  ['mobility','界面緩和係数','nm²/ps',0,10,.05]
 ]],
 ['温度と境界',[
  ['diffusivity','熱拡散率','nm²/ps',0,200,2],
  ['gradX','初期温度勾配 X','K/nm',-100,100,0],
  ['gradY','初期温度勾配 Y','K/nm',-100,100,0],
  ['bath','外周の温度','K',50,4500,1450,'bath'],
  ['cooling','外周の冷却速度','K/ps',-50,100,0,'bath']
 ]],
 ['連成と精度',[
  ['steps','連成ステップ数','',1,5000,40],
  ['block','各区間の MD ステップ','',2,2000,40],
  ['ratio','PF 時間 / MD 時間','',.1,100,12],
  ['window','速度回帰の区間数','',1,100,6],
  ['sub','PF 最小分割数','',1,4096,12],
  ['safety','安定限界に対する比率','',.1,.95,.8],
  ['tolerance','界面温度の許容差','K',.001,20,.25],
  ['maxIter','最大反復回数','',1,100,16],
  ['stride','分布の保存間隔','step',1,5000,1]
 ]]
]
export const integers=new Set('nx ny nz n seed heatSteps relaxSteps thermostat bins rdfBins count cycles symmetry steps block window sub maxIter stride'.split(' '))
export const all=groups.flatMap(g=>g[1])
export const enabled=(p,kind)=>!kind||({round:p.shape<2,many:p.shape===1,wave:p.shape===3,bath:p.boundary===2})[kind]
export const boundaries=['断熱','周期境界','外周温度指定']
export function material(name) {
  const m=materials[name], i=metals.indexOf(name)
  return {metal:name,mass:m.mass,lattice:m.a??Number((m.nn*Math.SQRT2).toFixed(4)),
    tm:[1728,1358,933][i],latent:[510,440,390][i],bath:[1450,1080,650][i]}
}
export function defaults(name='Ni') {
  return {...Object.fromEntries(all.map(([key,,,,,v])=>[key,v])),...material(name),shape:3,boundary:0,autoHeat:true}
}
export function plan(p) {
  const a=p.lattice*(1+p.dilation/100),box=[p.nx,p.ny,p.nz].map(v=>v*a)
  const N=4*p.nx*p.ny*p.nz,h=p.length/p.n,md=p.dt*p.block/1000,pf=md*p.ratio
  const frames=1+Math.ceil(p.steps/p.stride)
  const archive=frames*(N*11.5+p.n**2*3+p.bins*5+p.rdfBins)*4
  const memory=Math.ceil((archive+N*9000+200*p.n**2)/1048576)
  return {a,box,N,h,md,pf,memory,archive,frames,base:p.tm-p.under,cut:p.nep?Math.max(6,p.outer>1?tables[p.metal]?.[1]:0):tables[p.metal]?.[1]}
}
export function issue(p,customCut) {
  if(!validRate(p)||p.outer>1&&!p.nep)return 'rate'
  if(p.autoHeat&&(p.eam||p.autoHeat!==true))return 'thermalFit'
  if(!metals.includes(p.metal)||!Number.isInteger(p.shape)||!geometries[p.shape]||
    !Number.isInteger(p.boundary)||!boundaries[p.boundary])return 'bad'
  for(const [key,,unit,min,max] of all) {
    const v=p[key]
    if(!Number.isFinite(v)||v<min||v>max||(integers.has(key)&&!Number.isInteger(v)))return key
  }
  const {a,box,N,h,base,pf,memory,archive,cut}=plan(p)
  if(Math.min(...box)<=2*Math.max(customCut??cut,p.rdfMax,p.neighbor*a))return 'box'
  if(N>65536||memory>768||archive>350*1048576)return 'memory'
  if(p.qLow>=p.qHigh)return 'order'
  if(p.stride>p.steps||p.thermostat>p.block)return 'sampling'
  if(base-(Math.abs(p.gradX)+Math.abs(p.gradY))*p.length/2<50||
    (p.boundary===2&&p.bath-p.cooling*pf*p.steps<50))return 'temperature'
  if(p.width<1.5*h||p.width>p.length/4)return 'widthRange'
  if(p.shape<2&&(p.radius*p.aspect<h||p.radius>=p.length/2))return 'nucleus'
  if(p.shape===3&&p.wave>p.length/2)return 'waveRange'
  if(4*pf*Math.max(p.mobility,p.diffusivity)/h**2/p.safety>8192)return 'subdivision'
  return ''
}
