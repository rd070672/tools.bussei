import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {singlePointSettings,energyResult,energyColumns,energyFields,hullDistance,phaseKey} from '../.vitepress/theme/tools/crystal-ai/energy.mjs'
import {cellCards} from '../.vitepress/theme/tools/crystal-ai/cellFacts.mjs'
import {build} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {prepareStructure} from '../.vitepress/theme/tools/dft/import.mjs'
import {problem} from '../.vitepress/theme/tools/dft/analysis.mjs'
const model=(...symbols)=>({atoms:symbols.map(s=>({s}))})
const cell=model('Ge','Te','Te','Ge')
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b].join(', '))

test('Crystal cards merge only when all displayed lattice parameters, volume and count agree',()=>{
  const base=[[3,0,0],[0,4,0],[0,0,5]],raw={base,atoms:[{}]}
  const standard={number:1,base,count:1}
  assert.equal(cellCards(raw,null).length,1)
  assert.equal(cellCards(raw,{...standard,base:[[3.000001,0,0],base[1],base[2]]}).length,1)
  assert.equal(cellCards(raw,{...standard,count:2}).length,2)
  assert.equal(cellCards(raw,{...standard,base:[base[1],base[0],base[2]]}).length,2)
  assert.equal(cellCards(raw,{...standard,base:[[3,0,0],[1,4,0],base[2]]}).length,2)
})

test('Single point mesh, spin and seed reach the DFT settings and exported energy fields',()=>{
  const base=prepareStructure(build({params:[3,3,3,90,90,90],sites:[['Fe',0,0,0]]}))
  assert.deepEqual(singlePointSettings(base,0,'auto',0),base)
  for(const spin of ['on','off']){
    const p=singlePointSettings(base,3,spin,1.5)
    assert.equal(problem(p),'')
    assert.equal(p.mesh,3)
    assert.equal(p.spin,spin==='on')
    assert.equal(p.moment,spin==='on'?1.5:0)
    const fields=energyFields(energyResult({p,step:{energy:-100,it:4},converged:true},1))
    assert.deepEqual(fields.slice(4),[3,p.spin,p.smear,p.moment])
  }
  assert.throws(()=>singlePointSettings(base,9,'on',1))
  assert.equal(problem(singlePointSettings(base,1,'on',999)),'moment')
})

test('GeTe: normalize the converged internal energy from the primitive cell to the generated cell',()=>{
  const sites=[]
  for(const [s,x] of [['Ge',0],['Te',.5]])for(const [i,j,k] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]])sites.push([s,x+i,j,k])
  const raw=build({params:[6,6,6,90,90,90],sites})
  const p=prepareStructure(raw)
  assert.equal(problem(p),'')
  assert.equal(p.structure.sites.length,2)
  const result={p,converged:true,step:{energy:-327,free:-328,it:15}}
  const r=energyResult(result,raw.atoms.length)
  assert.equal(r.atom,-163.5)
  assert.equal(r.total,-1308)
  assert.equal(energyFields(r).length,energyColumns.split(',').length)
  assert.ok(energyFields(null).every(x=>x==null))
  assert.equal(energyResult({...result,converged:false},8),null)
  assert.equal(energyResult(result,7),null)
  assert.equal(energyResult({...result,step:{energy:NaN}},8),null)
})

test('Known phases are indexed by reduced composition, never by generated energy',()=>{
  const phases=JSON.parse(readFileSync(new URL('../src/public/chemeleon2/screen-v1/hull.json',import.meta.url)))
  assert.equal(phaseKey(cell),phaseKey(model('Te','Ge')))
  assert.equal(phaseKey(model('O','Hf','O')),'O2Hf1')
  assert.deepEqual(phases[phaseKey(cell)].map(([sg,e])=>[sg,e]),[['R3m',0],['Fm-3m',20.337],['Pnma',48.181]])
  assert.throws(()=>phaseKey({atoms:[{s:'O',occ:.5}]}))
})

test('Convex envelope uses atomic fractions, competing polymorphs and the candidate',()=>{
  const inputs='Ge,-2\nTe,-4\nGeTe,-3.05\nGe2Te,-3\nGeTe2,-4'
  const d=hullDistance(cell,-3.4,inputs)
  close(d.floor,-3.5)
  close(d.above,100)
  for(const phase of d.mixture)close(phase.fraction,.5)
  close(hullDistance(cell,-3.7,inputs).above,0)
  close(hullDistance(cell,-3.7,inputs+'\nGeTe,-3.75').above,50)
  close(hullDistance(model('Al','Cu','O','O'),-3,'Al -1\nCu -3\nO -2\nAlO -3\nCuO -4').above,500)
  close(hullDistance(model('Si'),-1,'Si,-2\nSi,-3').above,2000)
  for(const bad of ['Ge,-3','Ge,-1\nTe,','Ge,-1\nTe,NaN','Ge,-1\nTe,-1\nGeSe,-4'])assert.throws(()=>hullDistance(cell,-2,bad))
})

test('Parity figures cover validation data and distinguish the external bulk comparison',()=>{
  const dir=new URL('../src/public/chemeleon2/screen-v1/',import.meta.url)
  const meta=JSON.parse(readFileSync(new URL('manifest.json',dir)))
  const rows=readFileSync(new URL('validation.csv',dir),'utf8').trim().split('\n').slice(1)
  assert.equal(rows.length,5)
  const map={gap:0,mag:1,'bulk-ml':2,density:3}
  for(const line of rows){
    const [name,net,source,unit,n,mae,rmse,r2]=line.split(',')
    assert.ok(+rmse>=+mae&&+r2<=1&&unit)
    if(name==='bulk'){
      assert.equal(source,'DFT')
      assert.equal(+n,348)
    }else{
      assert.equal(+n,meta[net].n[map[name]])
      assert.ok(Math.abs(+mae-meta[net].mae[map[name]])<1e-5)
    }
    assert.ok(readFileSync(new URL(name+'.png',dir)).length>1000)
  }
})
