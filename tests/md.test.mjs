import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {loadEam,tables,parseEam} from '../.vitepress/theme/tools/md/eam.mjs'
import {reference,measure,minimum} from '../.vitepress/theme/tools/md/compare.mjs'
import {decks,deck} from '../.vitepress/theme/tools/md/decks.mjs'
const readTable=name=>readFile(new URL('../src/public/tools/eam/'+name,import.meta.url),'utf8')
for(const material of Object.keys(tables))await loadEam({material,potential:'eam'},readTable)
import assert from 'node:assert/strict'
import {adjustable,choices,collisionExample,defaults,modes,ensembles,thermals,validate,materials,ionic} from '../.vitepress/theme/tools/md/presets.mjs'
import {minimumCount,structure} from '../.vitepress/theme/tools/md/structure.mjs'
import {dpaEvaluator,model} from '../.vitepress/theme/tools/md/dpa.mjs'
import {viewerInput} from '../.vitepress/theme/tools/md/viewer.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'
import {forces,pairParameters,pairValue} from '../.vitepress/theme/tools/md/forces.mjs'
import {xyz,dump,inspection,lammps,canExportInput} from '../.vitepress/theme/tools/md/outputs.mjs'
import {parse,analyze,displacement} from '../.vitepress/theme/tools/trajectory.mjs'
import {radial,speedDistribution} from '../.vitepress/theme/tools/md/observables.mjs'
import {visitPairs} from '../.vitepress/theme/tools/md/neighbors.mjs'
import {conversion,snapshotStride} from '../.vitepress/theme/tools/md/presets.mjs'

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('distorted periodic crystals match LAMMPS 22 Jul 2025 Update 4 run 0 (energy and first force component)',()=>{
 const refs={
  Cu:[-897.9253027851324,.005158076578032],Ni:[-1128.4996690501594,.008131060801992],
  CuNi:[-1004.2633425138725,.07598902036339],NiAl:[-1097.3686060926516,-.4409948640483],
  CuZr:[-2159.814483453638,.236758581508],Fe:[-1020.0580032911378,-.1698817366492],
  Ag:[-722.7525552168698,.00694920229008],Au:[-1000.6245833021279,-.02670190342981],
  Al:[-860.1157992833719,-.003127617312176]
 }
 for(const [id,[e,fx]] of Object.entries(refs)){
  const p={...defaults('motion',id),potential:'eam',ensemble:'NVE'},s=simulation(p),a=s.frame()
  const {input,data}=lammps(p,s.meta,a)
  assert.ok(input.includes(tables[id][0]))
  if(materials[id].massB)assert.ok(data.includes('2 '+materials[id].massB+' #'))
  const out=forces(p,s.meta.types,true).compute(a.r.map((x,i)=>x+.07*Math.sin(11*i)),a.L)
  close(out.potential,e);close(out.force[0],fx)
  s.advance(3)
  close(s.frame().stats.total,a.stats.total,5e-5)
 }
})
test('EAM imports validate units, element mapping, dimensions and truncation',async()=>{
 const name=tables.Cu[0],text=await readTable(name)
 const p={...defaults('motion','Cu'),potential:'customEam',eamInput:{name,text}}
 close(simulation(p).frame().stats.potential,-3.53991194712)
 assert.throws(()=>simulation({...p,material:'Al'}))
 assert.throws(()=>parseEam(name,text.replace('UNITS: metal','UNITS: real')))
 assert.throws(()=>parseEam(name,text.slice(0,-100)))
 assert.throws(()=>parseEam('bad.eam.fs',text))
})
test('silica has two bridging O per Si by composition, four by coordination',()=>{
 const p=defaults('motion','SiO2'),s=simulation(p),a=s.frame(),coord=new Uint8Array(p.count)
 assert.equal(s.meta.types.filter(x=>x===0).length,216)
 visitPairs(a.r,a.L,3,true,2,(i,j)=>{
  assert.notEqual(s.meta.types[i],s.meta.types[j]);coord[i]++;coord[j]++
 })
 assert.ok(coord.every((c,i)=>c===(s.meta.types[i]?2:4)))
 assert.throws(()=>simulation({...p,count:650}))
 const layered=simulation({...defaults('motion','CuNi'),arrangement:'layers'})
 assert.ok(layered.frame().stats.like>simulation(defaults('motion','CuNi')).frame().stats.like+20)
})
test('common-volume comparison brackets the minimum and omits invalid crystal properties',async()=>{
 const p=defaults('motion','Cu'),s=reference(p),r=s.r.slice()
 const result=await measure(p,'eam',s,true)
 assert.deepEqual(s.r,r)
 close(result.a,3.616,.002);close(result.B,142,1);close(result.vac,1.283,.002)
 assert.ok(result.surface>0&&Math.abs(result.drift)<.2)
 assert.deepEqual(minimum([[1,0],[2,1],[3,2]]),{})
 const q={...defaults('motion','Al'),count:255}
 assert.equal((await measure(q,'eam',reference(q))).vac,undefined)
})
test('standalone LAMMPS decks identify their coefficient files and dump names',()=>{
 for(const [id,[,,files]] of Object.entries(decks)){
  const input=deck(id)
  for(const f of files)assert.ok(input.includes(f))
  assert.ok(input.includes(id+'.dump id type xu yu zu'))
  assert.ok(input.endsWith('run 500\n'))
 }
})
test('7 MD presets, compatible materials and ensembles',()=>{
 assert.equal(Object.keys(modes).length,7)
 for(const [key,[,list]] of Object.entries(modes)){
  assert.ok(list.length>=3)
  for(const id of list)for(const potential of choices(id,key))for(const ensemble of ensembles(key)){
   validate({...defaults(key,id),potential,ensemble})
  }
  const s=simulation(defaults(key)),a=s.frame()
  s.advance(6)
  const b=s.frame()
  assert.equal(b.r.length,3*s.meta.types.length)
  assert.notDeepEqual(a.r,b.r)
  assert.ok(Object.values(b.stats).every(Number.isFinite))
 }
 assert.throws(()=>simulation({...defaults('film'),ensemble:'NPT'}))
 assert.throws(()=>simulation({...defaults('motion','KA'),potential:'sc'}))
 assert.throws(()=>simulation({...defaults(),steps:1.5}))
 assert.throws(()=>simulation({...defaults(),schedule:'ramp',hold:80,cooling:80}))
})
test('force is minus the energy gradient for pair and many-body models',()=>{
 for(const material of modes.motion[1])for(const potential of choices(material)){
  if(potential==='dpa')continue
  const p={...defaults('motion',material),potential}
  const s=adjustable(potential)?p.sigma:materials[material].nn??2.7
  const types=materials[material].species.length===2?[0,1,0]:[0,0,0]
  const F=forces(p,types,false),r=[0,0,0,s*.97,.36*s,.1*s,1.9*s,-.1*s,.3*s],L=[20,20,20]
  const {force}=F.compute(r,L)
  for(let k=0;k<3;k++)close(force[k]+force[k+3]+force[k+6],0)
  for(let i=0;i<r.length;i++){
   const a=r.slice(),b=r.slice(),h=1e-5
   a[i]+=h;b[i]-=h
   close(force[i],(F.compute(b,L).potential-F.compute(a,L).potential)/(2*h),1e-6)
  }
  const h=1e-6,scaled=t=>F.compute(r.map(x=>x*t),L).potential
  close(F.compute(r,L).virial,(scaled(1-h)-scaled(1+h))/(2*h),1e-6)
  if(adjustable(potential)||ionic(potential))for(const pair of pairParameters(p)){
   assert.deepEqual(pairValue(pair.cut,pair),[0,0])
   const [u,g]=pairValue(pair.cut-1e-7,pair)
   close(u,0);close(g,0)
  }
 }
})
test('Tersoff cross terms agree with ASE and SiCGe.tersoff for distorted four-atom clusters',()=>{
 for(const [material,x,energy,virial,expected] of [
  ['SiC',2.35,-6.53821010478078,4.42708439592153,[.309549924668,-1.707247944612,.102271454850,-2.049771461235,.232403619620,1.754051466306,.230364485006,4.465231429470,-1.848298992479,1.509857051561,-2.990387104478,-.008023928677]],
  ['SiGe',2.94,.28189879537625,71.956730144634,[-8.123378646767,-4.367223744126,-4.507164176332,6.657678920603,-1.418644343687,-2.960444011435,-1.385440871273,14.487241745950,-12.114656035524,2.851140597437,-8.701373658137,19.582264223290]]
 ]){
  const f=forces(defaults('motion',material),[0,1,0,1],false)
  const r=[0,0,0,x,.11,.07,1.1,2.1,.14,1.35,.77,1.45]
  const a=f.compute(r,[20,20,20])
  close(a.potential,energy);close(a.virial,virial)
  expected.forEach((v,i)=>close(a.force[i],v))
 }
})
test('new example lattices, ordering, charges and conservation',()=>{
 for(const [id,potential,coord] of [['Fe','fs',8],['C','tersoff',4],['Ge','tersoff',4],['Si','tersoff',4],
  ['SiC','tersoff',4],['SiGe','tersoff',4],['KCl','tf',6],['MgO','buck',6],['MgO','buck17',6]]){
  const p={...defaults('motion',id),potential,ensemble:'NVE',dt:.5}
  const s=simulation(p),a=s.frame(),{types,spacing}=s.meta
  assert.equal(s.meta.vacancies,0)
  const contacts=new Int32Array(types.length)
  let same=0
  visitPairs(a.r,a.L,3,true,inspection(p,s.meta,[a],0).cut,(i,j)=>{
   contacts[i]++;contacts[j]++
   if(types[i]===types[j])same++
  })
  assert.ok(contacts.every(n=>n===coord),id)
  if(materials[id].massB){
   assert.equal(types.filter(t=>t===1).length,p.count/2)
   if(id==='SiGe'){
    assert.ok(same>0&&same<p.count*coord/2)
    assert.notDeepEqual(types,simulation({...p,seed:23}).meta.types)
   }else assert.equal(same,0)
   assert.throws(()=>simulation({...p,count:p.count+1}),/偶数/)
  }
  if(id==='SiC')close(simulation({...p,initial:0}).frame().stats.pressure,0,.002)
  if(id==='Fe')close(a.stats.potential,-4.28,.001)
  assert.ok(spacing>0&&a.stats.potential<0)
  s.advance(30)
  close(s.frame().stats.total,a.stats.total,.0001)
 }
})
test('DPA test cells recover the first coordination shell through periodic images',()=>{
 for(const [id,coord] of [['Ar',12],['Cu',12],['Ni',12],['NaCl',6],['MgO',6],['Si',4],['SiC',4],['C',4]]){
  const p={...defaults('motion',id),potential:'dpa'}
  p.count=minimumCount(p)
  const sys=structure(p,()=>.4),rows=radial(sys,sys,p)
  const dr=2*rows[0][0],vol=sys.L.reduce((v,x)=>v*x,1)
  const neighbors=rows.reduce((sum,[r,g],k)=>sum+(r<1.1*sys.spacing?g*4*Math.PI/3*dr**3*((k+1)**3-k**3)*p.count/vol:0),0)
  close(neighbors,coord)
 }
})
test('material and potential indices used by existing shared URLs are stable',()=>{
 assert.deepEqual(modes.motion[1].slice(0,9),['Ar','Kr','Cu','Ni','Si','NaCl','KA','size','mix'])
 assert.equal(choices('Si')[1],'dpa')
 assert.ok(choices('Si').includes('tersoff'))
 assert.throws(()=>simulation({...defaults('motion','KCl'),potential:'tersoff'}))
})
test('metal, covalent and ionic crystals: cohesive energy, coordination and NVE',()=>{
 for(const [id,potential,energy,coord] of [['Cu','gupta',-3.54,12],['Ni','gupta',-4.43,12],['Si','sw',-4.3366,4],['NaCl','tf',-4.02,6]]){
  const p={...defaults('motion',id),potential,ensemble:'NVE'}
  const s=simulation(p),a=s.frame(),{types,spacing}=s.meta
  close(a.stats.potential,energy,.01)
  assert.equal(canExportInput(p,s.meta),false)
  const contacts=new Int32Array(types.length)
  visitPairs(a.r,a.L,3,true,1.1*spacing,(i,j)=>{
   contacts[i]++;contacts[j]++
   if(id==='NaCl')assert.notEqual(types[i],types[j])
  })
  assert.ok(contacts.every(n=>n===coord))
  s.advance(100)
  close(s.frame().stats.total,a.stats.total,5e-5)
 }
 const p=defaults('motion','NaCl')
 const s=simulation({...p,count:218})
 assert.equal(s.meta.types.filter(t=>t===1).length,109)
 assert.throws(()=>simulation({...p,count:219}),/偶数/)
 assert.throws(()=>simulation({...p,dim:2}))
 assert.throws(()=>simulation({...defaults('motion','Si'),potential:'lj'}))
})
test('orthogonal NaCl import retains order, masses and element names in dump',()=>{
 const {motion}=viewerInput('NaCl\n1\n5.64 0 0\n0 5.64 0\n0 0 5.64\nCl Na\n4 4\nDirect\n0 0 0\n.5 .5 0\n0 .5 .5\n.5 0 .5\n.5 0 0\n0 .5 0\n.5 .5 .5\n0 0 .5')
 const s=simulation(motion)
 assert.equal(s.meta.masses[0],35.45)
 assert.equal(s.meta.masses[4],22.98977)
 assert.match(dump(s.meta,[s.frame()]),/Cl 35.45/)
 assert.match(xyz(motion,s.meta,[s.frame()]),/Na /)
})
test('DPA uses the same integrator including MC volume trials and never falls back to LJ',async()=>{
 const p={...defaults('motion','Cu'),ensemble:'NPT'}
 const ml={...p,potential:'dpa'}
 assert.throws(()=>simulation(ml),/DeePMD/)
 assert.throws(()=>validate({...ml,dim:2}))
 assert.throws(()=>validate({...ml,material:'KA'}))
 const a=simulation(p)
 const evaluator=forces(p,a.meta.types,true)
 let calls=0
 const b=simulation(ml,async (r,L)=>{calls++;return evaluator.compute(r,L)})
 await b.advance(0)
 assert.deepEqual(b.frame(),a.frame())
 a.advance(20);await b.advance(20)
 assert.equal(calls,23)
 assert.deepEqual(b.frame(),a.frame())
})
test('DPA validates the response and posts actual chemical elements to loopback',async t=>{
 const p=defaults('motion','NaCl')
 const ev=dpaEvaluator(p),r=[0,0,0,2.82,0,0],L=[5.64,5.64,5.64],types=[1,0]
 const response={model,force:r,atomEnergy:[-3,-5],potential:-8,virial:1}
 t.mock.method(globalThis,'fetch',async (url,{body})=>{
  assert.equal(url,'http://127.0.0.1:8765/forces')
  assert.deepEqual(JSON.parse(body),{model,r,L,elements:['Cl','Na']})
  return Response.json(response)
 })
 assert.equal((await ev(r,L,types)).potential,-8)
 response.force=[1]
 await assert.rejects(ev(r,L,types),/不正/)
})
test('NVE starts at the prescribed temperature, conserves momentum and total energy',()=>{
 for(const material of ['Ar','Cu','KA']){
  const p={...defaults('motion',material),ensemble:'NVE'}
  const s=simulation(p),a=s.frame();close(a.stats.temperature,p.initial)
  s.advance(160)
  const b=s.frame()
  assert.ok(Math.abs(1-b.stats.total/a.stats.total)<.0001)
  for(let k=0;k<3;k++)close(s.meta.masses.reduce((v,m,i)=>v+m*b.velocities[3*i+k],0),0)
  assert.deepEqual(a.L,b.L)
 }
})
test('thermostat, cooling schedule and pressure respond independently',()=>{
 const p={...defaults(),schedule:'ramp'}
 assert.deepEqual(thermals({...p,ensemble:'NVE'},.5),[])
 assert.equal(canExportInput(p,simulation(p).meta),false)
 close(thermals(p,0)[0],p.initial);close(thermals(p,.25)[0],p.hot);close(thermals(p,.5)[0],p.hot)
 close(thermals(p,1)[0],p.target)
 const state=(target,ensemble,pressure=0)=>{
  const s=simulation({...defaults(),dim:2,ensemble,pressure,target})
  s.advance(600);return s.frame()
 }
 const cold=state(30,'NVT'),hot=state(200,'NVT')
 assert.ok(hot.stats.temperature>3*cold.stats.temperature)
 assert.deepEqual(cold.L,hot.L)
 const high=state(65,'NPT',1),low=state(65,'NPT')
 assert.ok(high.stats.acceptance>0&&low.stats.volume>high.stats.volume)
 assert.deepEqual(high.r,state(65,'NPT',1).r)
})
test('fixed and mobile groups, and grip displacement',()=>{
 const p=defaults('strain'),s=simulation(p),a=s.frame()
 s.advance(40)
 const b=s.frame()
 for(const [i,g] of s.meta.groups.entries()){
  if(g===1)close(a.r[3*i],b.r[3*i])
  if(g===2)assert.ok(b.r[3*i]>a.r[3*i])
 }
})
test('atom counts include both particles or grips, and film doses are independent',()=>{
 for(const mode of Object.keys(modes))for(const dim of [2,3])for(const count of [mode==='motion'?256:64,317,1600]){
  const p={...defaults(mode),count,dim,incident:400}
  const s=simulation(p),g=s.meta.groups
  assert.equal(g.length,count+(mode==='film'?400:0))
  assert.equal(g.filter(x=>x===3).length,mode==='film'?400:0)
  if(['strain','crack','friction'].includes(mode))assert.ok(g.includes(1)&&g.includes(2)&&g.includes(0))
  assert.ok(Number.isFinite(s.frame().stats.total))
 }
 for(const count of [75,147]){
  const g=simulation({...defaults('friction'),count}).meta.groups
  assert.ok(g.includes(1)&&g.includes(2))
 }
 assert.ok(simulation({...defaults('film'),incident:400,count:64}).meta.flightSteps>5000)
 for(const count of [63,10001,99.5])assert.throws(()=>simulation({...defaults(),count}))
 for(const incident of [0,401,2.5])assert.throws(()=>simulation({...defaults('film'),incident}))
 const p={...defaults(),count:301},s=simulation(p)
 assert.ok(s.meta.vacancies>0)
 assert.deepEqual(s.frame().r,simulation(p).frame().r)
 assert.equal(simulation(defaults()).meta.vacancies,0)
})
test('film temperature and normal incident energy are independent of the dose',()=>{
 for(const dim of [2,3])for(const incident of [1,200]){
  const p={...defaults('film'),dim,incident},s=simulation(p),f=s.frame()
  close(f.stats.substrate,p.initial)
  for(const [i,k] of s.meta.groups.entries())if(k===3){
   close(f.velocities[3*i],0);close(f.velocities[3*i+2],0)
   close(.5*s.meta.masses[i]*f.velocities[3*i+1]**2/conversion,p.impact)
  }
  const hist=speedDistribution(f,p,s.meta)
  close(hist.rows.reduce((t,q)=>t+q[1],0),100)
  s.meta.groups.forEach((k,i)=>{if(k===1)f.speed[i]=1e9})
  assert.deepEqual(speedDistribution(f,p,s.meta),hist)
 }
})
test('crack opens with tensile loading, remains bonded without loading',()=>{
 const p={...defaults('crack'),count:192,steps:1800}
 for(const strain of [0,.16]){
  const s=simulation({...p,strain}),start=s.frame()
  assert.equal(start.stats.advance,0)
  s.advance(p.steps)
  const end=s.frame()
  close(end.stats.strain,strain)
  if(strain)assert.ok(end.stats.advance>s.meta.spacing)
  else assert.equal(end.stats.advance,0)
 }
})
test('bicrystals meet across the interface without overlapping sites',()=>{
 for(const dim of [2,3])for(const angle of [0,15,25,35,70,90]){
  const s=simulation({...defaults('boundary'),dim,angle})
  const {r,L}=s.frame()
  let closest=Infinity
  for(let i=0;i<r.length;i+=3)for(let j=0;j<i;j+=3){
   if((r[i]-L[0]/2)*(r[j]-L[0]/2)>=0)continue
   const d=Math.hypot(r[i]-r[j],r[i+1]-r[j+1],r[i+2]-r[j+2])
   closest=Math.min(closest,d/s.meta.spacing)
  }
  assert.ok(closest>=.89&&closest<1.3)
 }
})
test('MD snapshot and trajectory exports agree with the existing analyzer',()=>{
 const p=defaults(),s=simulation(p),first=s.frame()
 s.advance(10);const frames=[first,s.frame()]
 const data=inspection(p,s.meta,frames,1)
 assert.ok(analyze(data.frames[0].atoms,first.L,data.cut).labels.every(x=>x==='FCC'))
 assert.ok(displacement(data.frames,first.L)[1].msd>0)
 for(const file of [dump(s.meta,frames),xyz(p,s.meta,frames)]){
  const parsed=parse(file)
  assert.equal(parsed.length,2)
  assert.deepEqual(parsed[1].atoms[5].r,Array.from(frames[1].r.slice(15,18)))
 }
 const {input,data:structure}=lammps(p,s.meta,first)
 assert.match(input,/lj\/smooth\/linear/);assert.match(structure,/256 atoms/)
 assert.equal(canExportInput({...p,ensemble:'NPT'},s.meta),false)
 assert.equal(inspection({...p,ensemble:'NPT'},s.meta,frames,1).frames.length,2)
 assert.ok(radial(first,s.meta,p).some(([,v])=>v>1))
})

