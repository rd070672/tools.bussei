import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {example,names,route,check,analyze,csv} from '../.vitepress/theme/tools/mae/path.mjs'
import {ionLevels,localScan,shell} from '../.vitepress/theme/tools/mae/spinor.mjs'
import {settings,forceScan} from '../.vitepress/theme/tools/mae/force.mjs'
import {inputs,parseOutput} from '../.vitepress/theme/tools/mae/qe.mjs'
import {norm,unit,cart,det} from '../src/public/tools/crystal/cell.mjs'
import initial from '../.vitepress/theme/tools/mae/fe.json' with {type:'json'}

const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const fe=example('Fe'),path=route(fe.base,12,true)
test('Direct-space arcs preserve all waypoints, including non-cubic directions',()=>{
  for(const n of [4,5,8,12,16,31,181]){
    const base=example('Co').base,points=route(base,n)
    assert.equal(points.length,n)
    const labels=points.filter(p=>p.label)
    assert.deepEqual(labels.map(p=>p.label),['[100]','[001]','[111]','[100]'])
    assert.deepEqual(labels[2].m,unit(cart(base,[1,1,1])))
    points.forEach((p,i)=>{close(norm(p.m),1);if(i)assert.ok(p.angle>points[i-1].angle)})
  }
  assert.deepEqual(path[0].m,[1,0,0])
  for(const n of [3,4.5,182,NaN])assert.throws(()=>route(fe.base,n))
})
test('Free d shell splits into j = 3/2 and 5/2, independent of quantization axis',()=>{
  for(const {m} of path)ionLevels(new Float64Array(25),0,1,m).forEach((e,i)=>close(e,i<4?-1.5:1))
})
test('All five cells close, cubic equivalents agree and removing SOC eliminates anisotropy',()=>{
  for(const key of Object.keys(names)){
    const raw=check(example(key)),p=route(raw.base,8,['Fe','Ni'].includes(key)),yig=key==='YIG'
    const es=localScan(raw,p,yig)
    close(es.at(-1),es[0])
    assert.ok(Math.max(...es)-Math.min(...es)>1e-8)
    if(['Fe','Ni','YIG'].includes(key))close(es[0],es[p.findIndex(x=>x.label==='[001]')])
    localScan(raw,p,yig,0).forEach((e,i,a)=>close(e,a[0]))
    if(yig){
      assert.equal(raw.atoms.length,160)
      assert.equal(raw.atoms.filter(a=>shell(a,true)?.[1]<0).length,16)
      assert.equal(raw.atoms.filter(a=>shell(a,true)?.[1]>0).length,24)
    }
  }
})
test('Signed K and unit conversion are independent of offset and endpoint drift',()=>{
  for(const model of ['axial','cubic']){
    const base=example('YIG').base
    const es=path.map(({m:[x,y,z]})=>-32-1e-4*(model==='axial'?1-z*z:x*x*y*y+y*y*z*z+z*z*x*x))
    es[es.length-1]+=1e-6
    const result=analyze(path,es,base,model)
    close(result.k,-100*160.2176634/det(base))
    close(result.rms,0)
    close(result.closure,1,1e-8)
    assert.equal(csv(result).split('\n').length,13)
  }
})
test('QE vector constraints, opposite Fe sublattices and convergence checks',()=>{
  const yig=example('YIG')
  const files=inputs(yig,path,true,{moment:40,ry:90,k:3,lambda:1})
  assert.equal(files.length,12)
  const c=files[path.findIndex(p=>p.label==='[001]')].text
  assert.match(c,/noncolin=.true., lspinorb=.true./)
  assert.match(c,/angle1\(1\)=180/)
  assert.match(c,/angle1\(2\)=0/)
  assert.match(c,/fixed_magnetization\(3\)=40/)
  const out='convergence has been achieved\n!    total energy = -2.0 Ry\n total magnetization = 1.0 0.0 0.0 Bohr mag/cell\nJOB DONE.'
  close(parseOutput(out,[1,0,0]),-27.211386246)
  assert.throws(()=>parseOutput(out,[0,0,1]))
  assert.throws(()=>parseOutput(out.slice(0,-10),[1,0,0]))
})
test('Spin-polarized plane-wave SCF and spinor energy at zero SOC',()=>{
  const wasm=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const p=settings(fe,{mesh:2,cut:600,moment:2.2,xc:'PBE',smear:.15})
  const r=forceScan(wasm,p,path,0)
  assert.ok(Math.abs(r.step.moment)>.01)
  r.energies.forEach(e=>close(e,r.step.energy))
})
test('Reproduce the displayed Fe scan with projected spin-orbit coupling',()=>{
  const wasm=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const r=forceScan(wasm,settings(fe,initial.options),path,initial.soc)
  assert.equal(initial.count,path.length)
  r.energies.forEach((e,i)=>close(e,initial.energies[i],1e-8))
  close(r.energies[0],r.energies[path.findIndex(p=>p.label==='[001]')])
  assert.ok(Math.max(...r.energies)-Math.min(...r.energies)>1e-7)
})
