// Imported only by the phonon worker, separate from initial page assets.
import {datasets} from './phonons.mjs'
import HfO2 from './ifc/HfO2.json' with {type:'json'}
import Ge2Sb2Te5 from './ifc/Ge2Sb2Te5.json' with {type:'json'}

export function loadCell(id){
  if(id==='HfO2')datasets[id]=HfO2
  if(id==='Ge2Sb2Te5')datasets[id]=Ge2Sb2Te5
  if(!Object.hasOwn(datasets,id))throw RangeError()
  return datasets[id]
}
