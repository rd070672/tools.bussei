export const symbols=['Al','Si','Ni','Cu','Ge']
export function engine(wasm,weights){
 const {memory,address,evaluate}=new WebAssembly.Instance(wasm,{env:Math}).exports
 const view=(i,n)=>new Float64Array(memory.buffer,address(i),n)
 if(weights.length!==17086)throw Error('weights')
 view(0,weights.length).set(weights)
 return function compute(r,box,species){
   const n=r.length/3
   if(!Number.isInteger(n)||n<1||n>65536||box.length!==3||!box.every(v=>v>12&&v<=1000))throw Error('box')
   const types=new Int32Array(memory.buffer,address(4),n)
   if(typeof species==='string')types.fill(symbols.indexOf(species))
   else if(species.length===n)types.set(species)
   else throw Error('input')
   view(1,r.length).set(r)
   if(evaluate(n,...box))throw Error('numeric')
   const force=view(2,r.length).slice(),atomEnergy=view(3,n).slice(),virial=view(5,1)[0]
   const potential=atomEnergy.reduce((s,x)=>s+x,0)
   if(!Number.isFinite(virial+potential))throw Error('numeric')
   return {force,atomEnergy,virial,potential}
 }
}
export async function loadNEP(){
 const [w,b]=await Promise.all([fetch(new URL('./nep.wasm',import.meta.url)),fetch('/tools/nep89-5.bin')])
 if(!w.ok||!b.ok)throw Error('weights')
 return engine(await WebAssembly.compile(await w.arrayBuffer()),new Float64Array(await b.arrayBuffer()))
}
