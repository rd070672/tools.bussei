import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from '../.vitepress/theme/tools/trajectory.mjs'
import {extractCluster,recordedTimes,selectFrames} from '../.vitepress/theme/tools/local-cluster.mjs'
import {openEndpoints} from '../.vitepress/theme/tools/structure-transfer.mjs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {interpolate} from '../.vitepress/theme/tools/neb/images.mjs'
import {setup,defaults} from '../.vitepress/theme/tools/neb/band.mjs'
import {cart} from '../src/public/tools/crystal/cell.mjs'

const gst=parse(readFileSync(new URL('../src/public/tools/gst225.xyz',import.meta.url),'utf8'))
const options={center:166,radius:4,gap:5}
const frames=parse(`3
Lattice="20 0 0 0 20 0 0 0 20" Properties=species:S:1:pos:R:3:id:I:1 time_fs=50
Ge 19 8 9 10
Te 2 8 9 11
Te 9 8 9 12
3
Lattice="20 0 0 0 20 0 0 0 20" Properties=species:S:1:pos:R:3:id:I:1 time_ps=0.15
Te 3 8 9 12
Ge 1 8 9 10
Te 6 8 9 11`)
const pair={unit:'fs',start:50,interval:100,pair:true}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
test('timestamps must match the saved frames, including a nonzero time origin',()=>{
  assert.deepEqual(recordedTimes(frames),[50,150])
  assert.deepEqual(selectFrames(frames,pair),[{i:0,time:50},{i:1,time:150}])
  assert.throws(()=>selectFrames(frames,{...pair,interval:60}),/50 \/ 150/)
  assert.throws(()=>selectFrames(frames,{...pair,interval:0}),/間隔/)
  assert.throws(()=>selectFrames(frames,{...pair,start:150}),/250 fs/)
  assert.throws(()=>selectFrames(frames,{...pair,start:''}),/開始/)
  assert.equal(recordedTimes(gst),null)
  assert.throws(()=>selectFrames(gst,pair),/保存間隔/)
  assert.deepEqual(selectFrames(gst,{...pair,spacing:10}),[{i:5,time:50},{i:15,time:150}])
  assert.throws(()=>selectFrames(gst,{start:240,pair:true,interval:1}),/フレーム/)
})
test('IDs, common cell and the same periodic image are preserved when another atom enters',()=>{
  const c=extractCluster(frames,selectFrames(frames,pair),{...options,center:0})
  assert.deepEqual(c.members.map(a=>a.key),[10,11])
  assert.equal(c.members[1].distance,3)
  const path=interpolate(c.texts)
  assert.equal(path.same,true)
  path.images.forEach(({base,atoms},i)=>{
    const x=j=>cart(base,atoms[j].p)[0]
    close(x(1)-x(0),3+2*i/7)
  })
  assert.match(c.texts[1],/ID 11/)
  assert.doesNotMatch(c.texts[1],/ID 12/)
})
test('GST single frame and pair pass the actual DFT and NEB input checks',()=>{
  const opts={start:179,interval:1,unit:'frame'}
  const a=extractCluster(gst,selectFrames(gst,opts),options)
  const single=fromText(a.texts[0],false)
  assert.equal(a.texts.length,1)
  assert.equal(single.structure.sites.length,8)
  const b=extractCluster(gst,selectFrames(gst,{...opts,pair:true}),options)
  assert.deepEqual(a.members,b.members)
  assert.equal(b.members.some(a=>a.key===241),false)
  assert.deepEqual(b.texts[0].match(/! ID \d+/g),b.texts[1].match(/! ID \d+/g))
  const {images}=interpolate(b.texts)
  assert.equal(images.length,8)
  assert.equal(images[0].atoms.length,8)
  assert.ok(setup(images,{...defaults,method:'neb'}).memory<=300)
})
test('radius never implicitly truncates the selection to the DFT size limit',()=>{
  const selection=selectFrames(gst,{start:179})
  const counts=[2,4,6,8].map(radius=>extractCluster(gst,selection,{...options,radius}).members.length)
  assert.deepEqual(counts,[1,8,27,63])
  const capped=extractCluster(gst,selection,{...options,radius:8,limit:4})
  assert.equal(capped.count,63)
  assert.equal(capped.members.length,4)
  assert.equal(capped.members[0].key,167)
  assert.throws(()=>extractCluster(gst,selection,{...options,gap:-1}))
  assert.throws(()=>extractCluster(gst,selection,{...options,limit:0}))
})
test('pair handoff is scoped to the NEB tab and carries both ordered structures',()=>{
  const {texts}=extractCluster(frames,selectFrames(frames,pair),{...options,center:0})
  const items={},next={sessionStorage:{setItem:(key,value)=>items[key]=value},location:{replace:url=>next.url=url}}
  try{
    global.window={open:()=>next}
    global.document={documentElement:{lang:'ja'}}
    openEndpoints(texts)
    assert.equal(next.opener,null)
    assert.equal(next.url,'/tools/reaction-path?from=local-md')
    assert.deepEqual(JSON.parse(items['bussei:neb:input']),texts)
    assert.throws(()=>openEndpoints([texts[0]]))
  }finally{delete global.window;delete global.document}
})