test('Verlet image reuse agrees with fresh lists at cutoffs, wraps and independent cell changes',()=>{
 for(const potential of ['lj','morse']){
  const p={...defaults(),potential},types=[0,0,0]
  const cached=forces(p,types,true),cut=cached.cutoff,L=[25,26,27]
  const r=[.1,.2,.3,25.1-cut-.3,.2,.3,.1,22,27.3]
  const check=()=>assert.deepEqual(cached.compute(r,L),forces(p,types,true).compute(r,L))
  check()
  r[3]+=.5 // enters the cutoff without rebuilding
  check()
  L[1]=27
  check()
  L[2]=28
  check()
  r[0]-=25
  check()
  L[0]=2*cut+.2 // no unique image within cutoff + skin
  r[0]=.1;r[3]=L[0]/2-.2
  check()
  r[3]+=.6
  check()
 }
})

test('friction: continuous triangular or FCC stacking at the original interface',()=>{
 for(const dim of [2,3])for(const count of [64,75,147,192,317,512,701]){
  const p={...defaults('friction'),dim,count},model=simulation(p)
  const {r}=model.frame(),{spacing,groups}=model.meta,mid=Math.ceil(count/2)
  const distance=(i,j)=>Math.hypot(...[0,1,2].map(k=>r[3*i+k]-r[3*j+k]))/spacing
  const h=dim===2?Math.sqrt(.75):Math.SQRT1_2
  close((r[mid*3+1]-r[(mid-1)*3+1])/spacing,h)
  let nearest=Infinity,contacts=0
  for(let i=0;i<mid;i++)for(let j=mid;j<count;j++){
   const d=distance(i,j)
   nearest=Math.min(nearest,d)
   if(d<1.001)contacts++
  }
  close(nearest,1)
  assert.ok(contacts>=2)
  model.advance(5)
  const next=model.frame()
  assert.ok(Number.isFinite(next.stats.force))
  groups.forEach((g,i)=>{
   if(g===1||g===2)close(next.r[3*i]-r[3*i],g===2?5*p.dt*p.slide*1e-5:0)
  })
  const apart=simulation({...p,gap:1.15}).frame().r
  close((apart[mid*3+1]-apart[(mid-1)*3+1])/spacing,1.15)
 }
})
test('cell bins enumerate each pair once across small periodic cells and outside free boundaries',()=>{
 for(const dim of [2,3])for(const periodic of [true,false]){
  const L=[3.2,6.4,12.8],cut=2.9
  const r=Float64Array.from({length:3*529},(_,i)=>i%3<dim?11*Math.sin(1.42*i)+i%11:0)
  const pairs=new Set()
  visitPairs(r,L,dim,periodic,cut,(i,j,d,sx,sy,sz)=>{
   assert.ok(i>j&&!pairs.has(i*529+j))
   pairs.add(i*529+j)
   close(d,[sx,sy,sz].reduce((s,v,k)=>s+(r[3*i+k]-r[3*j+k]-v)**2,0))
  })
  for(let i=0;i<529;i++)for(let j=0;j<i;j++){
   let d=0
   for(let k=0;k<dim;k++){
    let x=r[3*i+k]-r[3*j+k]
    if(periodic)x-=Math.round(x/L[k])*L[k]
    d+=x*x
   }
   assert.equal(pairs.has(i*529+j),d<cut**2)
  }
 }
})
test('all seven models support 10,000 atoms in 2D and 3D, with a separate film dose',()=>{
 for(const mode of Object.keys(modes))for(const dim of [2,3]){
  const p={...defaults(mode),dim,count:10000,incident:400},model=simulation(p)
  const n=model.meta.types.length
  assert.equal(n,mode==='film'?10400:10000)
  model.advance(1)
  const frame=model.frame()
  assert.ok(Object.values(frame.stats).every(Number.isFinite))
  assert.ok((Math.ceil(p.steps/snapshotStride(n,p.steps))+1)*n<=300000)
  if(mode==='film')assert.equal(parse(xyz(p,model.meta,[frame]))[0].atoms.length,n)
 }
})

