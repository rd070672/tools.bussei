import { number } from './analysis.mjs'

// E (GPa), Poisson ratio, linear expansion (10^-6/K). WebElements / physics.
export const metals={
  Al:[70,.35,23.1], Cr:[279,.21,4.9], Fe:[211,.29,11.8], Ni:[200,.31,13.4],
  Cu:[130,.34,16.5], Mo:[329,.31,4.8], W:[411,.28,4.5]
}
export function substrate(name){
  if(name==='Si')return {ms:180.5,as:2.6}
  const [e,nu,as]=metals[name]
  return {ms:+(e/(1-nu)).toFixed(3),as}
}
export function film(name){
  const [ef,nu,af]=metals[name]
  return {ef,nu,af}
}
export function initialStress(){
  return {mode:'bow',shape:'disk',ts:500,tf:200,width:50,height:30,
    base:'Si',coat:'Cu',...substrate('Si'),...film('Cu'),before:0,after:5,
    intrinsic:100,dep:100,measure:25,peak:250,relax:0}
}
export function direction(s){
  return Math.abs(s)<1e-8?'ほぼゼロ':s>0?'引張':'圧縮'
}
export function stress(v){
  const read=(k,label,lo,hi)=>number(v[k],label,lo,hi)
  const ts=read('ts','基板厚さ',0.1,1e5),tf=read('tf','膜厚',0.01,1e7)
  const L=read('width','測定長',.01,1e4), W=v.shape==='plate'?read('height','短辺',.01,L):L
  const ms=read('ms','基板の二軸弾性率',.01,3000)
  const mf=read('ef','膜のヤング率',.01,3000)/(1-read('nu','膜のポアソン比',-.999,.4999))
  const t=tf/(1000*ts),m=mf/ms,flex=1+m*t**3
  // Membrane and bending compliance of the two free, perfectly bonded layers.
  const compliance=v.laminate?1+m*t+3*m*t*(1+t)**2/flex:1
  const slope=mf*(read('as','基板の熱膨張係数',-500,500)-read('af','膜の熱膨張係数',-500,500))/(1000*compliance)
  const dep=read('dep','成膜温度',-273.14,5000), measure=read('measure','測定温度',-273.14,5000)
  const peak=read('peak','熱処理温度',-273.14,5000), relax=read('relax','緩和率',0,100)/100
  if(!v.laminate&&t>=.1)throw Error('膜厚が基板厚さの 10 % 以上です。厚膜には積層板理論などが必要です。')
  // MPa per m⁻¹. With sagitta in µm and chord in mm, κ ≈ 8w/L² in m⁻¹.
  const factor=ms*ts*ts/(6*tf)*(v.laminate?flex/(1+t):1)
  const before=read('before','成膜前の反り',-1e6,1e6)
  const curvature=w=>8*w/(L*L+(v.laminate?4e-6*w*w:0))
  const sag=(k,l)=>{
    const x=v.laminate?k*l/2000:0
    if(Math.abs(x)>1)throw Error('曲率半径が短すぎます。測定長を確認してください。')
    return k*l*l/(4*(1+Math.sqrt(1-x*x)))
  }
  const k0=curvature(before)
  const thermal=slope*(measure-dep)
  const intrinsic=v.mode==='bow'?factor*(curvature(read('after','成膜後の反り',-1e6,1e6))-k0)-thermal:
    read('intrinsic','成膜時の応力',-1e6,1e6)
  const hot=intrinsic+slope*(peak-dep)
  const stage=(name,t,s)=>{
    const k=s/factor
    return {name,t,s,k,change:sag(k+k0,L)-before,short:sag(k+k0,W)-sag(k0,W)}
  }
  const stages=[stage('成膜直後',dep,intrinsic),stage('測定時',measure,intrinsic+thermal),
    stage('熱処理中',peak,hot),stage('保持後',peak,hot*(1-relax)),
    stage('再測定時',measure,intrinsic+thermal-hot*relax)]
  const measured=stages[1], residual=stages.at(-1)
  if(Math.max(Math.abs(before),...stages.map(r=>Math.abs(r.change)+Math.abs(before)))>L*50)
    throw Error('反りが測定長の 5 % を超える可能性があります。小たわみ近似の範囲と単位を確認してください。')
  const warnings=[]
  if(!v.laminate&&(tf>ts*10||tf*mf>ts*ms*10))warnings.push('膜の厚さまたは面内剛性が基板の 1 % を超えます。薄膜近似の誤差に注意してください。')
  if(v.laminate&&W*1000<10*(ts+tf/1000))warnings.push('積層板の全厚に対して測定長が短く、板理論の適用範囲を外れる可能性があります。')
  if(W*1000<ts*10||L>3*W)warnings.push('細長い試料や厚い基板では等二軸の仮定が崩れやすくなります。')
  if(stages.some(r=>Math.abs(r.change)>ts/2))warnings.push('反りの変化が基板厚さの半分を超えます。大たわみの影響が考えられます。')
  if(stages.some(r=>Math.abs(r.s)>1000))warnings.push('1 GPa を超える推定値があります。降伏・剥離や単位を確認してください。')
  return {stages,thermal,slope,intrinsic,warnings,rows:[
    ...(v.laminate?[['測定時の膜表面応力',measured.s-mf*measured.k*tf*5e-7,'MPa'],['測定時の膜側界面応力',measured.s+mf*measured.k*tf*5e-7,'MPa']]:[]),
    ['成膜時の導入応力（面内・'+direction(intrinsic)+'）',intrinsic,'MPa'],
    ['成膜温度から測定温度までの熱応力',thermal,'MPa'],
    ['測定時の膜応力（'+direction(measured.s)+'）',measured.s,'MPa'],
    ['測定時の曲率変化',measured.k,'m⁻¹'],
    ['成膜後の反り',before+measured.change,'µm'],
    ['熱処理後の膜応力（'+direction(residual.s)+'）',residual.s,'MPa'],
    ['熱処理後の反り',before+residual.change,'µm']
  ]}
}
