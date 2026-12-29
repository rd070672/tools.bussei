import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,divisions} from '../.vitepress/theme/tools/fem/model.mjs'
import {mesh} from '../.vitepress/theme/tools/fem/mesh.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'
import {section,table} from '../.vitepress/theme/tools/fem/view.mjs'
import {compareElastic,supportsFit} from '../.vitepress/theme/tools/fem/elastic-fit.mjs'
import {buildResponse,predictResponse,covers,historyErrors} from '../.vitepress/theme/tools/fem/response.mjs'

const rectangle='0,0 40,0 40,20 0,20'
const notch='0,0 40,0 40,20 24,20 20,15 16,20 0,20\nC 12 9 3\nC 28 9 3'
const circle={shape:'circle',cx:20,cy:10,radius:4}
const custom=contours=>({...defaults(),shape:'custom',contours,n:8})
const area=g=>g.cells.reduce((s,c)=>s+c.area,0)
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)

test('非構造メッシュの一様引張、ひし形孔の面積、折れ線の向き',()=>{
 const p=custom(rectangle),g=mesh(p),f=solve(p).at(-1)
 near(area(g),800);near(f.metrics.load,2000)
 f.values.sx.forEach(x=>near(x,100))
 const hole=mesh(custom('0,0 0,20 40,20 40,0 0,0\n14,10 20,5 26,10 20,15'))
 near(area(hole),740)
 assert.ok(hole.cells.every(c=>c.area>0))
 assert.equal(supportsFit(p),false)
})
test('円孔の面積収束と複数の穴を横切る断面の空白',()=>{
 let previous=Infinity
 for(const n of divisions){
  const g=mesh({...defaults(),...circle,n})
  const error=area(g)-(800-16*Math.PI)
  assert.ok(error>0&&error<previous)
  previous=error
  const ids=new Set(g.cells.flatMap(c=>c.ids))
  assert.equal(ids.size,g.nodes.length)
  const key=(x,y)=>x.toFixed(8)+','+y.toFixed(8)
  const centers=new Map(g.cells.map((c,i)=>[key(c.x,c.y),i]))
  const plastic=n<=16?solve({...defaults('plastic'),...circle,n}).at(-1).values.plastic:null
  g.cells.forEach(({x,y},i)=>{
   for(const j of [centers.get(key(40-x,y)),centers.get(key(x,20-y))]){
    assert.ok(j!=null)
    if(plastic)near(plastic[i],plastic[j],1e-8)
   }
  })
  for(const c of g.cells)assert.ok(g.band>=2*(Math.max(...c.ids)-Math.min(...c.ids)+1))
 }
 const p=custom(notch),g=mesh(p),f=solve(p).at(-1)
 const index=g.cells.findIndex(c=>Math.abs(c.y-9)<1)
 const cuts=section(g,f.values.mises,index,false)
 assert.equal(cuts.filter(x=>x[3]).length,2)
 assert.equal(table(g,f.values,true).length,g.nodes.length+1)
 assert.equal(table(g,f.values,false).length,g.cells.length+1)
})
test('外形の自己交差、穴の接触・重複・はみ出しを除外',()=>{
 for(const s of ['0,0 40,20 0,20 40,0','0,0 40,20','0,0 40,0 40,0 0,20',
  rectangle+'\nC 4 10 4',rectangle+'\nC 10 10 4\nC 14 10 3',
  rectangle+'\n3,3 37,3 37,17 3,17\nC 10 10 2',
  rectangle+'\nC 10 10 -1',rectangle+'\n40,10 30,9 30,11'])assert.throws(()=>mesh(custom(s)))
})
test('任意形状の弾性応答を再利用し、材料と板厚を換算',()=>{
 const p=custom(notch),model=buildResponse(p)
 const q={...p,young:84,strain:.14,thickness:3,steps:5}
 const err=compareElastic(predictResponse(q,model),solve(q))
 assert.ok(Object.values(err).every(v=>v<1e-5))
 assert.ok(!covers(model,{...p,contours:rectangle}))
})
test('初期降伏点を保持し、降伏前の塑性ひずみをゼロに保つ',()=>{
 const p={...defaults('plastic'),n:8,neck:0},model=buildResponse(p)
 near(model.onset,.125)
 const q={...p,strain:.25,steps:10}
 const frames=predictResponse(q,model)
 near(frames[5].metrics.nominal,250)
 near(frames[5].metrics.maxPlastic,0)
 near(frames[10].metrics.nominal,250+2000*250/202000,1e-5)
 const elastic=buildResponse({...p,strain:.08})
 assert.equal(elastic.frames.length,2)
 assert.ok(predictResponse({...p,strain:.07},elastic).every(f=>f.metrics.maxPlastic===0))
})
test('弾塑性応答の独立負荷での分布、履歴と再構築条件',()=>{
 for(const shape of [circle,{shape:'custom',contours:notch},{shape:'neck'}]){
  const p={...defaults('plastic'),...shape,n:8},model=buildResponse(p)
  assert.equal(model.frames.length,42)
  const q={...p,strain:.23,steps:25,thickness:2}
  const pred=predictResponse(q,model),ref=solve(q)
  const err=compareElastic(pred,ref),history=historyErrors(pred,ref)
  assert.ok(err.mises<1&&err.peak<1&&err.nominal<1,JSON.stringify(err))
  assert.ok(history.curve<2&&history.plastic<.05,JSON.stringify(history))
  for(let i=1;i<pred.length;i++){
   const v=pred[i].values.plastic
   assert.ok(v.every((x,j)=>x>=pred[i-1].values.plastic[j]-1e-10))
   near(pred[i].metrics.load,pred[i].metrics.nominal*q.height*q.thickness)
  }
  const scaled={...q,young:100,hardening:1000,yieldStress:125}
  assert.ok(covers(model,scaled))
  const half=predictResponse(scaled,model).at(-1)
  near(half.metrics.load,pred.at(-1).metrics.load/2)
  near(half.metrics.maxPlastic,pred.at(-1).metrics.maxPlastic)
  for(const change of [{nu:.35},{n:16},{length:42},{strain:.31},{yieldStress:50},{hardening:0}]){
   assert.throws(()=>predictResponse({...p,...change},model))
  }
  if(p.shape==='circle')assert.equal(covers(model,{...p,radius:2}),false)
 }
})
