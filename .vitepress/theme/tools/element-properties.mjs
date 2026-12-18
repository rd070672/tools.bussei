import { weights } from './weights.mjs'
import { periodicElement } from './xray.mjs'

// elements.json fields 0–10 from PubChem PUG periodic table with one exception.
// Lr configuration and first ionization energy from NIST (see tool-elements.md).
// Fields 11–12 from pymatgen-core 2026.12.15 periodic_table.json (see /tools/pymatgen-license.txt).
export const properties = [
  ['mass','標準原子量',''], ['density','密度','g/cm³'], ['melt','融点','K'], ['boil','沸点','K'],
  ['rho','電気抵抗率','Ω·m'], ['heat','熱伝導率','W/(m·K)'],
  ['radius','ファンデルワールス半径','pm'], ['chi','電気陰性度','Pauling'],
  ['ion','第一イオン化エネルギー','eV'], ['affinity','電子親和力','eV']
]
export function readElements(data) {
  return Object.entries(data).map(([s,row],i)=>{
    const [english,config,chi,radius,ion,affinity,oxidation,state,melt,boil,density,rho,heat]=row
    const phase={Solid:'固体',Gas:'気体',Liquid:'液体','Expected to be a Gas':'気体（予測）','Expected to be a Solid':'固体（予測）'}[state]
    return {...periodicElement(s,i),english,phase,oxidation,config:config
        .replace(/\]/,'] ')
        .replace(/([spdf])(\d+)/g,(_,orbital,n)=>orbital+n.replace(/\d/g,i=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[i]))
        .replace('(predicted)','（予測）').replace('(calculated)','（計算）'),
      mass:weights[s]??null,chi,radius,ion,affinity,density,rho,heat,
      // C and As sublime at ambient pressure. Helium requires pressure to solidify.
      melt:['C','As','He'].includes(s)?null:melt,boil:['C','As'].includes(s)?null:boil}
  })
}
export function format(value) {
  if(value==null) return '—'
  return value!==0 && (Math.abs(value)<0.001 || Math.abs(value)>=1e5)?value.toExponential():String(value)
}
export function mapProperty(atoms,key) {
  const [,label,unit]=properties.find(([id])=>id===key)
  const vals=atoms.map(a=>a[key]).filter(Number.isFinite)
  const min=Math.min(...vals), max=Math.max(...vals)
  const log=key==='rho'
  const scale=log?Math.log: v=>v
  const elements=atoms.map(a=>{
    const val=a[key],missing=val==null
    const share=missing?0:(scale(val)-scale(min))/(scale(max)-scale(min))
    const full=format(val)
    const reading=full.length<=7?full:val.toExponential(2).replace('e+','e')
    return {...a,missing,reading,caption:'　'+label+(missing?'（未収録）':' '+full+' '+unit),
      tile:missing?'var(--vp-c-bg-soft)':'color-mix(in srgb, var(--accent) '+(4+share*39)+'%, var(--vp-c-bg))'}
  })
  return {min,max,log,elements}
}
