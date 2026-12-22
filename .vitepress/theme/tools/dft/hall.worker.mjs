import {integrateTB,parseTB} from './wannier.mjs'
import {dirac,scan} from './hall.mjs'
self.onmessage=({data:p})=>{
  try{
    const m=p.mode==='tb'?parseTB(p.text):null
    const rows=m?integrateTB(m,p.mesh,p.plane,progress=>self.postMessage({progress})):p.mode==='dirac'?dirac(p):p.weights
    self.postMessage({values:scan(p,rows),n:m?.n??p.n,volume:m?.V??p.volume,ef:p.ef})
  }catch(e){self.postMessage({error:e.message})}
}
