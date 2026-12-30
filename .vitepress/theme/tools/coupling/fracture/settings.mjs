import {validRate} from '../multirate.mjs'
export const crystals={Si:[5.431,3,.05],Ge:[5.658,3,.05],Al:[4.05,6,.16]}
export const metals={Cu:[3.615,63.546,125,.34],Ni:[3.52,58.69,200,.31],Al:[4.05,26.98,70,.33]}
export const shapes={circle:'円孔板',plain:'平板',pair:'円孔 2 個',slot:'長穴板',dumbbell:'ダンベル形',diamond:'ひし形孔',notch:'切欠き＋円孔',custom:'任意形状'}
export const flaws={clean:'完全結晶',pore:'界面空洞',slot:'界面スリット'}
export const titles={dft:'結晶異方性と応力集中',md:'原子間結合と界面剥離'}
export const descriptions={dft:'結晶の変形エネルギーから異方性を求め、孔縁の応力集中とすべり系のせん断応力を解析します。',md:'原子層の開口から得た界面反力を二重片持ち梁に戻し、き裂進展と荷重低下を追跡します。'}
const end=(n)=>['連成と収束',[
 ['steps','荷重増分数','',4,160,n],
 ['limit','平衡反復上限','',2,400,150],
 ['tol','節点残差の許容値','N/m',1e-9,.01,1e-6]
]]
export const setup={
 dft:[
 ['試験片と結晶方位',[
 ['length','試験片長さ','nm',10,2000,100],['height','全幅','nm',5,1000,50],
 ['n','幅方向の基準分割数','',8,48,16],
 ['angle','[100] 軸の回転角','°',-180,180,25],
 ['holeSize','孔径・短径の幅比','%',6,58,34,'holes'],
 ['xcHole','孔中心 X','%',5,95,50,'circle'],['ycHole','孔中心 Y','%',5,95,50,'circle'],
 ['gaugeWidth','平行部の幅比','%',15,100,50,'dumbbell'],
 ['gaugeLength','平行部の長さ比','%',15,60,40,'dumbbell']
 ]],
 ['変形経路と電子計算',[
 ['a','格子定数','Å',3.5,6.2,5.431],['h','変形の標本間隔','',.004,.03,.015],
 ['bins','各方向の最大区間数','',2,7,5],
 ['cut','平面波カットオフ','Ry',20,100,40,'dft'],['mesh','k 点分割数 / 軸','',1,8,3,'dft'],
 ['smear','電子占有の幅','eV',.005,.4,.05,'dft'],['bands','追加バンド数','',2,20,4,'dft'],
 ['iterations','SCF 反復上限','',2,200,60,'dft'],['tolerance','SCF 収束閾値','',1e-8,.0001,1e-5,'dft'],['mix','電荷密度混合率','',.01,1,.5,'dft']
 ]],end(24)],
 md:[
 ['二重片持ち梁',[
 ['length','梁の長さ','nm',10,2000,100],['height','片腕の厚さ','nm',2,500,24],
 ['columns','長さ方向の分割数','',16,320,240],['layersFE','片腕の厚さ方向の分割数','',3,24,12],
 ['crack','初期き裂長さの比','%',5,85,22.5],
 ['young','梁のヤング率','GPa',10,500,125],['nu','ポアソン比','',0,.48,.34],
 ['turn','最大開口に達する時点 (%)','',10,90,70,'cycle'],
 ['endLoad','除荷後の残留開口比 (%)','',0,95,0,'cycle'],
 ['failure','き裂判定の損傷閾値','',.5,1,.98]
 ]],
 ['原子セルと欠陥',[
 ['a','格子定数','Å',3.3,4.8,3.615],['mass','原子質量','u',10,200,63.546],
 ['nx','面内単位胞数 / 軸','',4,12,4],['nz','厚さ方向の単位胞数','',4,16,5],
 ['layers','片側の可動原子層数','',1,10,1],
 ['void','空洞径・スリット幅の比','%',10,75,36,'flaw'],
 ['neighbor','近接判定距離 / a','',.73,1.15,.88],
 ['temperature','可動層の温度','K',0,1100,120],['seed','乱数シード','',1,2147483647,142]
 ]],
 ['開口履歴と調温',[
 ['bin','開口増分','Å',.04,.6,.25],['cap','MD 開口上限','Å',3,25,16],
 ['dt','MD 時間刻み','fs',.2,3,2],['prepare','予備緩和ステップ','',5,2000,80],
 ['ramp','変位付与ステップ','',1,1000,22],['hold','保持ステップ','',2,1000,38],
 ['average','反力平均ステップ','',1,500,20],['thermostat','速度再調整間隔','step',1,500,8]
 ]],end(128)]}
