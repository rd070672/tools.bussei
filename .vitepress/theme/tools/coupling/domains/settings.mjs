export const presets={
 'Fe–Cr–Co':{rich:'FeCo',ms0:180,ms1:1650,a0:3,a1:18,k0:3,k1:58,tc:920,temp:825,slope:.55,quartic:680,kappa:210},
 'Fe–Ni':{rich:'Ni',ms0:1710,ms1:490,a0:21,a1:9,k0:48,k1:-5,tc:730,temp:640,slope:.6,quartic:850,kappa:180},
 'Co–Cu':{rich:'Co',ms0:80,ms1:1420,a0:2,a1:24,k0:0,k1:220,tc:1100,temp:960,slope:.52,quartic:1000,kappa:260}
}
export const shapes={noise:'組成ゆらぎ',multi:'分散析出物',stripe:'縞状組織',single:'単一析出物'}
export const spins={vortex:'渦状磁区',wall:'180° 磁壁',uniform:'一様磁化',ripple:'磁化のゆらぎ'}
export const groups=[
 ['薄膜と初期組織',[
 ['length','薄膜の一辺','nm',48,1000,192],
 ['thickness','膜厚','nm',.5,60,6],
 ['amplitude','組成振幅','',.001,.35,.055],
 ['scale','初期半径・縞の間隔','nm',2,300,24],
 ['count','析出物の数','',2,70,10],
 ['seed','乱数種','',1,999999,305],
 ['direction','初期磁化の回転角','°',-360,360,0]]],
 ['相分離と拡散',[
 ['tc','臨界温度','K',50,2500],
 ['slope','二次係数の温度勾配','MJ/(m³ K)',0,4],
 ['quartic','四次係数','MJ/m³',10,5000],
 ['kappa','勾配係数','pJ/m',1,2000],
 ['mobility','組成移動度','nm² m³/(MJ s)',.00001,10,.5],
 ['dt','拡散時間刻み','s',.00001,5,.32]]],
 ['磁気定数と容易軸',[
 ['ms0','Mₛ (c = 0)','kA/m',1,3000],['ms1','Mₛ (c = 1)','kA/m',1,3000],
 ['a0','A (c = 0)','pJ/m',.1,60],['a1','A (c = 1)','pJ/m',.1,60],
 ['k0','K (c = 0)','kJ/m³',-1000,1000],['k1','K (c = 1)','kJ/m³',-1000,1000],
 ['axis','面内容易軸の方位','°',-360,360,0],
 ['tilt','容易軸の仰角','°',-90,90,0]]],
 ['連成と磁化緩和',[
 ['steps','連成ステップ数','',4,500,100],
 ['alpha','ギルバート減衰定数','',.005,2,.55],
 ['spinDt','LLG 時間刻み','ps',.001,2,.35],
 ['inner','各増分の LLG ステップ数','',1,120,6]]]
]
export const controls=[
 ['mean','平均組成','',.10,.90,.5],
 ['temp','時効温度','K',1,2500],
 ['field','時効磁場','mT',-3000,3000,25],
 ['angle','磁場の面内角','°',-360,360,10]]
export const sweep=[
 ['peak','最大磁場','mT',1,4000,500],
 ['angle','掃引方位','°',-360,360,10],
 ['points','片道の区間数','',4,100,16],
 ['hold','各磁場の LLG ステップ数','',1,300,60]]
export const grids=[32,64,128]
export const inputs=[...controls,...groups.flatMap(g=>g[1])]
export const integers=['count','seed','steps','inner','points','hold']
export function values(rows){return Object.fromEntries(rows.map(([k,,,,,v])=>[k,v]))}
export function defaults(){
 const {rich,...model}=presets['Fe–Cr–Co']
 return {...values(inputs),...model,material:'Fe–Cr–Co',n:64,shape:'noise',spin:'vortex'}
}
export function invalid(p,rows){
 return rows.find(([k,,,lo,hi])=>!Number.isFinite(p[k])||p[k]<lo||p[k]>hi||(integers.includes(k)&&!Number.isInteger(p[k])))?.[0]
}
export function issue(p){
 if(!p||!grids.includes(p.n)||![['material',presets],['shape',shapes],['spin',spins]].every(([k,v])=>typeof p[k]==='string'&&Object.hasOwn(v,p[k])))return 'input'
 return invalid(p,inputs)||(p.amplitude>=Math.min(p.mean,1-p.mean)?'bounds':'')
}
export const errors={input:'設定ファイルまたは計算結果を確認してください。',bounds:'振幅を小さくし、初期組成が 0 と 1 の間に入るようにしてください。',step:'組成の範囲またはエネルギー低下条件を満たせません。時効温度、移動度、時間刻みを確認してください。',spin:'磁化積分が収束しません。LLG 時間刻みを小さくしてください。'}
