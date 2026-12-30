export const materials=['Si','Ge','SiGe']
export const species={Si:['Si','Si'],Ge:['Ge','Ge'],SiGe:['Si','Ge']}
export function material(name){
 const [a,b]=species[name],mass={Si:28.085,Ge:72.63}
 return {material:name,mA:mass[a],mB:mass[b],a:{Si:5.431,Ge:5.658,SiGe:5.5445}[name]}
}
export const groups=[
 ['格子と初期振動',[
 ['cells','単位胞数 / 軸','',3,8,3],
 ['a','格子定数','Å',5,6,5.431],
 ['mA','副格子 A の質量','u',10,150,28.085],
 ['mB','副格子 B の質量','u',10,150,28.085],
 ['temperature','初期イオン温度','K',0,1200,180],
 ['seed','乱数シード','',1,2147483647,29],
 ['prepare','予備緩和ステップ','',0,2000,100],
 ['thermostat','予備調温間隔','step',1,200,10],
 ['initial','初期相対変位','Å',-.32,.32,.135],
 ['velocity','初期相対速度','km/s',-2,2,0]
 ]],
 ['電子励起パルス',[
 ['cold','基準電子温度 kᵦT','eV',.01,.35,.06],
 ['hot','励起電子温度 kᵦT','eV',.05,1.5,.65],
 ['strength','励起の最大重み','',0,1,1],
 ['onset','励起開始','fs',0,5000,55],
 ['duration','パルス全幅','fs',4,5000,180],
 ['delay','パルス間隔','fs',1,5000,210,'double'],
 ['second','第2パルスの重み','',0,1,1,'double']
 ]],
 ['DFT と力の補正',[
 ['spacing','相対変位の標本間隔','Å',.01,.15,.08],
 ['cut','平面波カットオフ','Ry',20,100,30],
 ['mesh','k 点分割数 / 軸','',1,6,2],
 ['bands','追加バンド数','',4,40,12],
 ['mix','電荷密度混合率','',.01,1,.5],
 ['iterations','SCF 反復上限','',2,200,70],
 ['tolerance','SCF 収束閾値','',1e-8,.0001,1e-5]
 ]],
 ['時間積分と保存',[
 ['dt','MD 時間刻み','fs',.1,2,1],
 ['steps','MD ステップ数','',2,5000,512],
 ['stride','原子配置の保存間隔','step',1,500,4]
 ]]
]
export const entries=groups.flatMap(g=>g[1])
export const ints=new Set('cells seed prepare thermostat cut mesh bands iterations steps stride'.split(' '))
export const defaults=()=>({...Object.fromEntries(entries.map(([k,,,,,v])=>[k,v])),...material('Si'),
 method:'nep',pulse:'single',xc:'PBE'})
export const presets=['Si・単一パルス','Ge・二重パルス','規則 SiGe・持続励起']
export function preset(i){
 return {...defaults(),...material(materials[i]),...[{},{pulse:'double',temperature:120,duration:120,delay:185,steps:800},
 {pulse:'steady',temperature:240,steps:640,initial:.11}][i]}
}
export const errors={
 input:'入力条件またはデータ形式を確認してください。',
 temperatureRange:'励起電子温度は基準電子温度以上に設定してください。',
 pulse:'パルスが観測時間に入りません。励起開始、間隔、時間刻みを確認してください。',
 memory:'推定保存量が大きすぎます。原子数やステップ数を下げるか保存間隔を広げてください。',
 scf:'電子状態が未収束です。高い電子温度では追加バンド数を増やし、反復上限と混合率も確認してください。',
 charge:'価電子数の保存を確認できません。',
 outside:'変位が補正範囲を超えました。振幅や温度を下げてください。',
 numeric:'計算が不安定です。時間刻みと振幅を確認してください。',
 load:'計算データを読み込めませんでした。'
}
export function issue(p){
 if(!materials.includes(p.material)||!['nep','tersoff'].includes(p.method)||
   !['single','double','steady'].includes(p.pulse)||!['PBE','LDA'].includes(p.xc))return 'input'
 for(const [k,,,lo,hi] of entries)if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi||(ints.has(k)&&!Number.isInteger(p[k])))return k
 if(p.cold>p.hot)return 'temperatureRange'
 if(p.pulse!=='steady'&&p.onset+(p.pulse==='double'?p.delay:0)+p.dt>=p.steps*p.dt)return 'pulse'
 if(p.stride>p.steps)return 'stride'
 if((1+Math.ceil(p.steps/p.stride))*8*p.cells**3*40>175e6)return 'memory'
 return ''
}
export function clean(raw){
 const p=Object.fromEntries(Object.keys(defaults()).map(k=>[k,raw[k]]))
 if(issue(p))throw Error('input')
 return p
}
export const signature=p=>JSON.stringify([p.material,p.a,p.spacing,p.cut,p.mesh,p.xc,p.bands,p.cold,p.hot,p.iterations,p.mix,p.tolerance])
