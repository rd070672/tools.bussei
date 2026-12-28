import {constrain,groupPlans} from './symmetry.mjs'
import {loadCSP} from './csp.mjs'
import {loadScreen,descriptor,proposals,rankSubstitutions} from './screen.mjs'

export function createSearch(read,postMessage,prepareFormula){
  let model,screen
  return async data=>{
    const {seed,count,steps,atom}=data
    const constrained=data.group&&(atom||data.plans)
    try{
      const project=constrained?await prepareFormula(data):null
      if(constrained&&!project)return
      screen??=await loadScreen(read)
      const plans=data.plans?rankSubstitutions(screen,data):(atom?[{atom}]:data.group?groupPlans(screen,data):proposals(screen,data))
      if(!plans.length){postMessage({error:'pool'});return}
      model??=await loadCSP(read,fraction=>postMessage({fraction}))
      // Rank the full substitution pool, then spend one generation per plan.
      // A failed projection or a rejected structure still uses its slot.
      const limit=data.plans?Math.min(count,plans.length):count
      let attempts=0
      for(let i=0;i<limit;i++){
        attempts++
        const plan=plans[i%plans.length],atoms=plan.atom
        let nextPreview=0
        const frames=model.sample(atoms,seed+i,steps,(step,snapshot)=>{
          const now=performance.now()
          const show=now>=nextPreview||step===steps
          if(show)nextPreview=now+100
          postMessage({step,i,atoms,formula:plan.formula,snapshot:show?snapshot:undefined})
        })
        if(data.group){
          try{frames[frames.length-1]=project?project(frames.at(-1),seed+i,plan):constrain(frames.at(-1),data.group)}
          catch{continue}
        }
        const {base,coords,atom:finalAtoms}=frames.at(-1)
        const prediction=finalAtoms.every(z=>screen.meta.elements[z-1])?
          screen.structure(descriptor(finalAtoms,base,coords)):null
        postMessage({frames,seed:seed+i,i,prediction,formula:plan.formula})
      }
      postMessage({done:true,attempts})
    }catch(error){postMessage({error:model?'sampling':'loading'})}
  }
}
