// Only macroscopic geometry, load program and beam elastic properties
// can change without changing a sampled traction/opening trajectory.
export const trajectoryKey=p=>JSON.stringify([p.material,p.method,p.outer||1,p.defect,
  p.a,p.mass,p.nx,p.nz,p.layers,p.void,p.neighbor,p.temperature,p.seed,
  p.bin,p.cap,p.dt,p.prepare,p.ramp,p.hold,p.average,p.thermostat])
export const complete=(p,bank)=>Object.keys(bank).length>=2&&bank[Object.keys(bank).length-1].traction===0
export function replay(bank){
 const records=[]
 return {records,next(){const x=bank[records.length];if(!x)throw Error('range');records.push(x);return x},
  counts:()=>({forceCalls:0,fastSteps:0})}
}
