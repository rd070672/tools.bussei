import {parseFormula} from './formula.mjs'

// Full occupancies. Literature sites and approximate aspect ratios guide
// the projection; the CSP output supplies the volume and displacements.
export const prototypes=[
  {formula:'Fe3GaTe2',group:194,z:2,ratio:16.0904/4.0794,
    sites:[['Fe','e',[0,0,.67296]],['Fe','c'],['Ga','d'],['Te','f',[0,0,.09053]]]},
  {formula:'Cu2ZnSnS4',group:82,z:2,ratio:2,
    sites:[['Cu','a'],['Cu','c'],['Zn','d'],['Sn','b'],['S','g',[.7562,.2434,.12821]]]}
]
export function prototypeFor(group,atom){
  const key=ids=>ids.slice().sort((a,b)=>a-b).join()
  return prototypes.find(p=>p.group===group&&key(parseFormula(p.formula,p.z).atom)===key(atom))
}