test('friction: registered corrugations preserve atom counts, nearest neighbours and crest contacts',()=>{
 for(const dim of [2,3])for(const count of [64,75,192,317,1600,10000]){
  const p={...defaults('friction'),dim,count,surface:'rough'},model=simulation(p)
  const {r,L,stats}=model.frame(),{spacing}=model.meta,mid=Math.ceil(count/2)
  assert.equal(r.length,3*count)
  close(stats.temperature,p.initial)
  close((r[3*mid+1]-r[3*mid-2])/spacing,dim===2?Math.sqrt(.75):Math.SQRT1_2)
  const degree=new Uint8Array(count)
  let contacts=0
  visitPairs(r,L,dim,false,1.001*spacing,(i,j,d)=>{
   close(d,spacing**2)
   degree[i]++;degree[j]++
   if(i>=mid&&j<mid)contacts++
  })
  assert.ok(contacts>0&&degree.every(x=>x>0))
 }
 const p={...defaults('friction'),surface:'rough',count:64}
 assert.throws(()=>simulation({...p,peakLayers:8}),/高低差/)
 assert.throws(()=>simulation({...p,ridges:12}),/周期数/)
})
test('friction: drive reaches the upper free surface after 6 ps without pulling the lower slab along',()=>{
 const p={...defaults('friction'),initial:10,target:10,count:1600,gap:1.5}
 const model=simulation(p)
 close(model.frame().stats.temperature,10)
 model.advance(3000)
 const {travel,upper,lower,slip}=model.frame().stats
 close(travel,12)
 close(slip,upper-lower)
 assert.ok(upper>10&&upper<14&&Math.abs(lower)<2&&slip>9)
})

