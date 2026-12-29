import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {comparisonData,fieldStats} from '../.vitepress/theme/tools/fem/comparison.mjs'
import {compareElastic} from '../.vitepress/theme/tools/fem/elastic-fit.mjs'
import {defaults} from '../.vitepress/theme/tools/fem/model.mjs'
import {buildResponse,predictResponse} from '../.vitepress/theme/tools/fem/response.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'

const examples=JSON.parse(readFileSync(new URL('../.vitepress/theme/tools/fem/comparison-examples.json',import.meta.url),'utf8'))
test('比較図は同じステップ・要素の FEM 値を先に、予測値を後に並べる',()=>{
 const p={...defaults('plastic'),n:8,shape:'circle',cx:20,cy:10,radius:4}
 const q={...p,strain:.215,steps:11}
 const a=solve(q),b=predictResponse(q,buildResponse(p)),result=comparisonData(a,b)
 assert.equal(result.history.length,12)
 for(const [i,[strain,ref,pred]] of result.history.entries()){
  assert.equal(strain,a[i].metrics.strain)
  assert.equal(ref,a[i].metrics.nominal)
  assert.equal(pred,b[i].metrics.nominal)
 }
 for(const field of ['mises','plastic']){
  assert.deepEqual(result[field],[a.at(-1).values[field],b.at(-1).values[field]])
 }
 assert.equal(fieldStats(result.mises).relative,compareElastic(b,a).mises)
})
test('全要素が未降伏のときは相対誤差と絶対誤差を区別する',()=>{
 assert.deepEqual(fieldStats([[0,0],[0,0]]),{relative:null,maxError:0,peak:0,count:2})
 assert.deepEqual(fieldStats([[3,4],[0,8]]),{relative:100,maxError:4,peak:8,count:2})
})
test('6 条件の検証例で表示する応力履歴、要素数、誤差の範囲を検証する',()=>{
 for(const mode of ['elastic','plastic'])for(const shape of ['neck','circle','custom']){
  const {history,mises,plastic}=examples[mode][shape]
  assert.equal(history.length,21)
  assert.deepEqual(history[0],[0,0,0])
  assert.ok(Math.abs(history.at(-1)[0]-(mode==='plastic'?.23:.05))<1e-12)
  assert.ok(history.flat().every(Number.isFinite))
  assert.equal(mises[0].length,mises[1].length)
  assert.equal(mises[0].length,({neck:1024,circle:996,custom:986})[shape])
  const error=fieldStats(mises).relative
  assert.ok(error>=0&&error<.1)
  if(mode==='plastic'){
   assert.ok(plastic.every(v=>v.length===mises[0].length))
   assert.ok(fieldStats(plastic).relative>0)
   assert.ok(error>0)
  }else assert.equal(plastic,undefined)
 }
})
