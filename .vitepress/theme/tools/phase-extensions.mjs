// Extra inputs are kept separate from the v2 energy controls so that old
// links can select the original equations without supplying new parameters.
export const gasR=.00831446261815324 // kJ mol^-1 K^-1
export const extensions={
 solid:{
  title:'下面からの抜熱',formula:'J = b (T − T₀ + ΔTᵦ)',
  note:'下面を初期温度より ΔTᵦ だけ低い熱浴に接触させます。他の三辺は断熱です。b は下面の冷却曲線から決めます。',
  fields:{bathDrop:['熱浴との温度差 ΔTᵦ (K)',20,0,100,1],contact:['熱伝達係数 b',.5,0,2,.05]}
 },
 grain:{
  title:'粒界勾配の異方性',requires:'useGradient',formula:'κₓ = γw(1+δ)　κᵧ = γw(1−δ)',
  note:'全粒に共通の試料軸を仮定します。単一円形粒で δ の符号を反転し、粒の形状を比較できます。',
  fields:{grainAnis:['粒界異方性 δ',.35,-.7,.7,.05]}
 },
 recrystal:{
  title:'不均一な加工と回復',requires:'useStored',formula:'E(x,t) = E₀ [1 + β cos(2πx/N)] exp(−kt)',
  note:'加工粒の蓄積エネルギーを位置と時間で変えます。初期分布から β、等温保持中の回復曲線から k を決めます。',
  fields:{heterogeneity:['加工の不均一度 β',.6,0,1,.05],recovery:['回復速度 k',.01,0,.2,.001]}
 },
 spinodal:{
  title:'理想混合・正則溶体・Redlich–Kister',requires:'useLocal',
  formula:'G = RT[c ln c + (1−c) ln(1−c)] + c(1−c)[L₀ + L₁(2c−1)]',
  note:'L₀ と L₁ は混合エンタルピーに合わせます。両方をゼロにすると理想溶体、L₁ だけをゼロにすると正則溶体です。G を 1 kJ/mol で規格化します。',
  fields:{temperature:['温度 T (K)',800,300,1800,10],interaction:['L₀ (kJ/mol)',17,-5,25,.1],asymmetry:['L₁ (kJ/mol)',0,-5,5,.1]}
 },
 precip:{
  title:'析出相と母相の拡散速度差',formula:'M(x) = M₀ [1 + (r−1)h(s)]　s = min(1, max(0, (x+1)/2))',
  note:'析出相と母相の移動度比 r を指定します。格子面で調和平均を使い、界面を横切る溶質流束を保存します。',
  fields:{mobilityRatio:['析出相 / 母相の移動度比 r',.1,.01,1,.01]}
 },
 martensite:{
  title:'外部応力によるバリアント選択',formula:'fσ = −σ η',
  note:'一定の偏差応力に対応する有効係数です。応力の符号を変え、正のバリアントの面積率を比較できます。',
  fields:{stressBias:['外部応力の係数 σ',.08,-.3,.3,.01]}
 },
 order:{
  title:'温度履歴と規則化',requires:'useLocal',formula:'a(T) = a₀ (T−Tᶜ)/Tᶜ　T = T₀ + (T₁−T₀) t/t₁',
  note:'温度を線形に変えます。Tᶜ は二次係数がゼロになる温度です。6次式の共存温度とは一般に異なります。',
  fields:{temperature:['開始温度 T₀ (K)',1050,200,2000,10],finalT:['終了温度 T₁ (K)',500,200,2000,10],criticalT:['基準温度 Tᶜ (K)',1000,200,2000,10],slopeA:['係数 a₀',1.6,.1,3,.1]}
 },
 crack:{
  title:'異材層によるき裂の進展・停止',formula:'Gc(x) = r Gc　(|x/N − x₀| ≤ w/2)',
  note:'縦帯の内側だけ破壊靱性を変えます。格子面の係数を両側の平均とし、損傷の不可逆性を保ちます。',
  fields:{toughRatio:['層 / 母材の靱性比 r',2,.2,3,.1],layerX:['層中心 x₀',.48,.1,.9,.01],layerWidth:['層幅 / 試料幅 w',.12,.03,.4,.01]}
 },
 corrosion:{
  title:'過電圧による溶解駆動力',requires:'useDrive',formula:'Δfₑ = Δf + z F Δη / Gᵣ',
  note:'平衡電位からの過電圧を一様と仮定します。正の過電圧が溶解を促します。電位分布や電流密度は解きません。',
  fields:{overpotential:['過電圧 Δη (mV)',50,-150,150,5],valence:['反応電子数 z',2,1,4,1],scaleG:['基準エネルギー Gᵣ (kJ/mol)',100,50,300,5]}
 },
 oxidation:{
  title:'温度・酸素分圧と反応熱',requires:'useOxygen',
  formula:'ΔG = ΔH° − TΔS° − mRT ln(pO₂/p°)　p° = 1 bar',
  note:'初期値は 2Cu + ½O₂ → Cu₂O の 1,000 K 近傍の近似です。別の反応では生成物 1 mol あたりの ΔH°、ΔS°、酸素係数 m をそろえてください。',
  fields:{
   temperature:['初期温度 T₀ (K)',1000,300,2200,10],partialP:['酸素分圧 (bar)',1e-5,1e-50,100,'any'],
   enthalpy:['ΔH° (kJ/mol)',-167.688,-1500,500,.001],entropy:['ΔS° (J/mol/K)',-72.171,-600,300,.001],
   stoich:['酸素係数 m',.5,.1,4,.05],scaleG:['基準エネルギー Gᵣ (kJ/mol)',120,20,2000,5],
   thermal:['熱拡散と反応熱',{coupled:'連成',isothermal:'等温'}],
   diffusivity:['熱拡散係数 a*',.8,0,3,.05],heatCapacity:['有効熱容量 C* (kJ/mol/K)',2,.1,100,.1],
   lossRate:['放熱係数 λ',0,0,1,.01]
  }
 }
}
export function available(p){
 const key=extensions[p.mode].requires
 return (!key||p[key])&&(p.mode!=='crack'||p.useGradient||p.useFracture)
}
export const extended=p=>!!p.advanced&&available(p)
export function extraDefaults(mode){
 const entries=Object.entries(extensions[mode].fields)
 return {advanced:false,...Object.fromEntries(entries.map(([key,[,v]])=>[key,typeof v==='object'?Object.keys(v)[0]:v]))}
}
export function extraKeys(p){
 if(!extended(p))return []
 return Object.keys(extensions[p.mode].fields).filter(k=>p.thermal!=='isothermal'||!['diffusivity','heatCapacity','lossRate'].includes(k))
}
export function checkExtras(p){
 if(typeof p.advanced!=='boolean')throw Error('自由エネルギーの選択を確認してください。')
 for(const key of extraKeys(p)){
  const [name,preset,lo,hi]=extensions[p.mode].fields[key],v=p[key]
  if(typeof preset==='object'){
   if(!Object.hasOwn(preset,v))throw Error(name)
  }else if(!Number.isFinite(v)||v<lo||v>hi||(key==='valence'&&!Number.isInteger(v)))throw Error(name+' ('+lo+' – '+hi+')')
 }
 if(extended(p)&&p.mode==='order'&&Math.min(p.temperature,p.finalT)<p.criticalT*(1-1.5/p.slopeA))
  throw Error('a(T) が −1.5 以上になるように温度か係数を調整してください。')
}
export const reactionG=(p,T)=>p.enthalpy-T*(p.entropy/1000+p.stoich*gasR*Math.log(p.partialP))
export const equilibriumLogP=(p,T)=>(p.enthalpy-T*p.entropy/1000)/(p.stoich*gasR*T*Math.LN10)
export const dissolutionDrive=p=>p.useDrive?p.drive+(extended(p)?p.valence*.09648533212*p.overpotential/p.scaleG:0):0
export const orderT=(p,step)=>p.temperature+(p.finalT-p.temperature)*Math.min(1,step/p.steps)
export const landauA=(p,step)=>p.slopeA*(orderT(p,step)/p.criticalT-1)