test('friction: the 2D Sutton–Chen reference lattice has zero bulk pressure',()=>{
 const slab=simulation(defaults('friction'))
 const bulk={...defaults('motion','Cu'),dim:2,count:112,initial:0}
 const scale=slab.meta.spacing/simulation(bulk).meta.spacing
 const lattice=simulation({...bulk,spacing:scale})
 assert.equal(lattice.meta.vacancies,0)
 close(lattice.frame().stats.pressure,0)
})
test('friction: two ridges terminate inside both free edges, and the height changes the profile',()=>{
 for(const peakLayers of [1,2,3]){
  const m=simulation({...defaults('friction'),count:192,surface:'rough',startX:'aligned',peakLayers,ridges:2})
  const {r,L}=m.frame(),h=m.meta.spacing*Math.sqrt(.75)
  for(const start of [0,96]){
   const rows=new Set(),peaks=[]
   const tip=r[3*(start?96:95)+1]
   for(let i=start;i<start+96;i++){
    const y=r[3*i+1]
    rows.add(Math.round(Math.abs(y-tip)/h))
    if(y===tip)peaks.push(r[3*i]/L[0])
   }
   assert.ok(rows.size>=peakLayers+2)
   assert.ok(peaks.every(x=>x>.05&&x<.95))
   assert.ok(peaks.some(x=>x<.4)&&peaks.some(x=>x>.6))
  }
 }
})