export const integers=new Set('steps limit n bins cut mesh bands iterations columns layersFE nx nz layers seed prepare ramp hold average thermostat'.split(' '))
export const entries=kind=>setup[kind].flatMap(g=>g[1])
export function material(kind,material){
 if(kind==='dft'){
   const [a,mesh,smear]=crystals[material]
   return {material,a,mesh,smear}
 }
 const [a,mass,young,nu]=metals[material]
 return {material,a,mass,young,nu}
}
export const defaults=kind=>({kind,...Object.fromEntries(entries(kind).map(([k,,,,,d])=>[k,d])),
 ...kind==='dft'?{method:'dft',material:'Si',load:1,shape:'circle',xc:'PBE',contours:''}:{method:'eam',material:'Cu',load:12,defect:'pore',cycle:false,autoElastic:true}})
export const signature=p=>JSON.stringify([p.material,p.method,p.xc,...setup.dft[1][1].map(([k])=>p[k])])
export const errors={
 elasticFit:'弾性定数が安定しません。基準格子定数またはポテンシャルを確認してください。',
 rate:'補正間隔と時間刻みの積を 10 fs 以下にしてください。',
 box:'原子セルを大きくしてください。',
 input:'入力範囲、形状、ファイルの種類を確認してください。',
 meshError:'分割数は 4 の倍数で指定し、孔を試験片内に収めてください。',
 dimensions:'長さは幅または片腕の厚さの 1.2 倍以上にしてください。',
 duration:'平均区間は保持時間と予備緩和時間の両方に収めてください。',
 grip:'片側に固定層を 2 層以上残してください。',
 unstable:'エネルギーの曲率が非正です。格子定数、標本間隔、k 点、カットオフを再検討してください。',
 range:'微視計算の範囲を超えました。変形区間数または MD 開口上限を増やすか、荷重を下げてください。',
 hot:'原子運動が不安定です。時間刻みと開口増分を下げてください。',
 slack:'初回の界面剛性が非正です。保持時間を延ばすか温度を下げてください。',
 balance:'力のつり合いが未収束です。増分数または反復上限を増やしてください。',
 scf:'SCF が未収束です。反復上限や混合率、追加バンド数を確認してください。',
 charge:'価電子数の保存を確認できません。',
 memory:'推定保存量が大きすぎます。分割数、原子数、増分数を下げてください。',
 numeric:'計算に失敗しました。条件とデータの読込を確認してください。'
}
export function issue(p){
 const d=p.kind==='dft'
 if(![d?'dft':'eam','nep'].includes(p.method)||!Object.hasOwn(d?crystals:metals,p.material)||
    !(p.load>0&&Number.isFinite(p.load)&&p.load<=(d?3:p.length*.35)))return 'input'
 for(const [k,,,min,max] of entries(p.kind))if(!Number.isFinite(p[k])||p[k]<min||p[k]>max||integers.has(k)&&!Number.isInteger(p[k]))return k
 if(p.length<1.2*p.height)return 'dimensions'
 if(d){
   if(!Object.hasOwn(shapes,p.shape)||!['LDA','PBE'].includes(p.xc)||typeof p.contours!=='string'||p.contours.length>30000)return 'input'
   if(p.n%4||p.shape==='circle'&&(Math.min(p.ycHole,100-p.ycHole)<=p.holeSize/2||Math.min(p.xcHole,100-p.xcHole)*p.length<=p.holeSize*p.height/2))return 'meshError'
   if(p.n**2*4*(p.steps+1)*84>180e6)return 'memory'
 }else{
   if(!validRate(p)||p.outer>1&&p.method!=='nep')return 'rate'
   if(p.autoElastic!==undefined&&typeof p.autoElastic!=='boolean')return 'input'
   if(!Object.hasOwn(flaws,p.defect)||typeof p.cycle!=='boolean')return 'input'
   if(p.average>Math.min(p.hold,p.prepare))return 'duration'
   if(p.nz-p.layers<2)return 'grip'
   if(4*p.nx*p.nx*p.nz*(1+p.cap/p.bin)*24>150e6)return 'memory'
 }
 return ''
}
export function clean(p){
 if(!['dft','md'].includes(p.kind))throw Error('input')
 const q=Object.fromEntries(Object.keys(defaults(p.kind)).map(k=>[k,p[k]]))
 if(p.kind==='md'){
   q.autoElastic=p.autoElastic===true
   if(p.outer!=null)q.outer=p.outer
 }
 if(issue(q))throw Error('input')
 return q
}
