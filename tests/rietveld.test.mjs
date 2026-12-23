import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,basename} from 'node:path'
import {samples,decodeExample,fetchExample,verifyExample,initialSettings,localModel} from '../.vitepress/theme/tools/rietveld-data.mjs'
import {refine,sitesOf} from '../src/public/tools/crystal/rietveld.mjs'

test('空間群で展開した化学量論と混合サイト',()=>{
  const expected=[{La:1,B:6},{Y:32,O:48},{Mn:4,Dy:2,Sr:2,O:12},{Fe:2},{Fe:4,N:1}]
  for(const [i,s] of samples.entries()){
    const sites=sitesOf(s,s.initial.pos), count={}
    for(const site of sites)count[site.s]=(count[site.s]||0)+site.occ*site.points.length
    assert.deepEqual(count,expected[i])
    if(i===2)assert.deepEqual(sites[1].points,sites[2].points)
  }
})
test('データの欠損、角度の逆転、壊れた取得結果を拒否する',async t=>{
  const s={...samples[1],n:2}
  for(const text of ['1 2','2 2\n1 3','1 2\n2 NaN'])
    assert.throws(()=>decodeExample(s,new TextEncoder().encode(text)))
  t.mock.method(globalThis,'fetch',async()=>new Response('{"content":"MTIgMzQ="}'))
  await assert.rejects(fetchExample(s,new AbortController().signal),/取得・照合/)
  assert.equal(fetch.mock.callCount(),2)
})


for(const [i,sample] of samples.slice(3).entries()){
  const bytes=readFileSync(new URL('../src/public/data/rietveld/'+sample.path,import.meta.url))
  test('APS P2 の原本・回折角・Au 成分 '+sample.name,async()=>{
    const data=await verifyExample(sample,bytes)
    assert.ok(data.y.some(t=>t<0))
    const cfg={sample,data,...initialSettings(sample)}
    const r=refine(cfg)
    assert.equal(r.x.length,1028)
    assert.ok(Math.abs(r.p.a-[2.86090,3.79115][i])<.0001)
    assert.ok(Math.abs(r.p.aAu-4.072)<.003)
    assert.ok(Math.abs(r.history.at(-1)-[14.24465,27.39763][i])<.001)
    assert.ok(r.history.at(-1)<r.history[0])
    assert.ok(r.calibrant.every((v,j)=>v>=0&&r.calc[j]-r.background[j]>=v-1e-8))
    const peak=(phase,hkl)=>r.ticks.find(t=>t.phase===phase&&t.hkl===hkl)?.angle
    assert.ok(Math.abs(peak('Au','1 1 1')-10.59)<.01)
    assert.ok(Math.abs(peak(sample.name,'2 0 0')-[17.451,13.147][i])<.01)
    assert.equal(peak('Au','1 1 0'),undefined)
    if(i===0){
      assert.equal(peak(sample.name,'1 1 1'),undefined)
      assert.ok(Math.abs(peak(sample.name,'1 1 0')-12.316)<.01)
    }else assert.ok(Math.abs(peak(sample.name,'1 1 1')-11.379)<.01)
    assert.throws(()=>refine({...cfg,ratio:.5}))
    assert.throws(()=>refine({...cfg,weight:'counts'}))
    const local=localModel(sample)
    assert.equal(local.calibrant,undefined)
    assert.equal(local.wave,1.54056)
    assert.equal(initialSettings(local).ratio,.5)
    await assert.rejects(verifyExample(sample,bytes.subarray(1)))
  })
  test('Zenodo 障害時も照合済みの測定点を使用 '+sample.name,async t=>{
    t.mock.method(globalThis,'fetch',async url=>url.startsWith('https:')?new Response(null,{status:503}):new Response(bytes))
    const data=await fetchExample(sample,new AbortController().signal)
    assert.equal(data.via,'Bussei · Zenodo')
    assert.deepEqual(data.y,decodeExample(sample,bytes).y)
  })
}