test('friction: shift the whole upper body left by lattice columns before measuring rightward motion',()=>{
 for(const dim of [2,3])for(const surface of ['flat','rough']){
  const p={...defaults('friction'),count:317,dim,surface}
  const aligned=simulation({...p,startX:'aligned'}).frame()
  for(const startX of ['auto','manual']){
   const s=simulation({...p,startX,leftShift:2})
   const {spacing,leftShift,registered,groups}=s.meta,{r,stats}=s.frame()
   if(startX==='auto')assert.ok(registered&&leftShift>0&&leftShift<=3)
   else assert.equal(leftShift,2)
   for(let j=0;j<r.length;j++){
    const upper=j>=3*Math.ceil(p.count/2)
    close(r[j]-aligned.r[j],j%3||upper?0:leftShift*spacing)
   }
   for(const k of ['upper','lower','travel','slip'])close(stats[k],0)
   s.advance(10)
   const next=s.frame()
   groups.forEach((g,i)=>{
    if(g===2||g===1)close(next.r[3*i]-r[3*i],g===2?.04:0)
   })
  }
 }
 assert.throws(()=>simulation({...defaults('friction'),startX:'manual',leftShift:100}),/初期のずれ/)
})

test('crack: grip multiplier scales energy and force only across a grip boundary',()=>{
 for(const potential of ['lj','morse']){
  const p={...defaults('crack',potential==='lj'?'Ar':'Cu'),potential}
  const r=[0,0,0,1.25*p.sigma,0,0],L=[30,30,30]
  for(const groups of [[0,1],[2,0],[0,0],[2,2]]){
   const evaluate=(gripStrength,r0=r)=>forces({...p,gripStrength},[0,0],false,[0,0],groups).compute(r0,L)
   const base=evaluate(1),stiff=evaluate(1.75),scale=groups[0]===groups[1]?1:1.75
   close(stiff.potential,scale*base.potential)
   close(stiff.force[0],scale*base.force[0])
   close(stiff.force[0]+stiff.force[3],0)
   const h=1e-5
   close(stiff.force[0],(evaluate(1.75,[-h,...r.slice(1)]).potential-evaluate(1.75,[h,...r.slice(1)]).potential)/(2*h),1e-6)
  }
 }
})
test('crack: the thermostat preserves axial layer motion and excludes streaming from temperature',()=>{
 for(const dim of [2,3]){
  const p={...defaults('crack'),dim,count:1000}
  const s=simulation(p),f=s.frame(),g=s.meta.groups
  close(f.stats.temperature,10)
  close(f.stats.gripTop,100);close(f.stats.gripBottom,100)
  close(s.meta.gripSpeed,1e5*f.velocities[g.indexOf(2)*3+1])
  const layer=new Map()
  g.forEach((group,i)=>{
   if(group)return
   const y=f.r[i*3+1],row=layer.get(y)||[]
   row.push(f.velocities[i*3+1])
   layer.set(y,row)
  })
  const means=[...layer].sort(([a],[b])=>a-b).map(([,v])=>v.reduce((a,b)=>a+b)/v.length)
  assert.ok(means.every((v,i)=>v>0&&(!i||v>means[i-1])))
  s.advance(100)
  const t=s.frame().stats
  close(t.gripTop,100);close(t.gripBottom,100)
 }
})
test('crack: 1,000 atom Cu ruptures across the midplane with both grips intact',()=>{
 const s=simulation({...defaults('crack'),count:1000})
 s.advance(5000)
 const t=s.frame().stats
 assert.ok(t.advance>50)
 assert.ok(t.gripTop>95&&t.gripBottom>95)
})

