import {vibrations} from './thermal.mjs'
import {loadCell} from './large-cells.mjs'
self.onmessage=({data})=>{
  try{
    const cell=loadCell(data.material)
    if(data.speciesMass)data.mass=cell.symbols.map(s=>data.speciesMass[s])
    self.postMessage({result:vibrations(data)})
  }
  catch(e){self.postMessage({error:e.message})}
}