test('自動精密化は格子定数を走査し、固定した幅・混合率・Au の条件を維持する',()=>{
  const sample=samples[3]
  const data=decodeExample(sample,readFileSync(new URL('../src/public/data/rietveld/'+sample.path,import.meta.url)))
  const params={...sample.initial,a:2.91,H:.03,eta:0}
  const cfg={sample,data,...initialSettings(sample),params,free:['a'],steps:1}
  const updates=[]
  const r=refine({...cfg,auto:true},u=>updates.push(u))
  assert.equal(r.search.standardRwp,refine(cfg).history.at(-1))
  assert.equal(r.search.selected,'alternative')
  assert.ok(r.history.at(-1)<r.search.standardRwp-30)
  assert.equal(r.history.at(-1),r.search.alternativeRwp)
  assert.ok(Math.abs(r.search.seed.a-2.86)<.002)
  assert.deepEqual(r.p,{...params,a:r.p.a})
  assert.deepEqual(r.search.seed,{...params,a:r.search.seed.a})
  assert.deepEqual(refine({...cfg,params:r.search.seed}).history,r.history)
  assert.ok(updates.some(u=>u.stage==='grid'&&u.attempted===u.total&&u.total===r.search.attempted))
  assert.ok(r.search.valid>0&&r.search.valid<r.search.attempted)
  assert.ok(r.y.every((v,j)=>Math.abs(v-r.calc[j]-r.diff[j])<1e-8))
  const bad={...cfg,params:{...params,a:2.81}}
  assert.throws(()=>refine(bad),/正のスケール/)
  const recovered=refine({...bad,auto:true})
  assert.equal(recovered.search.standardRwp,null)
  assert.deepEqual(recovered.history,r.history)
  assert.throws(()=>refine({...cfg,params:{...params,a:0},auto:true}),/入力範囲/)
  assert.throws(()=>refine({...cfg,steps:0,auto:true}),/反復回数/)
  assert.deepEqual(refine({...cfg,auto:true,free:[]}).history,refine({...cfg,steps:0}).history)
})

// Optional integration tests use original files to avoid redistributing measurements.
// Rietveld example filenames must be preserved. No network access in tests.
const folder=process.env.RIETVELD_DATA||'.cache'
const expected=[[2785,14.87837,4.15567],[4001,7.01591,10.59903],[4201,14.89744,5.40151]]
for(const [i,sample] of samples.slice(0,3).entries()){
  test('公開実測図の精密化と原稿の再現 '+sample.name,{skip:!process.env.RIETVELD_DATA&&!existsSync(join(folder,basename(sample.path)))?'実測図が未配置です。RIETVELD_DATA または .cache に原本を用意してください。':false},()=>{
    const bytes=readFileSync(join(folder,basename(sample.path)))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sample.hash)
    const data=decodeExample(sample,bytes),[low,high]=sample.range
    const cfg={sample,data,low,high,params:sample.initial,steps:30,degree:6,ratio:.5,weight:'counts',
      free:Object.keys(sample.initial).filter(k=>!['B','pos'].includes(k))}
    const r=refine(cfg),[n,rwp,a]=expected[i]
    assert.equal(r.x.length,n)
    assert.ok(Math.abs(r.history.at(-1)-rwp)<.001)
    assert.ok(Math.abs(r.p.a-a)<.00001)
    assert.ok(r.history.every((v,i)=>!i||v<r.history[i-1]))
    const q=r.diff.reduce((v,t,j)=>v+t*t/r.y[j],0)
    assert.ok(Math.abs(100*Math.sqrt(q/r.y.reduce((v,t)=>v+t,0))-rwp)<.001)
    assert.ok(r.y.every((v,j)=>Math.abs(v-r.calc[j]-r.diff[j])<1e-8))
    assert.throws(()=>refine({...cfg,low:high-2}))
    assert.throws(()=>refine({...cfg,params:{...cfg.params,a:0}}))
    if(i===0){
      const shifted={...cfg,params:{...cfg.params,a:cfg.params.a*1.012}}
      const automatic=refine({...shifted,auto:true})
      assert.ok(automatic.search.standardRwp>30)
      assert.ok(Math.abs(automatic.history.at(-1)-rwp)<.001)
      assert.equal(automatic.p.pos,cfg.params.pos)
      // A uniform offset in measured 2θ cannot be corrected by resetting the defaults.
      const offset=refine({...cfg,data:{x:data.x.map(t=>t+.45),y:data.y},auto:true})
      assert.ok(Math.abs(offset.p.zero-r.p.zero-.45)<.001)
      assert.ok(Math.abs(offset.p.a-r.p.a)<.00001)
      assert.ok(offset.history.at(-1)<15)
      const moved=refine({...cfg,free:[...cfg.free,'pos']})
      assert.ok(Math.abs(moved.p.pos-.21628)<.0001&&moved.rp>r.rp)
    }else if(i===1){
      const automatic=refine({...cfg,auto:true})
      assert.equal(automatic.search.selected,'standard')
      assert.deepEqual(automatic.history,r.history)
      // Ia-3 has no mirror operation interchanging the first two axes.
      for(const hkl of ['4 3 1','4 1 3'])assert.ok(r.ticks.some(t=>t.hkl===hkl))
      assert.ok(Math.abs(refine({...cfg,ratio:0}).history.at(-1)-20.96333)<.001)
      assert.ok(!r.ticks.some(t=>t.hkl.split(' ').map(Number).reduce((a,b)=>a+b)%2))
    }else{
      const j=r.x.indexOf(33.14)
      assert.equal(r.y[j],29322)
      assert.equal(Math.round(r.calc[j]),26374)
      assert.ok(Math.abs(r.p.b-5.41479)<.00001&&Math.abs(r.p.c-7.62782)<.00001)
    }
  })
}
