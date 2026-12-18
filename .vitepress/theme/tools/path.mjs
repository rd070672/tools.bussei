import { number, positive } from './analysis.mjs'

export const modes={
  imfp:{label:'非弾性散乱',text:'固体中の電子の非弾性平均自由行程を TPP-2M 式で見積もります。初期値は Al の例です。XPS では光電子の運動エネルギーを入力します。金属のバンドギャップは 0 eV です。',
    fields:[['energy','電子の運動エネルギー（eV）',1000],['density','密度（g/cm³）',2.7],['mass','モル質量（g/mol）',26.982],
      ['nv','式単位の価電子数',3],['gap','バンドギャップ（eV）',0],['angle','表面法線からの検出角（°）',0]]},
  metal:{label:'伝導電子',text:'金属の抵抗率から、電流を緩和させる散乱の平均自由行程を求めます。初期値は室温の Cu の例です。キャリア密度 8.47 × 10²⁸ m⁻³ の場合、入力値は 8.47 です。',
    fields:[['rho','抵抗率（μΩ·cm）',1.68],['density','キャリア密度（10²⁸ m⁻³）',8.47],['velocity','フェルミ速度（10⁶ m/s）',1.57],['mass','有効質量（電子質量の倍数）',1]]},
  gas:{label:'気体分子',text:'同種の分子を剛体球とみなします。初期値は室温・大気圧の例です。代表長さには流路の幅などを入れます。クヌーセン数は平均自由行程と代表長さの比です。',
    fields:[['pressure','圧力（Pa）',101325],['temp','温度（K）',300],['diameter','衝突直径（nm）',0.37],['length','代表長さ（mm）',10]]},
  beam:{label:'成膜粒子',text:'飛来粒子と背景気体の衝突を見積もります。圧力は飛行経路の背景気体の値です。衝突断面積は面積（nm²）で指定し、粒子種とエネルギーに応じて例示値を変更します。',
    fields:[['pressure','背景気体の圧力（Pa）',0.5],['temp','気体温度（K）',300],['sigma','有効衝突断面積（nm²）',0.3],['length','発生源から基板まで（mm）',80]]}
}

export function meanPath(mode,values) {
  const v={}
  for(const [key,label] of modes[mode].fields) v[key]=['gap','angle'].includes(key)
    ? number(values[key],label,0) : positive(values[key],label)
  if(mode==='beam') {
    const n=v.pressure/(1.380649e-23*v.temp)
    const path=1/(n*v.sigma*1e-18)
    const collisions=v.length*1e-3/path
    return {rows:[['衝突平均自由行程',path<1?path*1e3:path,path<1?'mm':'m'],
      ['無衝突で通過する確率',100*Math.exp(-collisions),'%'],['1 回以上衝突する確率',-100*Math.expm1(-collisions),'%'],
      ['直進経路の平均衝突回数',collisions,'回'],['圧力換算',v.pressure*760000/101325,'mTorr'],['数密度',n,'m⁻³']]}
  }
  if(mode==='gas') {
    const n=v.pressure/(1.380649e-23*v.temp)
    const path=1/(Math.SQRT2*Math.PI*(v.diameter*1e-9)**2*n)
    return {rows:[['平均自由行程',path*1e9,'nm'],['メートル換算',path,'m'],['数密度',n,'m⁻³'],['クヌーセン数',path/(v.length*1e-3)]]}
  }
  if(mode==='metal') {
    const time=v.mass*9.1093837139e-31/(v.density*1e28*(1.602176634e-19)**2*v.rho*1e-8)
    return {rows:[['輸送平均自由行程',v.velocity*1e15*time,'nm'],['緩和時間',time*1e15,'fs'],['電気伝導率',1e8/v.rho,'S/m']]}
  }
  const {energy:E,density:d,mass,nv,gap,angle}=v
  if(E<50 || E>2000) throw Error('運動エネルギーは 50〜2,000 eV で指定してください。')
  if(angle>=90) throw Error('検出角は 0° 以上 90° 未満です。')
  const U=nv*d/mass,ep=28.8*Math.sqrt(U)
  const beta=-0.10+0.944/Math.hypot(ep,gap)+0.069*d**0.1
  const denominator=ep**2*(beta*Math.log(0.191*E/Math.sqrt(d))-(1.97-0.91*U)/E+(53.4-20.8*U)/E**2)
  if(!(denominator>0 && beta>0))throw Error('この条件では TPP-2M 式から妥当な値が得られません。')
  const path=0.1*E/denominator
  return {rows:[['非弾性平均自由行程',path,'nm'],['信号の約95%を含む深さ',-Math.log(.05)*path*Math.cos(angle*Math.PI/180),'nm'],
    ['自由電子プラズモンエネルギー',ep,'eV']]}
}
