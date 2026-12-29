import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as q from '../.vitepress/theme/tools/sqs.mjs'
test('shell multiplicities include periodic images and exact HCP degeneracy',()=>{
 for(const [kind,z] of Object.entries({fcc:[12,6,24],bcc:[8,6,12],hcp:[12,6,2],sc:[6,12,8],diamond:[4,12,12]})){
  const {links}=q.prepare({...q.init(),kind})
  assert.deepEqual(links.map(x=>x.zc),z)
 }
})
test('B2 has only unlike neighbors with alpha=-1 and D=1',()=>{
 const {g,links}=q.prepare({...q.init(1),parts:'1 1',shells:1})
 const atoms=Uint8Array.from(g.pos,(_,i)=>i%2)
 const report=q.evaluate(g,links,q.countsByShell(g,links,atoms))
 assert.equal(report.error,1)
 assert.deepEqual(report.shells[0].pairs.map(x=>x.alpha),[1,-1,1])
})
test('swap statistics match recount, including repeated neighbors',()=>{
 for(const i of [0,1,2,3,4]){
  const {g,links,atoms}=q.prepare({...q.init(i),shells:6})
  const C=q.countsByShell(g,links,atoms),rng=q.random(42)
  for(let l=0;l<80;l++){
   q.swap(g,links,C,atoms,l%g.n,Math.floor(rng()*g.n))
   assert.deepEqual(C,q.countsByShell(g,links,atoms))
  }
 }
})
test('reproducible searches preserve composition and best including initial',()=>{
 for(const method of ['sample','anneal','greedy']){
  const p={...q.init(2),method,steps:300}, {g,initial,links}=q.prepare(p)
  let last=Infinity
  const a=q.search(p,'',r=>{assert.ok(r.error<=last);last=r.error})
  assert.deepEqual(a,q.search(p))
  assert.ok(a.error<initial.error)
  assert.equal(a.error,q.evaluate(g,links,q.countsByShell(g,links,a.best)).error)
  assert.deepEqual(g.counts,g.names.map((_,i)=>a.best.filter(x=>x===i).length))
 }
})
test('POSCAR roundtrip, wrong cell rejection, ATAT site probabilities',()=>{
 for(let i=0;i<5;i++){
  const {g,atoms}=q.prepare(q.init(i)),file=q.poscar(g,atoms)
  assert.deepEqual(q.parsePoscar(g,file),atoms)
  assert.throws(()=>q.parsePoscar(g,file.replace('1.0\n','2.0\n')))
  assert.equal(q.rndstr(g).trim().split('\n').length,g.base.length+6)
 }
 const {g}=q.prepare(q.init())
 assert.match(q.rndstr(g),/Cu=0.5000+,Ni=0.5000+/)
})
test('composition rounding, bounds, self-image rejection and zero error termination',()=>{
 const p=q.init()
 assert.deepEqual(q.configuration({...p,parts:'3 7'}).counts,[32,76])
 for(const opts of [{nx:1},{nx:16,ny:16},{parts:'1 0'},{elements:'Fe Fe'},{shells:8},{steps:50001},{steps:2001,method:'sample'}])assert.throws(()=>q.prepare({...p,...opts}))
 const {g}=q.prepare(p),a=q.search(p)
 assert.equal(a.error,0)
 assert.equal(q.search(p,q.poscar(g,a.best)).step,0)
})
test('short range order interpretation and 1 to 100 seed selection',()=>{
 for(let i=1;i<=100;i++){
  const seen=Array.from({length:99},(_,j)=>q.nextSeed(i,()=>j/99+.001))
  assert.equal(new Set(seen).size,99)
  assert.ok(seen.every(x=>x>=1&&x<=100&&x!==i))
 }
 for(const seed of [0,101])assert.throws(()=>q.prepare({...q.init(),seed}))
 assert.match(q.pairMeaning({alpha:-.2,i:0,j:1}),/異種が隣/)
 assert.match(q.pairMeaning({alpha:-.2,i:0,j:0}),/同種が集/)
 assert.match(q.pairMeaning({alpha:.2,i:0,j:1}),/異種が離/)
 assert.match(q.pairMeaning({alpha:.001,i:0,j:1}),/理想/)
})
import {binaryModel,example,sampleFive,targetOne} from '../.vitepress/theme/tools/binary-sqs.mjs'
test('Fe-20 at.% Si, 54 sites, reproduce all three nearest-neighbor pair counts',()=>{
 for(let seed=1;seed<=100;seed++){
  const input=example(0,seed),{g,links}=binaryModel(input)
  assert.deepEqual(g.names,['Fe','Si'])
  assert.deepEqual(g.counts,[43,11])
  for(const [t,count] of [[0,70],[-.1131,78],[.1152,62]]){
   const r=targetOne(input,t)
   assert.equal(r.ab,count)
   assert.equal(r.nearest,true)
   const pairs=q.countsByShell(g,links,r.atoms)
   assert.equal(pairs[0][1],count)
   assert.equal(r.atoms.filter(x=>x===1).length,11)
   assert.ok(Math.abs(r.alpha-q.evaluate(g,links,pairs).shells[0].pairs[1].alpha)<1e-12)
  }
 }
})
test('Binary random samples and target generation preserve composition and cell',()=>{
 for(let i=0;i<5;i++){
  const input=example(i,99),model=binaryModel(input),{g,links}=model
  const batch=sampleFive(model,99)
  assert.deepEqual(batch.map(x=>x.seed),[99,100,1,2,3])
  assert.deepEqual(batch,sampleFive(model,99))
  for(const r of [...batch,targetOne(input,-.1),targetOne(input,.1)]){
   assert.equal(r.atoms.filter(x=>x===0).length,g.counts[0])
   assert.ok(Math.abs(r.alpha-q.evaluate(g,links,q.countsByShell(g,links,r.atoms)).shells[0].pairs[1].alpha)<1e-12)
   assert.deepEqual(q.parsePoscar(g,q.poscar(g,r.atoms)),r.atoms)
  }
 }
 for(const patch of [{percent:0},{percent:100},{B:'Fe'},{A:'Fe Cu'}])assert.throws(()=>binaryModel({...example(),...patch}))
 for(const alpha of [NaN,2,-2,''])assert.throws(()=>targetOne(example(),alpha))
 assert.ok(targetOne(example(),-.9).alpha>=-11/43-1e-12)
 // Tetrahedra of nearest neighbors frustrate close-packed lattices, not bcc.
 const bound=(kind,percent)=>binaryModel({...example(1),kind,percent,nx:4,ny:4,nz:4}).lower
 for(const kind of ['fcc','hcp'])assert.ok(Math.abs(bound(kind,50)+1/3)<1e-12)
 assert.equal(bound('bcc',50),-1)
 assert.ok(Math.abs(bound('fcc',12.5)+1/7)<1e-12)
 assert.ok(targetOne({...example(1),kind:'hcp',nx:4,ny:4,nz:4},-1).alpha>=-1/3-1e-12)
})

