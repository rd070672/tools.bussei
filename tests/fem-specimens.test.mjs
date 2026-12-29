import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaults,divisions,modes,validate} from '../.vitepress/theme/tools/fem/model.mjs'
import {specimens,selectSpecimen,outline} from '../.vitepress/theme/tools/fem/specimens.mjs'
import {solverInput,resize} from '../.vitepress/theme/tools/fem/examples.mjs'
import {mesh} from '../.vitepress/theme/tools/fem/mesh.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'
import {buildResponse,covers,predictResponse} from '../.vitepress/theme/tools/fem/response.mjs'
import {fieldStats} from '../.vitepress/theme/tools/fem/comparison.mjs'

const area=p=>mesh(p).cells.reduce((s,e)=>s+e.area,0)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const sample=shape=>selectSpecimen(defaults(),shape)

test('モデルと形状選択の順序、各形状の固定条件グラフを確認する',()=>{
 assert.deepEqual(Object.keys(modes),['elastic','plastic','crack','heat'])
 assert.deepEqual(Object.keys(specimens).slice(0,3),['neck','circle','custom'])
 const examples=JSON.parse(readFileSync(new URL('../.vitepress/theme/tools/fem/comparison-examples.json',import.meta.url)))
 for(const shape in specimens){
  const p=sample(shape)
  validate(p)
  const count=mesh(p).cells.length
  for(const mode of ['elastic','plastic']){
   const data=examples[mode][shape==='notch'?'custom':shape]
   assert.equal(data.history.length,21)
   assert.equal(data.mises[0].length,count)
   assert.ok(fieldStats(data.mises).relative<.1)
   if(mode==='plastic')assert.ok(fieldStats(data.plastic).relative<.3)
  }
 }
 assert.equal(outline(sample('custom')),outline(sample('notch')))
})

test('ダンベルの平行部寸法は粗い分割でも指定値に一致し、中央に円孔を追加できる',()=>{
 for(const n of divisions){
  const p={...sample('dumbbell'),n}
  const {nodes,cells}=mesh(p)
  assert.ok(cells.every(t=>t.area>0))
  for(const x of [12,28])for(const y of [5,15])assert.ok(nodes.some(([a,b])=>Math.abs(a-x)+Math.abs(b-y)<1e-9))
  const custom={...p,shape:'custom',contours:outline(p)}
  near(area(custom),area(p))
  assert.ok(area({...custom,contours:custom.contours+'\nC 20 10 2'})<area(p)-12)
 }
})

test('平板・穴あき形状の面積と単位換算、任意形状への変換を検証する',()=>{
 near(area(sample('plain')),800)
 near(area(sample('diamond')),800-12*5.2/2)
 for(const shape of ['circle','pair','slot','diamond','notch']){
  const p=sample(shape),a=area(p)
  assert.ok(a<800&&a>0)
  near(area({...p,shape:'custom',contours:outline(p)}),a)
  near(area(solverInput(resize(p,1000)))/1e6,a)
 }
})

test('追加形状の弾塑性推定を直接解と比較し、形状変更時の再利用を防止する',()=>{
 for(const shape of ['plain','dumbbell','pair','slot','diamond','notch']){
  const p={...selectSpecimen(defaults('plastic'),shape),n:8}
  const model=buildResponse(p),q={...p,strain:.23}
  const ref=solve(q).at(-1),pred=predictResponse(q,model).at(-1)
  assert.ok(fieldStats([ref.values.mises,pred.values.mises]).relative<.25)
  assert.ok(!covers(model,selectSpecimen(q,'circle')))
  if(shape==='dumbbell'){
   assert.ok(!covers(model,{...q,gaugeWidth:60}))
   assert.ok(!covers(model,{...q,gaugeLength:30}))
  }
  if(p.holeSize)assert.ok(!covers(model,{...q,holeSize:20}))
 }
})
