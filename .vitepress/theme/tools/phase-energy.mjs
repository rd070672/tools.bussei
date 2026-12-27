import {extended} from './phase-extensions.mjs'

// The same catalogue drives the switches, active coefficients and validation.
// The elastic selector keeps its historical 'off' / 'fixed' / 'periodic' values.
const barrier=['useBarrier','二重井戸','Wφ²(1−φ)²','barrier']
const gradient=['useGradient','界面勾配','κ|∇φ|²/2','kappa']
const grains=[
 ['useLocal','粒内・粒間の競合','γ/w [(1−S)²/4 + Σ(i<j) ηᵢ²ηⱼ²]','gamma','width'],
 ['useGradient','粒界勾配','γw Σᵢ|∇ηᵢ|²/2','gamma','width']
]
export function terms(p){
 const elastic=['elastic','弾性',p.elastic==='fixed'?'Bq²/2':'q · (δFₑₗ/δq)/2','elastic','strength']
 const advanced=extended(p)
 switch(p.mode){
 case 'grain':return [grains[0],advanced?['useGradient','粒界勾配','Σᵢ[κₓ(∂ₓηᵢ)²+κᵧ(∂ᵧηᵢ)²]/2','gamma','width']:grains[1],elastic]
 case 'recrystal':return [...grains,['useStored','加工による蓄積',advanced?'E(x,t) Σ(old) h(ηᵢ)':'E Σ(old) h(ηᵢ)','stored'],elastic]
 case 'crack':return [
  ['useStrain','せん断弾性','G [(1−d)² + 10⁻⁴] |∇u|²/2','shear','load'],
  ['useFracture','破壊・局所',advanced?'G꜀(x) w(d)/(Cℓ)':'G꜀ w(d)/(Cℓ)','law','gc','length'],
  ['useGradient','破壊・勾配',advanced?'G꜀(x) ℓ |∇d|²/C':'G꜀ ℓ |∇d|²/C','law','gc','length']]
 case 'corrosion':return [
  ['useDrive','溶解の駆動力',advanced?'Δfₑ h(φ)':'Δf h(φ)','drive'],
  ['useMix','濃度と相の結合','A [c − s − (1−s)h(φ)]²/2','curvature','sat','diffusion'],
  barrier,gradient]
 case 'oxidation':return [
  advanced?['useOxygen','酸化反応・酸素','A(c−c₀)²/2 + ΔG h(φ)/Gᵣ','curvature','uptake','oxygen','diffusion']:
  ['useOxygen','酸化反応・酸素','A c²/2 + Aνcₑ h(φ)','curvature','uptake','equilibrium','oxygen','diffusion'],
  barrier,['useGradient','界面勾配・異方性','∇φ · K∇φ/2','kappa','anisotropy','axis'],
  ['useExpansion','体積膨張・弾性','B [(R−1)h(φ)]²/2','pbr','bulk']]
 case 'solid':return [
  barrier,['useGradient','界面勾配','κφ |∇φ|²/2','phaseK'],
  ['useDrive','過冷却による駆動','−F h(φ)/3','driving','sensitivity'],
  ['useMix','溶質の分配','c²/(2q)','k'],
  ['useSoluteGradient','濃度勾配','κc |∇c|²/2','soluteK']]
 default:return [
  advanced&&p.mode==='spinodal'?['useLocal','化学自由エネルギー','G(c,T)']:
  ['useLocal','化学自由エネルギー',p.well==='sixth'?'av²/2 + bv⁴/4 + gv⁶/6':'av²/2 + bv⁴/4','well',...(advanced&&p.mode==='order'?[]:[p.a==null?'quad':'a']),...(p.well==='sixth'?['quartic6','sixth']:['quartic'])],
  ['useGradient','勾配','κ|∇v|²/2','kappa'],elastic]
 }
}
export const enabled=(p,key)=>key==='elastic'?p.elastic!=='off':p[key]
export function switches(p){
 return Object.fromEntries(terms(p).filter(([key])=>key!=='elastic').map(([key])=>[key,true]))
}
export function activeCoefficients(p){
 const keys=terms(p).filter(([key])=>enabled(p,key)).flatMap(row=>row.slice(3))
 return [...new Set(keys)].filter(k=>k!=='axis'||p.anisotropy!==0)
}
export function checkTerms(p){
 for(const key of Object.keys(switches(p)))if(typeof p[key]!=='boolean')throw Error('自由エネルギーの選択を確認してください。')
 if(!terms(p).some(([key])=>enabled(p,key)))throw Error('自由エネルギーを1項以上選択してください。')
}
