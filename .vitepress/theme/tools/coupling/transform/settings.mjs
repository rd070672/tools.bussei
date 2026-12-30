export const presets={
 'Fe–C':{parent:202,product:218,nu:.29,long:.95,short:-.52,reference:630,temperature:560,entropy:.32,barrier:65,kappa:360},
 'NiTi':{parent:78,product:56,nu:.33,long:1.45,short:-1.05,reference:315,temperature:300,entropy:.65,barrier:42,kappa:240},
 'NiAl':{parent:170,product:138,nu:.30,long:1.25,short:-.82,reference:430,temperature:390,entropy:.46,barrier:54,kappa:300}
}
export const shapes={pair:'対向する二核',multi:'分散核',single:'単一核 A',twin:'双晶帯'}
export const boundaries={x:'X 軸引張・圧縮',y:'Y 軸引張・圧縮',fixed:'X 負荷・横拘束',shear:'面内せん断',relaxed:'平均応力ゼロ'}
export const paths={hold:'一定ひずみ',ramp:'比例負荷',unload:'負荷・除荷',reverse:'正負反転'}
export const groups=[
 ['初期組織と格子',[
 ['length','領域の一辺','nm',32,500,128],
 ['radius','初期核半径・帯の半幅','nm',1,120,10],
 ['count','核の数','',2,80,14],
 ['seed','乱数種','',1,999999,156],
 ['angle','結晶方位','°',-180,180,0]]],
 ['弾性と変態ひずみ',[
 ['parent','母相のヤング率','GPa',30,350],
 ['product','生成相のヤング率','GPa',30,350],
 ['nu','ポアソン比','',.1,.45],
 ['long','変態ひずみ 1','%',-3,3],
 ['short','変態ひずみ 2','%',-3,3]]],
 ['自由エネルギーと温度',[
 ['temperature','初期温度','K',1,2000],
 ['delta','終了時の温度変化','K',-1000,1000,0],
 ['reference','平衡温度','K',1,2000],
 ['entropy','変態エントロピーの大きさ','MJ/(m³ K)',0,2],
 ['barrier','二重井戸係数','MJ/m³',5,500],
 ['penalty','バリアント間の反発係数','MJ/m³',0,1000,125],
 ['kappa','勾配係数','pJ/m',1,5000]]],
 ['時間積分と収束',[
 ['steps','負荷増分数','',4,600,120],
 ['dt','増分あたりの時間','ns',.001,20,1],
 ['mobility','秩序変数の移動度','m³/(MJ ns)',.00001,.2,.0025],
 ['tol','節点残差の許容値','MPa',.0000001,.1,.001],
 ['turn','最大負荷の時点','%',10,90,55]]]
]
export const base=['load','指定ひずみ','%',-2,2,.4]
export const inputs=[base,...groups.flatMap(g=>g[1])]
export const integers=['seed','count','steps']
export const grids=[32,64,128,256]
export function defaults(){
 return {...Object.fromEntries(inputs.map(([k,,,,,v])=>[k,v])),material:'Fe–C',...presets['Fe–C'],n:64,shape:'multi',bc:'x',path:'hold'}
}
export function issue(p){
 if(!p||!grids.includes(p.n)||![['material',presets],['bc',boundaries],['shape',shapes],['path',paths]].every(([k,v])=>typeof p[k]==='string'&&Object.hasOwn(v,p[k])))return 'input'
 for(const [k,,,lo,hi] of inputs)if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi||(integers.includes(k)&&!Number.isInteger(p[k])))return k
 if(p.temperature+p.delta<1)return 'cold'
 if(p.radius>=p.length*.25||p.radius<p.length/p.n)return 'size'
 return ''
}
export const errors={input:'設定ファイルまたは計算結果を確認してください。',cold:'終了温度は 1 K 以上にしてください。',size:'核半径は格子間隔以上、一辺の 1/4 未満に設定してください。',equilibrium:'力のつり合いが収束しません。剛性差と許容値を確認してください。',step:'時間増分または移動度を小さくしてください。'}
