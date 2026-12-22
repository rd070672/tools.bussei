import {waves,lights} from './wave-models.mjs'
import {fields,isAxis,isCoil,isMag,isShield,conductor} from './field-models.mjs'

const lengths=['width','aperture','diameter','gap','waist','period','fill','thick','depth','span','w','h']
export const opts={
 band:{GHz:'GHz · mm',THz:'THz · µm'},pol:{TM:'TMz · Ez',TE:'TEz · Hz'},
 edge:{open:'吸収境界（PML）',periodic:'上下周期・左右吸収',pec:'完全導体壁'},
 signal:{cw:'連続波',pulse:'ガウシアンパルス'},
 source:{plane:'平面波',point:'点波源',beam:'ガウシアンビーム'},
 mat:{glass:'ガラス',air:'空気',ptfe:'PTFE',silica:'SiO₂',alumina:'Al₂O₃',silicon:'Si',lossy:'損失媒質',free:'任意設定'},
 back:{air:'透過側媒質',pec:'金属背面板（PEC）'},
 disp:{measured:'実測値 CSV',fixed:'分散なし',debye:'Debye',lorentz:'Lorentz',drude:'Drude',magnetic:'磁気共鳴'},
 material:{copper:'Cu',aluminum:'Al',steel:'ステンレス鋼',soft:'軟磁性金属',ferrite:'フェライト',free:'任意設定'},
 reverse:{same:'同方向',opposite:'逆方向'},
 muModel:{linear:'線形',bh:'B-H 曲線'}
}
const labels={
 band:'周波数・長さの単位',freq:'周波数',pol:'偏波',edge:'境界条件',source:'波源',signal:'波形',angle:'角度 (°)',amp:'波源振幅',waist:'ビーム半幅',
 n:'横方向の分割数',width:'領域幅',steps:'ステップ数（0 で自動）',mat:'材料例',material:'材料例',
 eps:'比誘電率 εᵣ',mu:'比透磁率 μᵣ',sigma:'導電率 (S/m)',
 diameter:'直径',gap:'間隔',aperture:'開口・導波路幅',period:'格子周期',fill:'構造の幅・直径',rows:'列数',
 thick:'厚さ',sub:'透過側の比誘電率',repeat:'積層の繰り返し数',back:'背面',disp:'第1層の分散モデル',strength:'振動子強度',pole:'特性周波数',damp:'減衰周波数',
 start:'周波数下限',end:'周波数上限',probeX:'観測点 x (%)',probeY:'観測点 y (%)',
 depth:'奥行き',turns:'巻数',secondary:'二次巻数',current:'電流 (A)',voltage:'印加電圧 (V)',external:'外部磁束密度 (mT)',remanent:'残留磁束密度 (T)',
 layers:'積層数',span:'端子間隔',ratio:'導電率比',reverse:'磁化方向の関係',muModel:'磁化モデル',maxIter:'非線形反復の上限',tolerance:'透磁率の相対許容誤差',
 x:'x (%)',y:'y (%)',w:'幅',h:'高さ',value:'物性値'
}
const ranges={
 n:[32,128,2],width:[.001,1e5],steps:[0,50000,1],freq:[.0001,1e10],angle:[-360,360],amp:[.001,1000],
 eps:[1,1e4],mu:[1,1e5],sigma:[0,1e9],sub:[1,1e3],rows:[1,30,1],repeat:[1,20,1],
 start:[.0001,1e6],end:[.0001,1e6],strength:[.001,1e5],pole:[.0001,1e6],damp:[.0001,1e6],probeX:[0,99.99],probeY:[0,99.99],
 turns:[1,1e5,1],secondary:[1,1e5,1],current:[.000001,1e6],voltage:[1e-9,1e8],external:[1e-6,1e6],remanent:[0,5],layers:[1,40,1],ratio:[1e-6,1e6],maxIter:[1,120,1],tolerance:[1e-8,.1],x:[0,100],y:[0,100],value:[-1e9,1e9]
}
export const wave=p=>Object.hasOwn(waves,p.mode)
export function range(p,k){
 if(k==='n'&&wave(p))return p.mode==='layers'?[80,1600,1]:[80,400,1]
 if(k==='ratio'&&p.model==='dielectric')return [.01,.99]
 if(k==='sigma'&&p.mode==='current')return [1e-8,1e9]
 return ranges[k]||[.000001,1e5]
}
export function label(p,k){
 let t=labels[k]
 if(k==='n'&&isAxis(p))t='軸方向の分割数'
 if(k==='width'&&isAxis(p))t='軸方向の全長'
 if(k==='aperture'&&p.model==='cavity')t='空洞の高さ'
 if(k==='gap'&&p.model==='double')t='スリット中心間隔'
 if(k==='gap'&&p.model==='coax')t='外半径'
 if(k==='diameter'&&['cavity','magnet','pair','halbach','screen'].includes(p.model))t='幅'
 if(k==='layers'&&p.model==='mix')t='一辺の周期数'
 if(k==='ratio'&&p.model==='dielectric')t='下層の厚さ比'
 if(k==='thick'&&p.mode==='layers')t='第1層の厚さ'
 if(k==='thick'&&isCoil(p)&&!['eddy','heating'].includes(p.model))t='巻線の軸方向長さ'
 if(k==='current'&&p.mode==='ac')t='電流振幅 (A)'
 if(k==='angle'&&!wave(p))t='磁化角 (°)'
 if(k==='angle'&&wave(p))t='波源の傾き (°)'
 if(k==='amp')t+=p.pol==='TM'?' (V/m)':' (A/m)'
 if(lengths.includes(k))t+=p.band==='THz'?' (µm)':' (mm)'
 if(['freq','start','end','pole','damp'].includes(k))t+=' ('+(p.band||'Hz')+')'
 return t
}
export function controls(p){
 const m=p.model,layers=p.mode==='layers'
 if(wave(p)){
  const geo={slit:['aperture'],double:['aperture','gap'],scatter:['diameter'],lens:['diameter'],antenna:['aperture'],
   plates:['aperture'],core:['aperture'],bend:['aperture'],branch:['aperture'],cavity:['diameter','aperture'],ring:['diameter','aperture','gap'],
   grating:['period','fill'],lattice:['period','fill','rows'],defect:['period','fill','rows'],split:['period','fill','rows','gap']}
  const medium=!['slit','double','plates','antenna','cavity','grating','split','custom'].includes(m)
  return [['band','freq','signal','pol',...(!layers?['source',...(p.source==='beam'?['waist']:[]),...(p.source!=='point'?['angle']:[])]:[]),
   ...(geo[m]||[]),...(medium?['mat','eps','mu','sigma']:[]),
   ...(layers?['thick','repeat','back',...(p.back==='air'?['sub']:[]),'disp',...(['fixed','measured'].includes(p.disp)?[]:['strength','pole',...(p.disp==='debye'?[]:['damp'])])]:[]),
   'width','n','steps'],['amp',...(!layers?['edge']:[]),'probeX',...(!layers?['probeY']:[]),'start','end']]
 }
 const core=['iron','yoke','screen','transformer','eddy','heating','skin','laminate'].includes(m)
 const geo={magnet:['diameter','thick','angle','remanent'],pair:['diameter','thick','gap','angle','remanent','reverse'],halbach:['diameter','thick','angle','remanent'],screen:['diameter','thick'],
  skin:['thick'],laminate:['thick','layers'],yoke:['gap'],coax:['diameter','gap'],tip:['diameter'],dielectric:['ratio'],hole:['diameter'],joint:['ratio'],mix:['diameter','layers','ratio'],four:['span']}
 const a=[...(p.mode==='ac'?['freq']:[]),...(isCoil(p)?['turns','current']:[]),...(isShield(p)?['external']:[]),
  ...(isAxis(p)?['diameter','thick',...(['helmholtz','transformer','eddy','heating'].includes(m)?['gap']:[]),...(m==='transformer'?['secondary']:[])]:[]),
  ...(!isMag(p)?['voltage']:[]),...(geo[m]||[]),
  ...(p.mode==='electro'?['eps']:[]),...(core||p.mode==='current'?['material']:[]),...(core?['mu']:[]),
  ...(p.mode==='ac'&&(core||m==='custom')||p.mode==='current'?['sigma']:[]),
  ...(core&&p.mode==='static'?['muModel',...(p.muModel==='bh'?['maxIter','tolerance']:[])]:[]),
  ...(m==='custom'&&isMag(p)?['remanent']:[]),'width',...(!isAxis(p)?['depth']:[]),'n']
 return [a,[]]
}
export function setMaterial(p,key){
 const a=key==='mat'?lights[p.mat]:conductor[p.material]
 if(!a)return
 if(key==='mat')[p.eps,p.mu,p.sigma]=a
 else [p.sigma,p.mu]=a
}
export function validate(p){
 const menu=wave(p)?waves:fields
 if(!Object.hasOwn(menu,p.mode)||!Object.hasOwn(menu[p.mode][1],p.model))throw Error('Invalid model')
 function check(obj,k){
  const [lo,hi,step]=range(p,k),v=obj[k]
  if(opts[k]?!Object.hasOwn(opts[k],v):!Number.isFinite(v)||v<lo||v>hi||step&&(v-lo)%step!==0)throw Error(label(p,k)+' ('+lo+' – '+hi+')')
 }
 for(const k of controls(p).flat())check(p,k)
 if(wave(p)){
  if(p.steps>0&&p.steps<100)throw Error('自動の 0 または 100〜50,000 ステップで指定してください。')
  if(p.end<=p.start)throw Error('周波数上限は下限より大きくしてください。')
  if(p.disp==='measured'){
   const a=p.measured
   if(a.length<2||!a.every((v,i)=>v.length===5&&v.every(Number.isFinite)&&v[0]>0&&v[2]>=0&&v[4]>=0&&(!i||v[0]>a[i-1][0])))throw Error('周波数昇順で f, ε′, ε″, μ′, μ″ の5列を読み込んでください。')
   if(a[0][0]>p.start||a.at(-1)[0]<p.end)throw Error('スペクトルの周波数範囲を実測データ内に設定してください。')
  }
  for(const row of p.layers)for(const k of ['thick','eps','mu','sigma'])check(row,k)
 }else if(p.muModel==='bh'){
  if(p.bh.length<2||p.bh[0][0]||p.bh[0][1]||!p.bh.every(([x,y],i)=>Number.isFinite(x+y)&&(!i||x>p.bh[i-1][0]&&y>p.bh[i-1][1])))throw Error('原点から単調増加する H (A/m), B (T) の2列を読み込んでください。')
 }
 for(const row of p.pieces){
  for(const k of ['x','y','w','h','value','angle'])check(row,k)
  if(row.kind==='medium'&&row.value<(p.mode==='current'?1e-8:1))throw Error('物性値の下限を確認してください。')
 }
}
