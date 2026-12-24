import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {example,names,route,suggestedPath,check,analyze,csv} from '../.vitepress/theme/tools/mae/path.mjs'
import {ionLevels,localScan,shell} from '../.vitepress/theme/tools/mae/spinor.mjs'
import {settings,forceScan} from '../.vitepress/theme/tools/mae/force.mjs'
import {cell} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {norm,unit,cart,det} from '../src/public/tools/crystal/cell.mjs'
import initial from '../.vitepress/theme/tools/mae/fe.json' with {type:'json'}

const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const fe=example('Fe'),path=route(fe.base,12,'cubic',true)
test('Direct-space arcs preserve all waypoints, including non-cubic directions',()=>{
  for(const n of [4,5,8,12,16,31,181]){
    const base=example('Co').base,points=route(base,n)
    assert.equal(points.length,n)
    const labels=points.filter(p=>p.label)
    assert.deepEqual(labels.map(p=>p.label),['[0001]','[10−10]','[11−20]','[0001]'])
    unit(cart(base,[2,1,0])).forEach((x,i)=>close(labels[1].m[i],x))
    unit(cart(base,[1,1,0])).forEach((x,i)=>close(labels[2].m[i],x))
    labels.forEach((p,i)=>close(p.angle,[0,90,120,210][i]))
    points.forEach((p,i)=>{close(norm(p.m),1);if(i)assert.ok(p.angle>points[i-1].angle)})
  }
  assert.deepEqual(path[0].m,[1,0,0])
  for(const n of [3,4.5,182,NaN])assert.throws(()=>route(fe.base,n))
})
test('Free d shell splits into j = 3/2 and 5/2, independent of quantization axis',()=>{
  for(const {m} of path)ionLevels(new Float64Array(25),0,1,m).forEach((e,i)=>close(e,i<4?-1.5:1))
})
test('Equiatomic B2 FeCo uses two explicit sites and the cubic magnetization path',()=>{
  const raw=example('FeCo')
  assert.deepEqual(raw.atoms.map(({s,p})=>[s,p]),[['Fe',[0,0,0]],['Co',[.5,.5,.5]]])
  close(det(raw.base),2.86**3)
  assert.equal(suggestedPath(raw.base),'cubic')
  assert.deepEqual(route(raw.base,4).map(p=>p.label),['[100]','[001]','[111]','[100]'])
  const p=settings(raw,{mesh:2,cut:600,moment:4.8,xc:'PBE',smear:.15})
  assert.deepEqual(cell(p).atoms.map(a=>a.symbol),['Fe','Co'])
})
test('All example cells close, cubic equivalents agree and removing SOC eliminates anisotropy',()=>{
  for(const key of Object.keys(names)){
    const raw=check(example(key)),p=route(raw.base,8,suggestedPath(raw.base,['Fe','Ni'].includes(key)),['Fe','Ni'].includes(key)),yig=key==='YIG'
    const es=localScan(raw,p,yig)
    close(es.at(-1),es[0])
    assert.ok(Math.max(...es)-Math.min(...es)>1e-8)
    if(['Fe','Ni','FeCo','YIG'].includes(key))close(es[0],es[p.findIndex(x=>x.label==='[001]')])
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
test('Select the path from the metric, preserve conventional cubic axes and export the actual reference',()=>{
  const ga=example('Fe3GaTe2')
  assert.deepEqual(['Fe','Ga','Te'].map(s=>ga.atoms.filter(a=>a.s===s).length),[6,2,4])
  close(ga.base[0][0],4.0794);close(ga.base[2][2],16.0904)
  for(const key of ['Co','Fe3GeTe2','Fe3GaTe2'])assert.equal(suggestedPath(example(key).base),'hex')
  const p=route(ga.base,4)
  const acute=ga.base.map((v,i)=>i===1?v.map(x=>-x):v)
  assert.deepEqual(route(acute,4),p)
  const result=analyze(p,[0,.001,.001,0],ga.base,'axial')
  assert.ok(csv(result).includes('E_minus_0001_ueV_cell'))
  close(result.k,160217.6634/det(ga.base))
  assert.equal(suggestedPath(fe.base,true),'cubic')
  assert.equal(suggestedPath(example('YIG').base),'cubic')
  assert.equal(route(fe.base,4,'diagonal',true)[1].label,'[110]')
  assert.equal(suggestedPath([[2,0,0],[0,2,0],[0,0,4]]),'tetragonal')
  assert.equal(suggestedPath([[2,0,0],[0,3,0],[0,0,4]]),'axes')
  assert.throws(()=>route(fe.base,4,'hex'))
})
test('The Fe3GaTe2 example can freeze Ga 3d without changing imported cells',()=>{
  const ga=example('Fe3GaTe2')
  const options={mesh:1,cut:200,moment:10,xc:'PBE',smear:.10}
  const trial=cell(settings(ga,{...options,gaQ3:true}))
  const regular=cell(settings(ga,options))
  assert.equal(trial.atoms.find(a=>a.symbol==='Ga').q,3)
  assert.equal(regular.atoms.find(a=>a.symbol==='Ga').q,13)
  assert.equal(regular.ne-trial.ne,20)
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
  const history=[]
  const r=forceScan(wasm,settings(fe,initial.options),path,initial.soc,event=>{
    if(event.stage==='iteration')history.push(event.step)
  })
  assert.ok(history.length>1)
  assert.equal(history.length,r.step.it)
  history.forEach((step,i)=>{assert.equal(step.it,i+1);assert.ok(Number.isFinite(step.energy))})
  assert.equal(initial.count,path.length)
  r.energies.forEach((e,i)=>close(e,initial.energies[i],1e-8))
  close(r.energies[0],r.energies[path.findIndex(p=>p.label==='[001]')])
  assert.ok(Math.max(...r.energies)-Math.min(...r.energies)>1e-7)
})
