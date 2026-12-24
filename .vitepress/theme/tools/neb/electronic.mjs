import {calculate} from '../dft/scf.mjs'
import {dimensions,gridCount,cell} from '../dft/crystal.mjs'
import {sphereRadius} from '../dft/projection.mjs'
import {pdos} from '../dft/spectra.mjs'
import {parameters} from './images.mjs'
import {setup} from './band.mjs'

export function summarize(r,site){
  const {density,n}=r,m=gridCount(n),dims=dimensions(n)
  // Fractional w planes use the same ordering as the DFT density export.
  const nz=dims[2],rho=Array(nz).fill(0)
  for(let j=0;j<m;j++)rho[j%nz]+=(density[j]+(density[j+m]??0))*nz/m
  const spectrum=key=>{
    const {tracks}=pdos(r,[site],key,.15,6,-1,false)
    return tracks[0].points.map(([x,y],i)=>[x,y-(tracks[1]?.points[i][1]??0)])
  }
  return {dims,rho,total:spectrum('total'),local:spectrum('spd'),mu:r.step.mu,radius:r.radius}
}
export function compareElectronic(wasm,images,options,indices,site,emit){
  const {settings}=setup(images,{...options,method:'scan'})
  if(images.some(image=>image.base.flat().some((x,j)=>Math.abs(x-images[0].base.flat()[j])>1e-8)))throw Error('variable')
  const results=[]
  const radius=Math.min(...indices.map(i=>sphereRadius(cell(parameters(images[i],settings)))))
  for(const i of indices){
    emit({stage:'point',i})
    const r=calculate(wasm,parameters(images[i],settings),emit,null,Infinity,false,radius)
    if(!r.converged)throw Error('scf')
    const info=summarize(r,site)
    if(results.length&&info.dims.some((x,j)=>x!==results[0].dims[j]))throw Error('grid')
    results.push({...info,i,delta:info.rho.map((v,j)=>[j/info.rho.length,v-(results[0]?.rho[j]??v)])})
  }
  return results
}
