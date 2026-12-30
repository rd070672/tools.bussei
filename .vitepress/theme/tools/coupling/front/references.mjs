// Same independent reference cells even when the macroscopic run changes.
export const referenceKey=p=>JSON.stringify([p.metal,!!p.nep,p.outer||1,p.lattice,p.dilation,p.mass,p.tm,
 p.dt,p.seed,p.neighbor,p.qLow,p.qHigh])
export function referenceData(p,s){
 const keys=['thermalK','thermalSD','deltaU','qCrystal','qMelt','refT','refN']
 if(!p.autoHeat||!keys.every(k=>Number.isFinite(s?.[k])))return null
 return {key:referenceKey(p),values:Object.fromEntries(keys.map(k=>[k,s[k]]))}
}
