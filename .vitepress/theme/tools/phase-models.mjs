import {grid,scalarModel} from './phase-core.mjs'
import {grainModel} from './phase-grains.mjs'
import {fractureModel,corrosionModel} from './phase-surfaces.mjs'

export const modes={
 solid:'凝固',grain:'粒成長',spinodal:'スピノーダル分解',
 precip:'析出・粗大化',recrystal:'再結晶',
 martensite:'マルテンサイト変態',order:'規則・不規則変態',
 crack:'き裂進展',corrosion:'腐食'
}
const common={n:64,steps:500,seed:42,mobility:1,elastic:'off',strength:.4}
const grains={n:128,count:50,width:1,gamma:1,boundary:'periodic',layout:'random',strength:.1}
const base={
 grain:{...common,...grains,steps:5000,boost:1,pins:0,pinRadius:2},
 recrystal:{...common,...grains,steps:2000,count:32,nuclei:8,stored:.13},
 spinodal:{...common,steps:1800,noise:.12,mean:.5,kappa:.65,well:'fourth'},
 precip:{...common,steps:12000,count:14,matrix:-.90,radius:3,kappa:.65,well:'fourth'},
 martensite:{...common,a:-.32,noise:.18,kappa:.65,well:'sixth',elastic:'periodic',strength:1.2},
 order:{...common,a:-.7,noise:.12,kappa:.65,well:'fourth'},
 crack:{n:64,steps:500,law:'at2',length:2,load:.26,notch:.3,gc:1},
 corrosion:{n:64,steps:900,pit:8,drive:.19,barrier:1,diffusion:1,mobility:1}
}
export function defaults(mode){return {mode,...base[mode]}}

export const controls={
 n:['格子数',{64:'64 × 64',128:'128 × 128'}],
 steps:['ステップ数',1,5000,1],seed:['乱数シード',0,4294967295,1],
 mobility:['移動度',.05,1,.05],
 elastic:['弾性エネルギー',{off:'なし',fixed:'完全拘束（局所）',periodic:'周期緩和（FFT）'}],
 strength:['弾性係数 B',.01,2,.01],
 layout:['初期組織',{random:'ボロノイ分割',bimodal:'粗大粒を含む分割',circle:'単一円形粒'}],
 boundary:['境界条件',{periodic:'周期境界',closed:'流束ゼロ'}],
 count:['初期粒数',2,50,1],gamma:['粒界エネルギー係数 γ',.5,1.2,.05],
 width:['粒界幅の係数 w',.8,1.6,.1],
 boost:['粒番号1の移動度倍率',1,1.25,.05],
 pins:['固定粒子数',0,64,1],pinRadius:['粒子の基準半径',1,4,.5],
 nuclei:['再結晶核数',1,32,1],stored:['蓄積エネルギー E',0,.25,.01],
 kappa:['勾配エネルギー係数 κ',.4,1,.05],
 well:['化学自由エネルギー',{fourth:'4次多項式',sixth:'6次多項式'}],
 a:['2次の係数 a',-1,1,.01],
 noise:['初期揺らぎの振幅',0,.4,.01],
 mean:['平均濃度 c₀',.3,.7,.01],matrix:['母相の初期値 x',-1,-.6,.01],
 radius:['粒子の基準半径',2,6,.5],
 law:['破壊エネルギー',{at1:'AT1（線形）',at2:'AT2（2次）'}],
 length:['内部長さ ℓ',1,3,.1],load:['最大せん断ひずみ',0,.5,.01],
 gc:['破壊靱性 Gc',.3,1.5,.05],notch:['初期切欠き長さ / 幅',.1,.6,.05],
 pit:['孔の初期半径',0,14,1],drive:['溶解の駆動力',0,.4,.01],
 barrier:['自由エネルギー障壁 W',.5,2,.1],diffusion:['拡散移動度',.05,1,.05]
}
export function inputs(p){
 const keys={
  grain:['layout','count','boundary','gamma','width','boost','pins','pinRadius'],
  recrystal:['layout','count','nuclei','stored','boundary','gamma','width'],
  spinodal:['mean','noise','well','kappa'],precip:['count','radius','matrix','well','kappa'],
  martensite:['a','noise','well','kappa'],order:['a','noise','well','kappa'],
  crack:['law','gc','length','load','notch'],corrosion:['pit','drive','barrier','diffusion']
 }[p.mode]
 const list=[...keys,'elastic','strength','mobility','n','steps','seed']
 return list.filter(k=>Object.hasOwn(base[p.mode],k)&&!(k==='strength'&&p.elastic==='off')&&
  !(k==='pinRadius'&&!p.pins)&&!(k==='count'&&p.layout==='circle'))
}
export function maximum(p,key){
 if(key==='steps'&&['grain','precip'].includes(p.mode))return 20000
 if(key==='strength'&&p.layout)return .2
 return controls[key][2]
}
export function validate(p){
 if(!Object.hasOwn(base,p.mode))throw Error('Invalid mode')
 for(const key of inputs(p)){
  const [label,min,,step]=controls[key],v=p[key],max=maximum(p,key)
  if(typeof min==='object'){
   if(!Object.hasOwn(min,v)||(key==='n'&&!Number.isInteger(v)))throw Error(label)
  }else if(!Number.isFinite(v)||v<min||v>max||(step===1&&!Number.isInteger(v)))throw Error(label+' ('+min+' – '+max+')')
 }
 if(p.layout==='circle'&&p.mode!=='grain')throw Error('円形粒は粒成長専用です。')
 if(p.boundary==='closed'&&p.elastic==='periodic')throw Error('FFT を使う場合は周期境界を選んでください。')
}
export function createModel(params){
 validate(params)
 const p={...defaults(params.mode),...Object.fromEntries(inputs(params).map(k=>[k,params[k]]))}
 const {n,mode}=p
 let seed=p.seed
 const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const solver=mode==='crack'?fractureModel:mode==='corrosion'?corrosionModel:p.layout?grainModel:scalarModel
 const model=solver(p,grid(n,!['crack','corrosion'].includes(mode)&&p.boundary!=='closed'),rng)
 let step=0
 return {
  advance(count){for(let i=0;i<count;i++)model.step(++step)},
  frame(){
   const {fields,metrics,areas}=model.frame()
   if(!Object.values(metrics).every(Number.isFinite)||fields.some(a=>!a.every(Number.isFinite)))
    throw Error('計算が発散しました。係数を下げてください。')
   return {step,time:step*model.dt,metrics,areas,fields:fields.map(a=>Float32Array.from(a))}
  }
 }
}
