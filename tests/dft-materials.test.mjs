import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadCell} from '../.vitepress/theme/tools/dft/large-cells.mjs'
import {frequencies,phonons} from '../.vitepress/theme/tools/dft/phonons.mjs'
import {vibrations,phononDOS} from '../.vitepress/theme/tools/dft/thermal.mjs'
import {validateSOC,examples} from '../.vitepress/theme/tools/dft/soc.mjs'
import {scan} from '../.vitepress/theme/tools/dft/hall.mjs'
import {figure6} from '../.vitepress/theme/tools/dft/figure6.mjs'
import {viewerInput} from '../.vitepress/theme/tools/md/viewer.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'
import {materials,compare,join} from '../src/public/tools/crystal/surface.mjs'
import {exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {problem} from '../.vitepress/theme/tools/dft/analysis.mjs'
import {plan} from '../.vitepress/theme/tools/dft/scf.mjs'

const close=(x,y,t=1e-6)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y)
test('Phonopy 4.14 frequency checks, tensor NAC and vacancy instability',()=>{
  const hf=loadCell('HfO2'),gst=loadCell('Ge2Sb2Te5')
  const q=[.25,.25,.25]
  close(frequencies(hf,q).at(-1),22.329410508)
  close(frequencies(hf,[.5,0,0])[0],2.57602865)
  close(frequencies(hf,[1/64,0,0])[0],-.05489813)
  const path=phonons('HfO2',hf.mass,true,2)
  assert.equal(path[0].frequencies.length,36)
  assert.notDeepEqual(path[0].frequencies,path.at(-1).frequencies)
  close(frequencies(gst,q)[0],-.17450609)
  close(frequencies(gst,[.5,0,0]).at(-1),4.26331396)
  const v=vibrations({material:'Ge2Sb2Te5',mass:gst.mass,steps:2,n:4,nac:false,lo:0,hi:100,step:10})
  assert.equal(v.dispersion[0].frequencies.length,27)
  assert.equal(v.rows,null)
  const dos=phononDOS(v.modes,.1)
  assert.ok(dos[0][0]<0)
  close(dos.reduce((s,x)=>s+x[1],0)*(dos[1][0]-dos[0][0]),27-3/64,1e-5)
})
test('SOC hr weights conserve Berry sum and match the zero-temperature sum',()=>{
  for(const id of ['Co2MnGa','Fe']){
    const data=JSON.parse(fs.readFileSync('src/public/tools/dft/'+id+'.json'))
    assert.deepEqual(validateSOC(data,id).meshes,examples[id].grids)
    assert.throws(()=>validateSOC(data,'Fe3GeTe2'))
    const values=scan({mode:'soc',temperature:0},data.grids[examples[id].grids.at(-1)])
    close(values[100][1],id==='Fe'?-1078.60478:1554.73498,1e-4)
    close(values[100][3],0)
    data.grids[examples[id].grids[0]][0][1]+=1
    assert.throws(()=>validateSOC(data,id))
  }
  assert.equal(figure6(0),163)
  assert.ok(figure6(.335)>800)
  assert.throws(()=>figure6(1.01))
})
test('MgO/Fe junction and both slabs retain cell and vacuum at the default cutoff',()=>{
  const lookup=name=>materials.find(m=>m.name===name)
  const m=compare(lookup('MgO'),lookup('Fe'),1).find(v=>v.s.surface.hkl==='001'&&v.f.surface.hkl==='001')
  const model=join(m,{ns:6,nf:6,ts:0,tf:0,gap:2.1,vacuum:15,du:0,dv:0})
  for(const name of ['combined','substrate','film']){
    const p=fromText(exportPOSCAR(model[name]),false)
    assert.equal(p.structure.sites.length,model[name].atoms.length)
    assert.equal(problem(p),'')
    assert.deepEqual(plan({...p,cut:24}).n,[18,18,216])
    assert.ok(plan(p).n[2]>=216)
    close(p.structure.A[2][2]*p.a,34.79625)
  }
})
test('MD replicates the actual Cu basis and sends unsupported species to coordinate analysis',()=>{
  const cu='Cu\n1\n3.61 0 0\n0 3.61 0\n0 0 3.61\nCu\n4\nDirect\n0 0 0\n.5 .5 0\n0 .5 .5\n.5 0 .5'
  const {motion}=viewerInput(cu)
  assert.equal(motion.count,256)
  const sim=simulation(motion)
  close(sim.frame().r[3],1.805)
  sim.advance(10)
  assert.ok(Number.isFinite(sim.frame().stats.temperature))
  assert.equal(viewerInput(cu.replaceAll('Cu','Si')).motion.potential,'sw')
  assert.equal(viewerInput(cu.replaceAll('Cu','Fe')).motion.potential,'fs')
  const {frames}=viewerInput(cu.replaceAll('Cu','Pt'))
  assert.equal(frames[0].atoms[0].el,'Pt')
  assert.equal(frames[0].atoms.length,32)
  assert.ok(Math.min(...frames[0].L)>6.2)
  assert.equal(viewerInput(cu.replace('0 3.61 0','1 3.61 0')).frames[0].L,null)
})
