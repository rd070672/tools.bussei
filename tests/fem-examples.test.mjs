import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,validate} from '../.vitepress/theme/tools/fem/model.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'
import {materials,available,applyMaterial,materialId,sizes,sizeId,resize,changeUnit,solverInput,inputSpec} from '../.vitepress/theme/tools/fem/examples.mjs'
import {mesh} from '../.vitepress/theme/tools/fem/mesh.mjs'
const close=(x,y,tolerance=1e-7)=>assert.ok(Math.abs(x-y)<=tolerance*Math.max(1,Math.abs(y)),x+' vs '+y)
const variants=[['elastic'],['plastic'],['crack'],['heat','steady'],['heat','transient'],['em','electric'],['em','magnetic']]
const sample=(...args)=>({...defaults(...args),n:8})
const last=p=>solve(solverInput(p)).at(-1)

test('全解析の材料と寸法例を検証し、必要な定数だけを変更する',()=>{
 const found=new Set()
 for(const pair of variants){
  const p=sample(...pair)
  assert.ok(available(p).length>=3)
  for(const id of available(p)){
   const q=applyMaterial(p,id)
   found.add(id)
   assert.equal(materialId(q),id)
   assert.deepEqual(Object.keys(solverInput(q)),Object.keys(p))
   assert.deepEqual(solverInput(applyMaterial(q,'default')),p)
   for(const s of Object.keys(sizes)){
    const scaled=resize(q,s)
    assert.equal(sizeId(scaled),s)
    validate(solverInput(scaled))
    assert.equal(materialId(scaled),id)
   }
  }
 }
 assert.equal(found.size,Object.keys(materials).length)
 const plastic=applyMaterial({...sample('plastic'),hardening:1234},'stainless')
 assert.equal(plastic.yieldStress,215)
 assert.equal(plastic.hardening,1234)
 assert.equal(materialId({...plastic,nu:.31}),'manual')
 assert.equal(applyMaterial({...sample('crack'),gc:.31},'alumina').gc,.31)
 assert.throws(()=>applyMaterial(plastic,'glass'))
})

test('単位の切り替えは実寸を保ち、試験片から大型構造物まで円孔と任意輪郭が追随する',()=>{
 const base=sample('elastic')
 for(const p of [{...base,shape:'circle',cx:20,cy:10,radius:4},
  {...base,shape:'custom',contours:'0,0 40,0 40,20 0,20\nC 12 9 3\nC 28 9 3'}]){
  const large=resize(p,10000),mm=solverInput(large)
  assert.equal(large.unit,'m');assert.equal(large.length,400)
  assert.equal(mm.length,400000);assert.equal(mm.height,200000)
  assert.deepEqual(solverInput(changeUnit(large,'mm')),mm)
  assert.deepEqual(solverInput(resize(large,1)),p)
  const area=a=>mesh(a).cells.reduce((s,c)=>s+c.area,0)
  close(area(mm),area(p)*1e8)
  assert.ok(Number.isFinite(last(large).metrics.peak))
 }
 assert.equal(inputSpec({unit:'m'},'length')[2],1000)
 validate({...base,length:1e6,height:1e5})
 assert.throws(()=>validate({...base,length:1e6+1,height:2e5}))
})

test('相似拡大で一様引張の応力は不変、変位は長さ、荷重は断面積に比例する',()=>{
 const p=applyMaterial({...sample('elastic'),neck:0},'aluminum')
 const a=last(p),b=last(resize(p,1000))
 close(a.metrics.nominal,34.45)
 close(b.metrics.nominal,a.metrics.nominal)
 close(b.metrics.load,1e6*a.metrics.load)
 close(Math.max(...b.values.ux),20)
 const plastic=applyMaterial({...sample('plastic'),neck:0,steps:6},'steel')
 close(last(resize(plastic,100)).metrics.nominal,last(plastic).metrics.nominal)
})

test('開口変位を長さの平方根倍にすると進展判定と相対き裂長さが一致する',()=>{
 const p=sample('crack')
 const ref=solve(p),large=solve(solverInput(resize(p,10000)))
 large.forEach(({metrics:m},i)=>{
  close(m.crack,ref[i].metrics.crack*1e4)
  close(m.release,ref[i].metrics.release)
 })
})

test('伝熱の相似則、電位一定時の電場と電流密度変更後の磁束密度を確認する',()=>{
 for(const kind of ['steady','transient']){
  const p=applyMaterial(sample('heat',kind),'copper'),a=last(p),b=last(resize(p,1000))
  close(b.metrics.center,a.metrics.center)
  close(b.metrics.maxFlux*1000,a.metrics.maxFlux)
 }
 const e=applyMaterial(sample('em','electric'),'vacuum')
 close(last(resize(e,1000)).metrics.maxE,2.5)
 const m=applyMaterial(sample('em','magnetic'),'mnZn')
 close(last(resize(m,1000)).metrics.maxB,last(m).metrics.maxB)
})
