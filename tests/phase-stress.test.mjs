import test from 'node:test'
import assert from 'node:assert/strict'
import { examples,parameters,equilibrium,slice,diagram,eutectic } from '../.vitepress/theme/tools/phase.mjs'
import { initialStress,stress,metals,film,substrate } from '../.vitepress/theme/tools/stress.mjs'

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)
test('Ag–Cu 共晶点（Hayes）と純成分の融点を挟む相の変化',()=>{
  const p=parameters('agcu')
  assert.equal(equilibrium(p,1056,41.49).type,'SS')
  assert.equal(equilibrium(p,1057,41.49).type,'L')
  close(eutectic.t,1056.01,.2)
  close(eutectic.liquid,41.491,.05)
  const triple=equilibrium(p,eutectic.t,25)
  assert.equal(triple.type,'SLS')
  assert.ok(triple.phases.every(s=>s.f===null))
  const r=slice(p,eutectic.t+.05)
  assert.deepEqual(r.map(s=>s.type),['S','SL','L','SL','S'])
  close(r[1].left.x,13,.1)
  close(r[1].right.x,41.49,.1)
  close(r[3].right.x,95.421,.1)
  for(const [x,t] of [[0,1235],[100,1358]]){
    assert.equal(equilibrium(p,t-2,x).type,'S')
    assert.equal(equilibrium(p,t+2,x).type,'L')
  }
  assert.throws(()=>equilibrium(p,1100,101))
  assert.throws(()=>equilibrium(p,'',10))
})
test('全モデルの相図領域の連続性とてこの法則',()=>{
  for(const [id,v] of Object.entries(examples)){
    const p=parameters(id,v)
    for(const {rows} of diagram(p))for(const row of rows){
      assert.equal(row[0].left.x,0)
      assert.equal(row.at(-1).right.x,100)
      row.forEach((r,i)=>{
        assert.ok(r.left.x<r.right.x)
        if(i)assert.equal(row[i-1].right.x,r.left.x)
      })
    }
    for(const t of [300,800,1100,1400,1500])for(const x of [0,.02,2.56,25,50,70,90.619,100]){
      const {phases}=equilibrium(p,t,x)
      if(phases[0].f===null){
        assert.equal(id,'eutectic')
        assert.equal(t,v.tb)
        assert.equal(x,100)
        continue
      }
      close(phases.reduce((sum,q)=>sum+q.x*q.f,0),x)
      close(phases.reduce((sum,q)=>sum+q.f,0),1)
    }
  }
})
test('理想溶体の同一融点と不正な係数',()=>{
  const v={...examples.solution,ta:1100,tb:1100}
  const p=parameters('solution',v)
  assert.equal(equilibrium(p,1099,40).type,'S')
  assert.equal(equilibrium(p,1100,40).phases[0].f,null)
  assert.equal(equilibrium(p,1101,40).type,'L')
  assert.throws(()=>parameters('solution',{...v,ha:''}))
})
test('Stoney 式の SI 単位、熱膨張差、反りの符号と逆算',()=>{
  const v=initialStress(),r=stress(v)
  const k=8*5e-6/.05**2
  const s=180.5e9*(500e-6)**2*k/(6*200e-9)*1e-6
  close(r.stages[1].k,k)
  close(r.stages[1].s,s)
  close(r.thermal,130e3/(1-.34)*(16.5-2.6)*1e-6*75)
  close(r.intrinsic,s-r.thermal)
  close(r.stages[4].s,s)
  const flip=stress({...v,before:10,dep:v.measure})
  close(flip.intrinsic,-s)
  for(const name of Object.keys(metals)){
    const settings={...v,...film(name),...substrate(name),shape:'plate',before:-3,after:7}
    const result=stress(settings)
    close(result.thermal,0)
    const q=stress({...settings,mode:'stress',intrinsic:result.intrinsic,after:''})
    close(q.stages[1].change,10)
    close(q.stages[1].short,10*(30/50)**2)
  }
})
test('完全緩和と冷却、空欄や厚膜を除外',()=>{
  const v={...initialStress(),relax:100}
  const r=stress(v)
  close(r.stages[3].s,0)
  close(r.stages[4].s,r.slope*(v.measure-v.peak))
  assert.throws(()=>stress({...v,ts:0}))
  assert.throws(()=>stress({...v,tf:50000}))
  assert.throws(()=>stress({...v,relax:101}))
  assert.throws(()=>stress({...v,after:''}))
})
