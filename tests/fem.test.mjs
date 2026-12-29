import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from '../.vitepress/theme/tools/fem/model.mjs'
import {mesh} from '../.vitepress/theme/tools/fem/mesh.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'
import {update} from '../.vitepress/theme/tools/fem/mechanics.mjs'
import {table,centroids,section,draw} from '../.vitepress/theme/tools/fem/view.mjs'

const sample=(mode,params={},kind)=>({...defaults(mode,kind),n:8,...params})
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' vs '+b)

test('変形図でき裂先端の印とき裂線の終点が一致する',()=>{
 const p=sample('crack'),g=mesh(p),{values,metrics}=solve(p).at(-1)
 let end,tip
 const ctx=new Proxy({
  lineTo(x,y){end=[x,y]},
  arc(x,y){tip=[x,y]}
 },{get:(o,k)=>o[k]??(()=>{})})
 draw({width:960,height:640,getContext:()=>ctx},p,g,{values,amplify:10,crack:metrics.crack})
 assert.ok(tip.every(Number.isFinite))
 assert.deepEqual(tip,end)
})

test('一様引張で平面応力、ポアソン収縮、反力を再現する',()=>{
 const p=sample('elastic',{neck:0}),g=mesh(p),frames=solve(p)
 const {values:v,metrics:m}=frames.at(-1)
 close(m.nominal,100);close(m.load,2000);close(m.peak,100)
 g.nodes.forEach(([x,y],i)=>{close(v.ux[i],.0005*x);close(v.uy[i],-.00015*y)})
 v.sx.forEach(x=>close(x,100));v.sy.forEach(y=>close(y,0))
 close(frames[10].metrics.load,1000)
 const neck=solve(sample('elastic')).at(-1).metrics
 assert.ok(neck.peak>m.peak&&neck.load<m.load)
})

test('J2 等方硬化で降伏点、接線係数、除荷時の残留ひずみを確認する',()=>{
 const p=sample('plastic',{neck:0,steps:6})
 const frames=solve(p),f=frames.at(-1)
 close(frames[2].metrics.nominal,200)
 const plastic=(.003*200000-250)/202000
 close(f.metrics.nominal,250+2000*plastic)
 close(f.metrics.maxPlastic,100*plastic)
 const state=[plastic,-plastic/2,0,plastic]
 const unloaded=update(p,state,state)
 close(unloaded.q,0);close(unloaded.state[3],plastic)
 const pure=update(p,[0,0,.004],[0,0,0,0])
 close(Math.sqrt(3)*pure.stress[2],250+2000*pure.state[3])
 const neck=solve({...p,neck:30}).at(-1)
 assert.ok(Math.min(...neck.values.plastic)<neck.metrics.maxPlastic)
})

test('多軸応力下の弾塑性接線行列を応力の中心差分と照合する',()=>{
 const p=sample('plastic'),strain=[.004,-.001,.003],state=[0,0,0,0],h=1e-8
 const {C}=update(p,strain,state)
 for(let j=0;j<3;j++){
  const stress=step=>update(p,strain.map((v,k)=>k===j?v+step:v),state).stress
  const plus=stress(h),minus=stress(-h)
  for(let i=0;i<3;i++)close(C[3*i+j],(plus[i]-minus[i])/(2*h))
 }
})

test('開口変位とエネルギー解放率による不可逆進展、板厚依存を検証する',()=>{
 const p=sample('crack'),frames=solve(p)
 const start=frames[0].metrics,end=frames.at(-1).metrics
 close(start.crack,p.initial);assert.ok(end.crack>p.initial)
 for(let i=1;i<frames.length;i++){
  const m=frames[i].metrics
  assert.ok(m.crack>=frames[i-1].metrics.crack&&m.release<p.gc)
 }
 const tough=solve({...p,gc:100}),thick=solve({...p,thickness:2}).at(-1).metrics
 const onset=frames.findIndex(f=>f.metrics.crack>p.initial)
 assert.ok(tough[onset-1].metrics.release<p.gc&&tough[onset].metrics.release>=p.gc)
 close(tough.at(-1).metrics.crack,p.initial)
 close(tough.at(-1).metrics.release,4*tough[20].metrics.release)
 close(thick.crack,end.crack);close(thick.load,end.load*2)
})

test('定常熱伝導の一次解と熱流束、後退 Euler 法の初期値と長時間極限',()=>{
 const p=sample('heat',{source:0},'steady'),g=mesh(p),{values:v}=solve(p)[0]
 g.nodes.forEach(([x],i)=>close(v.temperature[i],120-100*x/40))
 v.qx.forEach(q=>close(q,125000));v.qy.forEach(q=>close(q,0))
 const frames=solve(sample('heat',{source:0,duration:1000}))
 close(frames[0].metrics.center,20);close(frames.at(-1).metrics.center,70)
 assert.ok(frames[1].metrics.center>20&&frames[1].metrics.center<70)
 assert.ok(solve({...p,source:20})[0].metrics.center>70)
})

test('静電場・静磁場は電磁界ツールに集約し、FEMでは受け付けない',()=>{
 for(const kind of ['electric','magnetic'])assert.throws(()=>solve(sample('em',{},kind)),/モデルと分割数/)
})

test('節点と要素の対応、断面の向き、範囲外入力',()=>{
 const p=sample('elastic',{neck:0}),g=mesh(p),v=solve(p)[1].values
 assert.equal(table(g,v,true).length,g.nodes.length+1)
 assert.equal(table(g,v,false).length,g.cells.length+1)
 const u=centroids(g,v.ux)
 g.cells.forEach(({x},i)=>close(u[i],x*p.strain/(100*p.steps)))
 assert.equal(section(g,u,0,true).length,2*g.ny)
 assert.equal(section(g,u,0,false).length,2*g.nx)
 for(const param of [{young:0},{n:1000},{nu:.5},{length:''},{steps:1.3}])assert.throws(()=>solve({...p,...param}))
 assert.throws(()=>solve(sample('crack',{initial:60})))
 assert.throws(()=>solve(sample('heat',{k:NaN})))
})
