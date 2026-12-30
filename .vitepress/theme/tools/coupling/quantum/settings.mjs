import {parseShells} from './exchange.mjs'
export const presets={
 Fe:{a:2.866,moment:2.2,cut:80,mesh:4},
 Co:{a:3.544,moment:1.6,cut:80,mesh:4},
 Ni:{a:3.524,moment:.6,cut:90,mesh:4}
}
export const spins={vortex:'渦状磁区',wall:'180° 磁壁',ripple:'磁化のゆらぎ',uniform:'一様磁化'}
export const paths={relax:'一定磁場で緩和',loop:'磁場の往復掃引',switch:'磁場反転'}
export const sources={dft:'DFT から交換相互作用を計算',csv:'交換相互作用の表を使用',input:'交換スティフネスを指定'}
export const groups=[
 ['スピン分極 DFT',[
 ['a','面内格子定数','Å',2.4,4],
 ['strain','正方ひずみ','%',-8,8,0],
 ['moment','初期磁気モーメント','μB',.1,5],
 ['cut','波動関数カットオフ','Ry',40,180],
 ['mesh','各軸の k 点数','',3,7],
 ['bands','追加バンド数','',4,18,6],
 ['smear','電子スメアリング','eV',.02,.35,.15],
 ['mix','密度混合率','',.03,.65,.35],
 ['iterations','SCF 反復上限','',10,240,100],
 ['tolerance','SCF 許容値','',1e-8,.0001,.00001]]],
 ['交換相互作用と結晶方位',[
 ['shells','近接殻の上限','',0,1000,0],
 ['eta','距離減衰係数','Å⁻¹',0,2,0],
 ['stiff','指定する交換スティフネス','pJ/m',.01,200,20],
 ['soc','スピン軌道相互作用の倍率','',0,3,1],
 ['angle','結晶内の回転角','°',-360,360,0],
 ['tilt','面法線からの [001] の傾き','°',-180,180,0],
 ['feedback','SOC 再計算間隔','step',1,100,8],
 ['error','異方性の補間許容差','μeV',0,100,.005]]],
 ['薄膜と磁場',[
 ['length','薄膜の一辺','nm',32,1200,192],
 ['thickness','膜厚','nm',.5,100,6],
 ['direction','初期磁化の回転角','°',-360,360,0],
 ['seed','乱数種','',1,999999,9731],
 ['field','印加磁場','mT',-3000,3000,65],
 ['azimuth','磁場の面内角','°',-360,360,12],
 ['elevation','磁場の仰角','°',-90,90,0]]],
 ['磁化の時間積分',[
 ['alpha','ギルバート減衰定数','',.002,2,.5],
 ['steps','連成ステップ数','',4,400,64],
 ['spinDt','LLG 時間刻み','ps',.001,1,.25],
 ['inner','各増分の LLG ステップ数','',1,240,12],
 ['hold','初期磁場の追加保持','step',0,1000,100]]]
]
export const inputs=groups.flatMap(g=>g[1])
export const integers=['steps','inner','hold','mesh','bands','seed','feedback','shells','iterations']
export const grids=[32,64,128]
export function defaults(){
 return {...Object.fromEntries(inputs.map(([key,,,,,v])=>[key,v])),material:'Fe',...presets.Fe,
   xc:'PBE',n:64,spin:'vortex',path:'relax',source:'dft',csv:'',double:false,isotropic:false}
}
export function signature(p){
 return JSON.stringify([p.material,p.xc,...groups[0][1].map(([key])=>p[key])])
}
export function issue(p){
 if(!p||typeof p.double!=='boolean'||typeof p.isotropic!=='boolean'||typeof p.csv!=='string'||p.csv.length>100000||!['PBE','LDA'].includes(p.xc)||!grids.includes(p.n)||
 ![['material',presets],['spin',spins],['path',paths],['source',sources]].every(([k,v])=>typeof p[k]==='string'&&Object.hasOwn(v,p[k])))return 'input'
 for(const [k,,,min,max] of inputs)if(!Number.isFinite(p[k])||p[k]<min||p[k]>max||(integers.includes(k)&&!Number.isInteger(p[k])))return k
 if(p.source==='csv')try{parseShells(p.csv)}catch{return 'jij'}
 if(p.path==='loop'&&p.steps%2)return 'even'
 return ''
}
export const errors={
 input:'設定ファイルまたは計算結果を確認してください。',
 scf:'SCF が未収束です。密度混合率を下げるか、反復上限を増やしてください。',
 memory:'計算規模が大きすぎます。k 点またはカットオフを下げてください。',
 moment:'磁気モーメントが消失しました。格子定数や k 点を確認してください。',
 bands:'空バンドを増やしてください。',
 spin:'磁化積分が収束しません。LLG 時間刻みを小さくしてください。',
 even:'往復掃引には偶数の連成ステップ数を指定してください。',
 jij:'交換表の列、単位、距離と配位数を確認してください。',
 tensor:'非対称な面内係数を回転する場合は等方平均を選択してください。',
 negative:'面内の交換剛性が正でないため強磁性 LLG を停止しました。殻数と k 点依存性を確認してください。',
 step:'計算条件または電子状態の収束を確認してください。'
}
