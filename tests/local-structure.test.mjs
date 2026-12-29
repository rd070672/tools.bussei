import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import {decode,folder,materials,inspectFrame,shell,tetrahedral} from '../.vitepress/theme/tools/local-structure/series.mjs'
import {recordedTimes} from '../.vitepress/theme/tools/local-cluster.mjs'
import {keepOldAddresses} from '../.vitepress/old-addresses.mjs'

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

test('old crystallization bookmarks preserve language, atom, frame and section',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tools-local-structure-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 for(const base of ['tools','en/tools']){
  fs.mkdirSync(path.join(dir,base),{recursive:true})
  for(const name of ['crystal','local-structure'])fs.writeFileSync(path.join(dir,base,name+'.html'),name)
 }
 keepOldAddresses(dir)
 for(const base of ['tools','en/tools'])for(const suffix of ['.html','/index.html']){
  const page=fs.readFileSync(path.join(dir,base,'gst225'+suffix),'utf8')
  const search='?frame=179&atom=167&pair=1',hash='#extract'
  let target
  vm.runInNewContext(page.match(/<script>(.*?)<\/script>/)[1],{location:{search,hash,replace:url=>{target=url}}})
  assert.equal(target,'/'+base+'/local-structure'+search+hash)
  assert.match(page,/noindex/)
 }
})