test('crack: notch percentages use the final cropped width in 2D and 3D',()=>{
 for(const dim of [2,3])for(const notch of [10,30,60]){
  const s=simulation({...defaults('crack'),count:10000,dim,notch})
  const {r,L}=s.frame(),d=s.meta.spacing
  let tip=Infinity
  for(let j=0;j<r.length;j+=3)
   if(Math.abs(r[j+1]-L[1]/2)<.6*d)tip=Math.min(tip,r[j])
  assert.ok(Math.abs(tip-L[0]*notch/100)<=d)
 }
})

test('friction: signed y offsets, driving and thermostat use the upper slab reference frame',()=>{
 for(const dim of [2,3])for(const surface of ['flat','rough'])for(const sign of [-1,1]){
  const p={...defaults('friction'),dim,surface,count:317,slide:85,startX:'aligned'}
  const base=simulation(p).frame()
  const offsetY=sign*.15,velocityY=sign*40
  const m=simulation({...p,offsetY,velocityY}),first=m.frame(),split=Math.ceil(p.count/2)
  close(first.stats.temperature,p.initial)
  close(first.stats.travelY,0)
  for(let i=0;i<p.count;i++){
   const j=3*i+1
   close(first.r[j]-base.r[j],i>=split?offsetY:0)
   close(first.velocities[j]-base.velocities[j],i>=split?velocityY*1e-5:0)
   close(first.speed[i],base.speed[i])
  }
  m.advance(20)
  const next=m.frame()
  close(next.stats.travelY,20*p.dt*velocityY*1e-5)
  m.meta.groups.forEach((g,i)=>{
   if(g===1||g===2)close(next.r[3*i+1]-first.r[3*i+1],g===2?next.stats.travelY:0)
  })
 }
})
test('friction: safe approach checks the actual opposing surfaces and rejects tunneling',()=>{
 for(const dim of [2,3])for(const count of [64,193,10000])for(const surface of ['flat','rough']){
  const p={...defaults('friction'),dim,surface,count,startX:'manual',leftShift:1}
  const {minOffsetY,spacing}=simulation(p).meta
  assert.ok(minOffsetY<0)
  assert.throws(()=>simulation({...p,offsetY:minOffsetY-.001}),/原子が近/)
  assert.throws(()=>simulation({...p,offsetY:-90}),/原子が近/)
  const {r,L}=simulation({...p,offsetY:minOffsetY}).frame()
  let shortest=Infinity
  visitPairs(r,L,dim,false,spacing,(i,j,d)=>{
   if(i>=Math.ceil(count/2)&&j<Math.ceil(count/2))shortest=Math.min(shortest,Math.sqrt(d))
  })
  close(shortest,.85*spacing)
 }
 assert.throws(()=>simulation({...defaults('friction'),velocityY:-1000}),/支持層/)
 const rough=simulation({...defaults('friction'),surface:'rough',offsetY:-2})
 assert.ok(rough.meta.leftShift>0&&rough.meta.minOffsetY<=-2)
})
test('friction: impact examples finish and load the opposing slab',()=>{
 for(const surface of ['flat','rough']){
  const p=collisionExample(surface),m=simulation(p)
  const first=m.frame()
  if(surface==='flat')close(first.stats.normalForce,0)
  else assert.ok(p.offsetY<0)
  let peak=-Infinity
  for(let t=0;t<p.steps;t+=100){
   m.advance(100)
   peak=Math.max(peak,m.frame().stats.normalForce)
  }
  const {stats}=m.frame()
  assert.ok(peak>1)
  close(stats.travelY,surface==='flat'?-6:0)
  close(stats.travel,surface==='flat'?0:12)
 }
})

test('friction: wider vertical range, onset of compression, and half-width registry',()=>{
 const p=defaults('friction')
 const min=simulation(p).meta.minOffsetY
 assert.equal(Math.ceil(100*min),-43)
 assert.equal(simulation({...p,offsetY:-.28}).meta.compressed,false)
 const compressed=simulation({...p,offsetY:-.43})
 assert.equal(compressed.meta.compressed,true)
 compressed.advance(3000)
 assert.ok(Number.isFinite(compressed.frame().stats.normalForce))
 assert.throws(()=>simulation({...p,offsetY:-.44}),/原子が近/)
 const q={...p,surface:'rough',ridges:1}
 const m=simulation({...q,offsetY:-4.63})
 assert.equal(m.meta.leftShift,8)
 assert.equal(m.meta.minOffsetY,simulation(q).meta.minOffsetY)
 assert.throws(()=>simulation({...q,offsetY:-4.64}),/原子が近/)
 const lifted=simulation({...p,offsetY:150})
 close(lifted.frame().stats.normalForce,0)
 assert.throws(()=>simulation({...p,offsetY:151}),/150/)
})