import {heuslerModel,heuslerOrder} from '../.vitepress/theme/tools/heusler.mjs'
test('Co2MnAl sublattices, first and second shells and POSCAR',()=>{
 const input={a:5.76,nx:1,ny:1,nz:1,seed:42}
 const m=heuslerModel(input),{g,links}=m
 assert.deepEqual(g.names,['Co','Mn','Al'])
 assert.deepEqual(g.counts,[8,4,4])
 assert.deepEqual(g.cell,[[5.76,0,0],[0,5.76,0],[0,0,5.76]])
 assert.deepEqual(links.map(l=>l.zc),[8,6])
 const ordered=heuslerOrder(m,'L21',42)
 assert.deepEqual(ordered.pairs.map(p=>p.values),[[-1,1],[-1,1],[1,-3]])
 assert.deepEqual([...ordered.atoms],[1,0,2,0,2,0,1,0,2,0,1,0,1,0,2,0])
 for(const id of ['L21','B2','A2']){
  const {atoms}=heuslerOrder(m,id,42)
  assert.deepEqual(q.parsePoscar(g,q.poscar(g,atoms)),atoms)
  assert.deepEqual(g.names.map((_,i)=>atoms.filter(v=>v===i).length),g.counts)
 }
 assert.throws(()=>heuslerModel({...input,nx:1.5}))
 assert.throws(()=>heuslerModel({...input,nx:5,ny:5,nz:5}))
})
test('Co2MnAl B2 mixes only Mn and Al, A2 mixes all sites reproducibly',()=>{
 const m=heuslerModel({a:5.76,nx:2,ny:2,nz:2,seed:42})
 const b2=heuslerOrder(m,'B2',42),a2=heuslerOrder(m,'A2',42)
 assert.deepEqual(b2.pairs.map(p=>p.values[0]),[-1,-1,1])
 assert.ok(b2.pairs[2].values[1]>-3)
 assert.ok(b2.atoms.every((v,i)=>(v===0)===(i%2===1)))
 assert.ok(a2.atoms.some((v,i)=>v===0&&i%2===0))
 assert.deepEqual(a2,heuslerOrder(m,'A2',42))
 assert.notDeepEqual(a2.atoms,heuslerOrder(m,'A2',43).atoms)
})
