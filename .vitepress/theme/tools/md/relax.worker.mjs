import {relaxFilm} from './relax.mjs'

self.onmessage=({data:{p,meta,frame}})=>{
 try{self.postMessage(relaxFilm(p,meta,frame))}
 catch(e){self.postMessage({error:e.message})}
}
