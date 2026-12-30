const common={mc:64,n:64,temperature:650,warm:32,sweeps:80,seed:296,blocks:24,shape:0}
export const configs={
  fem:{...common,kind:'fem',temperature:450,load:1.5,path:0,modulus:110,nu:.31,eps:1.2,volume:.018,
    coupling:12,pitch:.2,tol:.0005,relax:.55,iterations:50,fraction:65},
  pf:{...common,kind:'pf',n:256,mean:.5,amplitude:.05,waves:12,length:256,sub:8,interval:64,
    ja:8,jb:42,omega:85,kappa:.22,mobility:1,spacing:.05},
}
export const limits={
  load:['最大引張ひずみ',.1,3,.1,'%'],modulus:['ヤング率',20,250,1,'GPa'],nu:['ポアソン比',.1,.45,.01],
  eps:['変態ひずみの大きさ',0,2,.1,'%'],volume:['格子点の体積',.005,.1,.001,'nm³'],
  coupling:['同種配列の結合',0,25,1,'meV'],pitch:['ひずみ差の標本間隔',.05,.5,.05,'%'],
  tol:['分率差の許容誤差',.0001,.02,.0001],relax:['反復の緩和係数',.1,1,.05],
  iterations:['反復回数の上限',5,200,1],fraction:['変態領域の幅',20,90,1,'%'],
  temperature:['温度',100,1500,1,'K'],blocks:['連成ブロック数',4,80,1],seed:['乱数シード',1,99999999,1],
  warm:['平衡化スイープ',4,400,1],sweeps:['測定スイープ',8,800,2],
  ja:['A 端の交換相互作用',0,80,1,'meV'],jb:['B 端の交換相互作用',0,80,1,'meV'],
  omega:['正則溶体の相互作用',-50,200,1,'meV'],kappa:['勾配係数',.01,2,.01,'eV nm²'],
  mean:['平均 B 分率',.1,.9,.01],amplitude:['初期振幅',.001,.25,.001],
  length:['領域の一辺',32,512,1,'nm'],waves:['初期波数',1,24,1],
  mobility:['移動度',.01,5,.01,'nm²/(eV τ)'],interval:['ブロックの時間幅',.1,200,.1,'τ'],
  sub:['時間分割数',1,64,1],spacing:['組成の最大標本間隔',.01,.1,.01]
}
export const grids={pf:[128,256],fem:[32,64,128]}
export function valid(p){
  if(!p||!Object.hasOwn(configs,p.kind)||!grids[p.kind].includes(p.n)||![64,96,128].includes(p.mc)||
    ![0,1,2].includes(p.shape))return false
  for(const k of Object.keys(configs[p.kind])){
    if(!limits[k])continue
    const [,lo,hi,d]=limits[k],v=p[k]
    if(!Number.isFinite(v)||v<lo||v>hi||Math.abs(v/d-Math.round(v/d))>1e-6)return false
  }
  return p.kind==='fem'?[0,1].includes(p.path):(p.mean>p.amplitude&&p.mean+p.amplitude<1)
}
