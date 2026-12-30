export const defaults={shape:'cubo',initial:'random',size:5,cu:35,T:650,a:3.555,dt:2,tau:80,
  blocks:80,steps:6,trials:0.5,seed:173,cut:3.03,maxCN:10}
export const fields={
  size:['粒子サイズ指数',3,10,1],cu:['全体の Cu 組成',1,99,1,'at.%'],T:['設定温度',100,1200,1,'K'],
  blocks:['連成ブロック数',5,1000,1],steps:['MD ステップ数／ブロック',1,100,1],
  trials:['交換試行数／原子／ブロック',0.01,5,.01],seed:['乱数シード',1,2147483647,1],
  a:['初期格子定数',3.48,3.66,.001,'Å'],dt:['MD 時間刻み',.25,3,.25,'fs'],
  tau:['熱浴の緩和時間',10,1000,1,'fs'],cut:['配位判定距離',2.8,3.3,.01,'Å'],
  maxCN:['表面の最大配位数',7,11,1]
}
export const shapes={cubo:'立方八面体',oct:'正八面体',sphere:'球状粒子'}
export const initial={random:'ランダム固溶体',cuShell:'Ni 核・Cu 外層',niShell:'Cu 核・Ni 外層',janus:'ヤヌス粒子'}

export function particle(p){
  const m=p.size, limit=p.shape==='cubo'?m:p.shape==='oct'?2*m:Math.floor(Math.SQRT2*m)
  const coords=[]
  for(let x=-limit;x<=limit;x++)for(let y=-limit;y<=limit;y++)for(let z=-limit;z<=limit;z++){
    if((x+y+z)%2)continue
    if(p.shape==='sphere'?x*x+y*y+z*z>2*m*m:Math.abs(x)+Math.abs(y)+Math.abs(z)>2*m)continue
    coords.push(x*p.a/2,y*p.a/2,z*p.a/2)
  }
  return new Float64Array(coords)
}

export function plan(p){
  for(const [k,[,lo,hi,step]] of Object.entries(fields)){
    const v=p[k]
    if(!Number.isFinite(v)||v<lo||v>hi||Math.abs(v/step-Math.round(v/step))>1e-6)return null
  }
  if(!Object.hasOwn(shapes,p.shape)||!Object.hasOwn(initial,p.initial))return null
  const n=particle(p).length/3, cu=Math.round(p.cu*n/100)
  return {n,cu,trials:Math.round(n*p.trials),ps:p.blocks*p.steps*p.dt/1000,tooLarge:n*(p.blocks+1)>1500000}
}
