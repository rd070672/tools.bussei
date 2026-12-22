import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calculate,defaults} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cell,fields} from '../.vitepress/theme/tools/dft/crystal.mjs'

const module=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
function fixture(spin){
  const w=new WebAssembly.Instance(module,{env:Math}).exports
  w.reset()
  const dims=[18,24,32],n=dims.reduce((a,b)=>a*b),c=cell(defaults())
  const {xyz,ionic}=fields(c,dims),input=w.buffer(n*spin),output=w.buffer(n*spin)
  const view=(p,m)=>new Float64Array(w.memory.buffer,p,m)
  function put(x){
    const p=w.buffer(x.length)
    view(p,x.length).set(x)
    return p
  }
  w.grid(dims[0],c.volume,spin,put(xyz),put(ionic),input,output,dims[1],dims[2],0)
  return {w,n,put,view,input,output,volume:c.volume}
}

test('Energy-only and full potential passes agree for both spin counts and functionals',()=>{
  for(const spin of [1,2]){
    const {w,n,input,view}=fixture(spin)
    const full=w.buffer(2),energy=w.buffer(2),rho=view(input,n*spin)
    for(let j=0;j<rho.length;j++)rho[j]=.06+.025*Math.cos(j*.0031)
    for(const pbe of [0,1]){
      w.potential(pbe,full)
      w.energies(pbe,energy)
      assert.deepEqual(view(full,2),view(energy,2))
    }
  }
})

test('Sparse orbital FFT matches full transforms for real and complex coefficients on a mixed-radix grid',()=>{
  for(const complex of [0,1]){
    const {w,n,put,view,output,volume}=fixture(1)
    const indices=[0,1,31,33,2305,2307,n-32,n-1]
    const ids=w.buffer(indices.length/2)
    new Int32Array(w.memory.buffer,ids,indices.length).set(indices)
    const re=new Float64Array(n),im=new Float64Array(n)
    indices.forEach((k,i)=>{re[k]=Math.cos(i);im[k]=complex*Math.sin(i)})
    const coefficients=put([re,im].flatMap(a=>indices.map(k=>a[k])))
    const b=w.create(indices.length,1,0,ids,0,0,0,coefficients,0,0)
    const a=put(re),d=put(im),e=put(im.map(t=>-t)),f=put(re)
    w.realSpace(a,d)
    w.realSpace(e,f)
    w.density(b,0,put([volume]),complex)
    const real=view(a,n),imag=view(e,n)
    assert.deepEqual(view(output,n),real.map((x,i)=>x*x+imag[i]*imag[i]))
  }
})

test('Rejected relaxation trials keep exact SCF metrics and skip spectral postprocessing',()=>{
  const p={...defaults(),mesh:1,cut:16,task:'volume'}
  const full=calculate(module,p)
  assert.ok(full.converged)
  const trial=calculate(module,p,undefined,null,full.step.free)
  const {volume,step,converged}=full
  assert.deepEqual(trial,{p,volume,step,converged})
  assert.ok(full.transitions&&full.density&&full.levels[0].weights)
})
