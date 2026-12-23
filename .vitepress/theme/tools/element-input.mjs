import {periodicElement} from './xray.mjs'
import data from './xray-data.json' with {type:'json'}
export const atoms=data.map(([s],i)=>periodicElement(s,i))
const aliases=new Map(atoms.flatMap(a=>[a.symbol.toLowerCase(),a.name,String(a.z)].map(key=>[key,a])))
export const lookup=text=>aliases.get(text.trim().normalize('NFKC').toLowerCase())
export const splitElements=text=>text.split(/[\s,、，]+/).filter(Boolean)
export function outside(e){
 const r=e.currentTarget.getBoundingClientRect()
 return e.target===e.currentTarget&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)
}
