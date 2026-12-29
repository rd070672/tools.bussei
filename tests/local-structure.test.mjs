import {test} from 'node:test'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {decode,folder,materials,inspectFrame,shell,tetrahedral} from '../.vitepress/theme/tools/local-structure/series.mjs'
import {recordedTimes} from '../.vitepress/theme/tools/local-cluster.mjs'

test('tetrahedral order requires four neighbors and evaluates all six angles',()=>{
 const regular=[[1,1,1],[-1,-1,1],[1,-1,-1],[-1,1,-1]]
 assert.equal(tetrahedral(regular),1)
 assert.equal(tetrahedral(regular.slice(1)),null)
 assert.ok(tetrahedral([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]])<.85)
})
for(const [key,m] of Object.entries(materials)){
 test(key+' seeded quench and periodic local order',()=>{
  const base=new URL('../src/public'+folder,import.meta.url)
  const input=fs.readFileSync(new URL('in.'+key,base),'utf8')
  assert.ok(input.includes(m.model))
  const frames=decode(fs.readFileSync(new URL(key+'.dump',base),'utf8'),key)
  assert.deepEqual(recordedTimes(frames),Array.from({length:61},(_,i)=>400*i))
  const start=inspectFrame(frames[0],key,m.cut,.85),end=inspectFrame(frames.at(-1),key,m.cut,.85)
  assert.deepEqual([start.count,end.count],{Al:[102,370],Fe:[136,394],Si:[138,270]}[key])
  const last=frames.at(-1)
  const shifted=structuredClone(last)
  shifted.atoms[0].r[0]+=last.L[0]
  assert.equal(shell(shifted,0,m.cut).length,end.coord[0])
  assert.deepEqual(inspectFrame(shifted,key,m.cut,.85).labels,end.labels)
  assert.equal(inspectFrame(last,key,1,.85).count,0)
  if(key==='Si')assert.ok(inspectFrame(last,key,m.cut,.99).count<end.count)
 })
}
