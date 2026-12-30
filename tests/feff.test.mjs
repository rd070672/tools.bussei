import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {example,presets,cluster,readModel,inputs,defaults} from '../.vitepress/theme/tools/feff/structure.mjs'
import {countFor,factorsFor,repeatModel} from '../.vitepress/theme/tools/feff/supercell.mjs'
import {exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {dftXYZ} from '../.vitepress/theme/tools/dft/xafs.mjs'
import {defaults as dft} from '../.vitepress/theme/tools/dft/scf.mjs'
import {finiteCluster,extractCluster} from '../.vitepress/theme/tools/local-cluster.mjs'
import {elapsed,stage} from '../.vitepress/theme/tools/feff/progress.mjs'
import {launch,localMessage} from '../.vitepress/theme/tools/feff/local.mjs'
import {measurement,measuredTransform,differentiate,omitted,initial,calculate,meanCurve,transform,table,contribution} from '../.vitepress/theme/tools/feff/spectra.mjs'
import {readZip,jobFor,inputZip,exportPlots} from '../.vitepress/theme/tools/feff/archive.mjs'
import {unzipSync,strFromU8,zipSync,strToU8} from 'fflate'

test('BCC and tilted hexagonal lattice images, not limited to a 3 by 3 by 3 block',()=>{
 const iron=cluster(example('fe'),0,8)
 assert.equal(iron.length,169)
 assert.equal(iron.filter(a=>Math.abs(a.r-2.4795)<.0001).length,8)
 const hex=example('fgt')
 assert.equal(hex.atoms.filter(a=>a.s==='Fe').length,6)
 assert.equal(hex.atoms.length,12)
 assert.ok(Math.abs(cluster(hex,4,8)[1].r-4.0794/Math.sqrt(3))<1e-6)
 const gst=example('gst')
 assert.deepEqual(['Ge','Sb','Te'].map(s=>gst.atoms.filter(a=>a.s===s).length),[72,72,180])
 assert.equal(cluster(gst,0,3.02).filter(t=>t.s==='Te').length,6)
})
test('DFT primitive cubic, relaxed and hexagonal lattice vectors in Å',()=>{
 for(const [m,d] of [['Si',5.431*Math.sqrt(3)/4],['Fe',2.866*Math.sqrt(3)/2],['C',2.46/Math.sqrt(3)]]){
  const settings=dft(m)
  for(const scale of [1,1.03]){
   const x=readModel(dftXYZ({...settings,a:settings.a*scale}))
   assert.ok(Math.abs(cluster(x,0,4)[1].r-d*scale)<1e-7,m)
  }
 }
})
test('MD XYZ retains the current box, unwrapped positions, and finite boundaries',()=>{
 const f='2\nLattice="10 0 0 0 10 0 0 0 10" Properties=species:S:1:pos:R:3:mass:R:1\nFe -0.5 0 0 55\nGa 11.5 0 0 69'
 const c=cluster(readModel(f),0,4)
 assert.equal(c.length,2);assert.ok(Math.abs(c[1].r-2)<1e-8)
 assert.equal(cluster(readModel(f.replace(/Lattice="[^"]+"/,'')),0,4).length,1)
 assert.throws(()=>readModel(f+'\n'+f))
 assert.throws(()=>readModel('2\nxyz\nFe NaN 0 0\nC 1 1 1'))
})
test('FEFF input retains absorber and excludes FMS from path expansion',()=>{
 const p={...defaults,edge:'L3',polarization:'0,0,2'}
 const model=example('fgt'),jobs=inputs(model,8,p)
 assert.match(jobs.xanes,/FMS 7 0/)
 assert.match(jobs.xanes,/POLARIZATION 0.00000000 0.00000000 1.00000000/)
 assert.doesNotMatch(jobs.exafs,/FMS /)
 assert.match(jobs.exafs,/EDGE L3/)
 assert.match(jobs.exafs,/POTENTIALS\n0 52 Te/)
 assert.match(jobs.exafs,/ATOMS\n0.0000000 0.0000000 0.0000000 0 Te/)
 assert.throws(()=>inputs(model,0,{...p,rpath:9}))
 assert.throws(()=>inputs(model,0,{...p,polarization:'0 0 0'}))
 assert.throws(()=>jobFor(model,[0,8],[1,1],p,'test'))
 const files=unzipSync(inputZip(jobFor(model,[8],[1],p,'test')))
 assert.equal(strFromU8(files['site0/xanes/feff.inp']),jobs.xanes)
})
test('No extrapolation of different site grids or nonmonotone input',()=>{
 assert.deepEqual(meanCurve([{weight:1,rows:[[0,2],[1,4],[2,6]]},{weight:2,rows:[[.5,0],[2.5,4]]}],1),[[.5,1],[1,2],[2,4]])
 assert.throws(()=>table('1 2\n1 3',2))
 const out=transform(Array.from({length:241},(_,i)=>[3+i*.05,Math.sin(2*(3+i*.05)*2.4)]),'hann')
 assert.equal(out.reduce((a,b)=>a[1]>b[1]?a:b)[0],2.4)
})
test('Fe first path agrees with Larch feffpath using linear interpolation and nonzero corrections',()=>{
 const {sites}=readZip(readFileSync(new URL('../src/public/tools/feff/fe.zip',import.meta.url)))
 const p={s02:.86,sigma2:.004,dr:.015,e0:1.5}
 const expected=[-.02495827,-.05705992,-.01090317]
 for(const [i,k] of [3,6,10].entries())assert.ok(Math.abs(contribution(sites[0].paths[0],k,p)-expected[i])<1e-8)
})
for(const p of presets)test(p.id+' • FEFF 10 SCF, raw chi.dat and independent sum of feffNNNN.dat',()=>{
 const {sites,job}=readZip(readFileSync(new URL('../src/public/tools/feff/'+p.id+'.zip',import.meta.url)))
 assert.deepEqual(job.model,example(p.id))
 assert.deepEqual(sites.map(s=>s.weight),p.weights)
 assert.deepEqual(sites.map(s=>s.index),p.sites)
 assert.equal(job.p.edge,'K')
 const counts={fe:[32],fgt:[84,51],gst:[7,6,6],hematite:[126],magnetite:[77,81],zirconia:[277]}[p.id]
 assert.deepEqual(sites.map(s=>s.paths.length),counts)
 for(const s of sites){
  const r=calculate([s],initial)
  const calc=r.oscillations.filter(([k])=>k>=3).map(row=>row[2])
  const ref=s.chi.filter(([k])=>k>=3).map(row=>row[1])
  const used={fe:[32],fgt:[82,48],gst:[7,6,6],hematite:[100],magnetite:[72,61],zirconia:[224]}[p.id]
  assert.equal(r.count,used[sites.indexOf(s)])
  assert.equal(calc.length,ref.length)
  const error=Math.hypot(...ref.map((x,i)=>x-calc[i]))/Math.hypot(...ref)
  assert.ok(error<.003,'relative L2 error '+error)
  assert.ok(r.near.length>60&&r.far.length>150)
  assert.ok(r.ft.flat().every(Number.isFinite))
  assert.ok(contribution(s.paths[0],5,{...initial,s02:0})===0)
  const one=calculate([s],initial,new Set(s.paths.slice(1).map(t=>t.key)),s.paths[0].key)
  assert.equal(one.count,1)
  assert.ok(one.oscillations.every((a,i)=>a[1]===one.selected[i][1]))
 }
 const r=calculate(sites,initial)
 const ix=100
 const mean=sites.reduce((v,s)=>v+calculate([s],initial).oscillations[ix][1]*s.weight,0)/sites.reduce((v,s)=>v+s.weight,0)
 assert.ok(Math.abs(r.oscillations[ix][1]-mean)<1e-9)
 if(p.id==='fe')assert.ok(Math.abs(r.ft.reduce((a,b)=>a[1]>b[1]?a:b)[0]-2.24)<.03)
})

const archive=id=>readFileSync(new URL('../src/public/tools/feff/'+id+'.zip',import.meta.url))

test('Fermi reference uses k=0, averages absolute photon energies and preserves the site shift',()=>{
 const {sites}=readZip(archive('fgt'))
 const r=calculate(sites,initial),reverse=calculate([...sites].reverse(),initial)
 assert.ok(Math.abs(r.ef-(2*7117.4644394037+7118.5066347712)/3)<1e-8)
 assert.deepEqual(r.near,reverse.near)
 assert.deepEqual(r.derivative,reverse.derivative)
 const s=sites[0],one=calculate([s],initial)
 assert.ok(one.near.some(([x])=>x===0))
 const shifted=calculate([s],{...initial,axis:'absolute',shift:2})
 assert.equal(shifted.near[0][0],s.near[0][0]+2)
 assert.deepEqual(differentiate([[0,0],[1,1],[3,9],[6,36]]),[[1,2],[3,6]])
})
test('Preview of an omitted path is weighted and independent of the sum',()=>{
 const {sites}=readZip(archive('fgt'))
 const path=sites[1].paths.find(p=>!p.used)
 const r=calculate(sites,initial,omitted(sites),path.key)
 assert.deepEqual(r.oscillations,calculate(sites,initial).oscillations)
 assert.ok(r.selected.some(([,y])=>Math.abs(y)>1e-6))
 for(const [k,y] of r.selected)assert.ok(Math.abs(y-contribution(path,k,initial)*k*k/3)<1e-10)
 const invalid=calculate(sites,{...initial,e0:-10,kmax:16})
 assert.match(invalid.ftError,/有効範囲/)
 assert.ok(!invalid.ft.length&&invalid.oscillations.length&&invalid.near.length)
})
test('Finite XYZ respects boundaries, declared property order and extracted MD center',()=>{
 const xyz='2\nLattice="5 0 0 0 5 0 0 0 5" pbc="F F F" Properties=id:I:1:species:S:1:pos:R:3\n1 Ge 0 0 0\n2 Te 3 0 0'
 const model=readModel(xyz)
 assert.equal(model.base,null)
 assert.equal(cluster(model,0,8).length,2)
 assert.throws(()=>readModel(xyz.replace('F F F','F T T').replace(/Lattice="[^"]+"/,'')))
 assert.throws(()=>cluster(readModel('3\nfinite\nFe 0 0 0\nC 2 0 0\nC 2 0 0'),0,8),/重なる/)
 const frames=[{atoms:[{key:7,el:'Ge',r:[0,0,0]},{key:9,el:'Te',r:[3,0,0]}]}]
 const local=extractCluster(frames,[{i:0}],{center:1,gap:5,radius:4})
 assert.ok(cluster(readModel(local.texts[0]),0,8).length>2)
 const {text,index}=finiteCluster(local,0)
 const list=cluster(readModel(text),index,8)
 assert.equal(list.length,2)
 assert.equal(list[0].s,'Te')
 assert.equal(list[1].r,3)
})
test('FEFF input accepts a different order of equivalent neighbours but checks every atom and card',()=>{
 const files=unzipSync(archive('fe'))
 const key='site0/exafs/feff.inp'
 const rows=strFromU8(files[key]).replaceAll('\r','').split('\n')
 const center=rows.indexOf('ATOMS')+1
 const [absorber,a,b]=rows.slice(center,center+3)
 const load=lines=>readZip(zipSync({...files,[key]:strToU8(lines.join('\r\n'))}))
 const swapped=rows.slice()
 swapped.splice(center+1,2,b,a)
 assert.equal(load(swapped).sites[0].paths.length,32)
 for(const atoms of [[a,absorber,b],[absorber,a,a],[absorber,b,a.replace(/^-?\d+\.\d+/,'1.2345678')]]){
  const wrong=rows.slice()
  wrong.splice(center,3,...atoms)
  assert.throws(()=>load(wrong),/FEFF 入力/)
 }
 assert.throws(()=>load(swapped.map(line=>line==='EDGE K'?'EDGE L3':line)),/FEFF 入力/)
})
test('Reject mismatched FEFF files before plotting',()=>{
 const files=unzipSync(archive('fe'))
 const key='site0/xanes/xmu.dat'
 assert.throws(()=>readZip(zipSync({...files,[key]:files['site0/exafs/xmu.dat']})),/対応/)
 assert.throws(()=>readZip(zipSync({...files,[key]:strToU8(strFromU8(files[key]).replace('Z=26','Z=27'))})),/吸収元素/)
 assert.throws(()=>readZip(zipSync({...files,'site0/exafs/feff0001.dat':files['site0/exafs/feff0002.dat']})),/経路/)
})
test('Measurements do not shift missing CSV columns. Quoted comparison labels stay in a single column',()=>{
 assert.deepEqual(measurement('# norm\nE,mu\n1,2\n2,4D-1'),[[1,2],[2,.4]])
 for(const s of ['1,,3\n2,4','1,2,3\n2,4','1,2\n2,','1,2\n2,NaN'])assert.throws(()=>measurement(s))
 const bytes=exportPlots([{id:'test',x:'E',y:'mu',lines:[{label:'Fe,"1"',rows:[[1,2]]}]}],{})
 assert.equal(strFromU8(unzipSync(bytes)['test-1.csv']),'E,"Fe,""1"" / mu"\n1,2')
})
test('Headings in any language are skipped, and measured chi(k) uses the calculated window',()=>{
 for(const head of ['エネルギー,吸収','\uFEFF"エネルギー (eV)","μ"','χ\t値'])assert.deepEqual(measurement(head+'\n1,2\n2,4'),[[1,2],[2,4]])
 assert.deepEqual(measurement('\uFEFF1,2\n2,4'),[[1,2],[2,4]])
 for(const s of ['NaN,2\n1,2\n2,4','エネルギー,吸収\n1,NaN\n2,3'])assert.throws(()=>measurement(s))
 const p={kmin:3,kmax:12,power:2,window:'hann'},rows=Array.from({length:300},(_,i)=>[i*.05,i?Math.sin(2*2.2*i*.05)/(i*.05)**2:0])
 const peak=measuredTransform(rows,p).reduce((a,b)=>b[1]>a[1]?b:a)
 assert.ok(Math.abs(peak[0]-2.2)<.021)
 assert.equal(measuredTransform(rows.filter(([k])=>k<11),p),null)
})
test('Messages from the local helper are shown in Japanese with the failed step',()=>{
 assert.match(localMessage('FEFF10 is busy'),/別の FEFF10 計算/)
 assert.equal(localMessage('1/2  EXAFS  ·  pot  exafs: pot failed (-9)'),'FEFF10 の pot が異常終了しました（EXAFS、終了コード -9）。構造と計算条件を確認してください。 1/2  EXAFS  ·  pot')
 assert.match(localMessage('1/1  XANES  ·  ff2x  SCF convergence not confirmed. Check the cluster and SCF radius.'),/^SCF の収束を確認できません/)
 assert.equal(localMessage('unexpected'),'unexpected')
})
test('A cancelled local calculation never loads a late result',async t=>{
 const controller=new AbortController(),requests=[]
 t.mock.method(globalThis,'fetch',async url=>{
  requests.push(url.split('/').at(-1))
  return Response.json({id:'42',status:'running'})
 })
 await assert.rejects(launch({},'key',()=>controller.abort(),controller.signal),/中止/)
 assert.deepEqual(requests,['start','cancel'])
})

test('Local progress maps the existing module messages to the actual absorber and phase',()=>{
 const indices=[4,0]
 const first=stage('1/2  EXAFS  ·  rdinp',indices)
 assert.equal(first.atom,5)
 assert.deepEqual(first.phases.map(p=>p.done),[0,0])
 const scf=stage('1/2 XANES · pot',indices)
 assert.equal(scf.size,18)
 assert.deepEqual(scf.phases.map(p=>p.done),[18,3])
 assert.equal(scf.phases[1].active,true)
 const next=stage('2/2  EXAFS  ·  atomic',indices)
 assert.equal(next.atom,1)
 assert.deepEqual(next.phases.map(p=>p.done),[2,0])
 assert.equal(stage('起動中',indices),null)
 assert.equal(stage('3/2 XANES · pot',indices),null)
 assert.equal(elapsed(3662.2),'1:01:02')
})

test('Fe and Zr oxide reference sites have the expected symmetry multiplicities and oxygen neighbors',()=>{
 for(const [id,sizes,neighbors] of [['hematite',[12,18],[6]],['magnetite',[24,32],[4,6]],['zirconia',[4,8],[7]]]){
  const model=example(id),spec=presets.find(p=>p.id===id),symbol=id==='zirconia'?'Zr':'Fe'
  assert.deepEqual([symbol,'O'].map(s=>model.atoms.filter(a=>a.s===s).length),sizes)
  for(const [j,i] of spec.sites.entries()){
   assert.equal(model.atoms[i].s,symbol)
   const shell=cluster(model,i,2.4).slice(1)
   assert.equal(shell.length,neighbors[j])
   assert.ok(shell.every(t=>t.s==='O'))
  }
 }
 assert.deepEqual(presets.find(p=>p.id==='magnetite').weights,[1,2])
})
test('Exact target atom counts and supercell input survive XYZ, POSCAR and FEFF ZIP handoffs',()=>{
 assert.deepEqual(factorsFor(example('fe'),54),[3,3,3])
 assert.deepEqual(factorsFor(example('fgt'),192),[4,4,1])
 assert.throws(()=>factorsFor(example('fe'),55))
 assert.throws(()=>factorsFor(example('fe'),46))
 assert.throws(()=>countFor(example('fe'),[20,20,20]))
 assert.throws(()=>repeatModel(readModel('1\nfinite\nFe 0 0 0'),[2,2,2]))
 const models=[readModel(dftXYZ(dft('Fe'))),...presets.map(p=>example(p.id))]
 for(const source of models){
  const nx=[2,3,2],m=repeatModel(source,nx),n=source.atoms.length
  const restored=readModel(exportPOSCAR(m))
  assert.equal(m.atoms.length,n*12)
  assert.equal(restored.atoms.length,n*12)
  const signature=(model,i)=>cluster(model,i,8).map(t=>t.s+':'+t.r.toFixed(6)).sort()
  assert.deepEqual(signature(source,0),signature(m,n*11))
  assert.deepEqual(signature(source,0),signature(restored,0))
  const files=unzipSync(inputZip(jobFor(m,[n*11],[1],defaults,'Supercell')))
  const j=JSON.parse(strFromU8(files['job.json']))
  assert.equal(j.model.atoms.length,n*12)
  assert.equal(j.sites[0].index,n*11)
  assert.deepEqual(j.model.base,m.base)
  assert.equal(strFromU8(files['site0/exafs/feff.inp']).split('\nATOMS\n')[1].trim().split('\n').length-1,signature(source,0).length)
 }
})
