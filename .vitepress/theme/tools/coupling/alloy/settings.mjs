export const groups=[
 ['組成と初期組織',[
 ['mean','平均 Ge 原子分率','',.05,.95,.5],
 ['temperature','組織温度','K',50,1800,405],
 ['amplitude','初期組成の振幅','',.001,.45,.045],
 ['seed','乱数シード','',1,2147483647,37],
 ['waves','周期数','',1,16,6,'wave'],
 ['radius','島の半径','nm',.5,200,6,'island'],
 ['width','遷移幅','nm',.1,50,1,'island'],
 ['cx','中心 X','%',0,100,50,'island'],
 ['cy','中心 Y','%',0,100,50,'island'],
 ['percent','低濃度側の百分位','%',1,40,10]
 ]],
 ['電子状態と格子',[
 ['si','Si の格子定数','Å',5,6,5.431],
 ['ge','Ge の格子定数','Å',5,6,5.658],
 ['strain','等方的な格子ひずみ','%',-5,5,0],
 ['cut','平面波カットオフ','Ry',20,100,40],
 ['mesh','k 点分割数 / 軸','',1,6,2],
 ['bands','追加バンド数','',2,16,4],
 ['smear','電子占有の幅','eV',.005,.25,.05],
 ['mix','電荷密度混合率','',.01,1,.5],
 ['iterations','SCF 反復上限','',2,200,60],
 ['tolerance','SCF 収束閾値','',1e-8,.0001,1e-5]
 ]],
 ['相分離と連成',[
 ['length','PF 一辺の長さ','nm',8,500,64],
 ['kappa','勾配エネルギー係数','eV nm²',.001,3,.065],
 ['mobility','原子移動度','nm²/(eV s)',.01,500,10],
 ['steps','連成ステップ数','',1,300,28],
 ['interval','連成の時間間隔','s',.001,100,1.6],
 ['sub','区間の分割数','',1,500,10],
 ['stabilizer','半陰解法の安定化係数','eV',0,3,.16],
 ['halves','刻み半減の上限','',0,12,8],
 ['parts','DFT 組成分割数','',4,40,10],
 ['retries','連成の再試行上限','',1,12,6]
 ]]
]
export const shapes=['ランダム揺らぎ','組成波','孤立した島','二次元変調']
export const sizes=[32,64,128,256,512]
export const integers=new Set('steps sub seed waves cut mesh bands iterations parts halves retries'.split(' '))
export const fields=groups.flatMap(v=>v[1])
export const defaults=()=>({...Object.fromEntries(fields.map(([k,,,,,d])=>[k,d])),n:128,shape:0,xc:'PBE',method:'dft',renorm:false,displace:.08,ell:0})
export function preset(i){
  return Object.assign(defaults(),[{}, {mean:.40,temperature:350,seed:19,steps:36}, {shape:1,amplitude:.15,temperature:1100,interval:.35},
    {shape:2,percent:1,mean:.32,temperature:435,amplitude:.38}][i])
}
export const enabled=(p,kind)=>!kind||(kind==='wave'?[1,3].includes(p.shape):p.shape===2)
export const errors={
 gradientFit:'混合エネルギーの対称項が非正です。勾配係数を直接指定してください。',
 input:'設定値またはファイル形式を確認してください。',
 limits:'保存容量が大きすぎます。格子数、組成分割数またはステップ数を減らしてください。',
 bounds:'組成が 0 と 1 の間に収まるよう平均値と振幅を調整してください。',
 geometry:'島の半径や波長を系のサイズと格子幅に合わせてください。',
 scf:'電子状態が収束しません。反復上限、追加バンド数、混合率を確認してください。',
 charge:'電子数の保存を確認できません。',
 timestep:'組成範囲または自由エネルギーの条件を満たせません。時間間隔を短くするか分割数を増やしてください。',
 retry:'新しい組成の追加が続いています。連成の再試行上限を増やしてください。',
 memory:'電子状態の計算容量を超えました。カットオフや k 点数を下げてください。',
 example:'計算例の読込に失敗しました。現在の条件で実行できます。',
 numeric:'電子計算または数値積分が失敗しました。入力条件を確認してください。'
}
export function issue(p){
  if(!['dft','nep'].includes(p.method)||!sizes.includes(p.n)||!['PBE','LDA'].includes(p.xc)||!Number.isInteger(p.shape)||!shapes[p.shape])return 'input'
  if(typeof p.renorm!=='boolean'||!Number.isFinite(p.displace)||p.displace<.005||p.displace>.2||!Number.isFinite(p.ell)||p.ell<0||p.ell>p.length/4)return 'input'
  for(const [k,,,min,max] of fields){
    if(!Number.isFinite(p[k])||p[k]<min||p[k]>max||(integers.has(k)&&!Number.isInteger(p[k])))return k
  }
  if(p.amplitude>=1-p.mean||(p.shape!==2&&p.amplitude>=p.mean))return 'bounds'
  if(p.shape===2?(p.radius>=p.length/2||p.radius<p.length/p.n):p.shape&&p.waves>p.n/4)return 'geometry'
  if(4*p.n**2*(p.steps+1)+3*p.parts*64**3*4>250e6)return 'limits'
  return ''
}
export function clean(p){
 p={renorm:false,displace:.08,ell:0,...p}
 const q=Object.fromEntries(Object.keys(defaults()).map(k=>[k,p[k]]))
 if(p.autoGradient===true)q.autoGradient=true
 if(issue(q))throw Error('input')
 return q
}
