import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from '../.vitepress/theme/tools/trajectory.mjs'
import {extractCluster,localEvents,shellRadii} from '../.vitepress/theme/tools/local-cluster.mjs'
import {interpolate,connect,endpoint} from '../.vitepress/theme/tools/neb/images.mjs'
import {setup,defaults,runPath,runDFT} from '../.vitepress/theme/tools/neb/band.mjs'
import {mobileMask,restorePath} from '../.vitepress/theme/tools/neb/checkpoint.mjs'
import {compareElectronic} from '../.vitepress/theme/tools/neb/electronic.mjs'
import {examples} from '../.vitepress/theme/tools/neb/examples.mjs'

const frames=parse(readFileSync(new URL('../src/public/tools/gst225.xyz',import.meta.url),'utf8'))
const pair=[{i:179},{i:180}]
const options={center:166,radius:4,gap:5,region:'union'}
const wasm=await WebAssembly.compile(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
test('GST reaction includes incoming Te, retains explicit ring atoms, exclusions and ID ordering',()=>{
  const c=extractCluster(frames,pair,options)
  assert.equal(c.members.length,12)
  assert.equal(c.members.find(a=>a.key===241).distance.toFixed(3),'4.515')
  assert.equal(c.distances.get(241).end.toFixed(3),'3.062')
  assert.ok(localEvents(frames,166,3.5)[179].added.includes(241))
  const radii=shellRadii(frames[179],166)
  assert.equal(radii.length,3)
  assert.ok(radii[2]>5&&radii[2]<6)
  const include=[167,198,217,241,67,163]
  const ring=extractCluster(frames,pair,{...options,region:'initial',include})
  assert.equal(ring.members.length,11)
  const subset=extractCluster(frames,pair,{...options,limit:6,include,exclude:[295]})
  assert.deepEqual(new Set(subset.metadata.ids),new Set(include))
  assert.throws(()=>extractCluster(frames,pair,{...options,include,limit:4}))
  assert.throws(()=>extractCluster(frames,pair,{...options,exclude:[167]}))
  assert.throws(()=>extractCluster(frames,pair,{...options,include:[123456]}))
  const fixed=extractCluster(frames,pair,{...options,active:3.5})
  const mobile=mobileMask(fixed.metadata,fixed.texts)
  assert.equal(mobile.filter(Boolean).length,9)
  assert.throws(()=>mobileMask(fixed.metadata,[fixed.texts[0],fixed.texts[1].replace('ID 167','ID 168')]))
  const {images}=interpolate(fixed.texts)
  for(const image of images)for(const [j,a] of image.atoms.entries()){
    if(!mobile[j])assert.deepEqual(a.p,images[0].atoms[j].p)
  }
  assert.ok(setup(images,{...defaults,method:'neb',mobile}).memory<=300)
})
test('entering periodic image is tracked backwards from the end',()=>{
  const a=[9,3].map(x=>({L:[20,20,20],atoms:[{el:'Ge',key:1,r:[19,0,0]},{el:'Te',key:2,r:[x,0,0]}]}))
  const c=extractCluster(a,[{i:0},{i:1}],{...options,center:0})
  assert.deepEqual(c.positions.map(p=>p[1][0]),[10,4])
})
test('frozen forces cannot move the shell or prevent convergence in quench or CI-NEB',()=>{
  const [a,b]=examples[3].texts.map(endpoint)
  b.atoms[0].p=a.atoms[0].p
  const {images}=connect(a,b,3)
  const p={...defaults,method:'ci',preRelax:true,mobile:[false,true],tol:.01}
  const evaluate=(image,force)=>({converged:true,step:{free:1},forces:force?[[1e4,0,0],[0,0,4*(.51-image.atoms[1].p[2])]]:null})
  const events=[]
  const result=runPath(images,p,evaluate,e=>events.push(e))
  assert.equal(result,'converged')
  assert.ok(events.filter(e=>e.stage==='endpoint').length>2)
  for(const e of events)for(const x of e.images||[e.image].filter(Boolean))assert.deepEqual(x.atoms[0].p,a.atoms[0].p)
  assert.throws(()=>setup(images,{...p,mobile:[false,false]}),/mask/)
  assert.throws(()=>setup(images,{...p,mobile:[true,false]}),/mask/)
  assert.equal(runPath(images,{...p,relax:1},evaluate,()=>{}),'relax')
  assert.equal(runPath(images,{...p,merge:1},evaluate,()=>{}),'merged')
  assert.equal(runPath(images,{...p,endsOnly:true},evaluate,()=>{}),'relaxed')
  assert.equal(runPath(images,p,()=>({converged:false}),()=>{}),'scf')
})
test('WASM checkpoint replay uses converged results and identical grids for electronic comparison',()=>{
  const inputs=examples[3].texts,options={...defaults,method:'ci',steps:2,tol:.001}
  const {images}=interpolate(inputs,3)
  const cache=new Map(),first=[],replayed=[]
  const reason=runDFT(wasm,images,options,d=>{
    if(d.stage==='save')cache.set(d.key,d.entry)
    if(d.stage==='row')first.push(d.row.step.free)
  },[],[])
  const data=JSON.parse(JSON.stringify({version:1,cache:[...cache],options,inputs,mode:'linear',count:3}))
  const state=restorePath(data)
  assert.equal(runDFT(wasm,images,state.settings,d=>{
    assert.notEqual(d.stage,'scf')
    if(d.stage==='row')replayed.push(d.row.step.free)
  },[],state.cache),reason)
  assert.deepEqual(replayed,first)
  data.cache[0][1].row.converged=false
  assert.throws(()=>restorePath(data))
  const result=compareElectronic(wasm,images,options,[0,1,2],0,()=>{})
  assert.equal(result.length,3)
  assert.ok(result.every(r=>r.radius===result[0].radius))
  assert.ok(result.every(r=>r.local.some(p=>p[1]>0)&&r.total.every(p=>Number.isFinite(p[1]))))
  assert.ok(result[0].delta.every(p=>p[1]===0))
  assert.ok(result[1].delta.some(p=>Math.abs(p[1])>1e-8))
})
