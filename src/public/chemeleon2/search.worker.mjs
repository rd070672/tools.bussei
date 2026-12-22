import {loadCSP} from './csp.mjs'
import {loadScreen,descriptor,proposals} from './screen.mjs'

let model,screen
async function read(path){
  const response=await fetch(new URL(path,import.meta.url))
  if(!response.ok)throw Error('download')
  return response.arrayBuffer()
}
self.onmessage=async({data})=>{
  const {seed,count,steps,atom}=data
  try{
    screen??=await loadScreen(read)
    const plans=atom?Array.from({length:count},()=>({atom})):proposals(screen,data)
    if(!plans.length){postMessage({error:'pool'});return}
    model??=await loadCSP(read,fraction=>postMessage({fraction}))
    for(let i=0;i<count;i++){
      const plan=plans[i%plans.length],atoms=plan.atom
      let nextPreview=0
      const frames=model.sample(atoms,seed+i,steps,(step,snapshot)=>{
        const now=performance.now()
        const show=now>=nextPreview||step===steps
        if(show)nextPreview=now+100
        postMessage({step,i,atoms,snapshot:show?snapshot:undefined})
      })
      const {base,coords}=frames.at(-1)
      const prediction=atoms.every(z=>screen.meta.elements[z-1])?
        screen.structure(descriptor(atoms,base,coords)):null
      postMessage({frames,seed:seed+i,i,prediction})
    }
    postMessage({done:true})
  }catch(error){postMessage({error:model?'sampling':'loading'})}
}
