import test from 'node:test'
import assert from 'node:assert/strict'
import {tools,simulations} from '../.vitepress/theme/tools/menu.mjs'
import {methodsFor} from '../.vitepress/theme/tools/methods.mjs'
import {modes as fem} from '../.vitepress/theme/tools/fem/model.mjs'
import {specimens} from '../.vitepress/theme/tools/fem/specimens.mjs'
import {modes as phase} from '../.vitepress/theme/tools/phase-models.mjs'
import {modes as md} from '../.vitepress/theme/tools/md/presets.mjs'
import {waves} from '../.vitepress/theme/tools/em/wave-models.mjs'
import {fields} from '../.vitepress/theme/tools/em/field-models.mjs'
import {mc} from '../.vitepress/theme/tools/particles/models.mjs'
import {plasma} from '../.vitepress/theme/tools/particles/plasma-models.mjs'

const ids=tools.map(t=>t.link.split('/').at(-1))
test('同じ現象の比較は両方向に移動でき、自己リンクや重複がない',()=>{
 for(const item of simulations.items)assert.ok(methodsFor(item.link.split('/').at(-1)).length,item.text)
 for(const id of ids){
  const rows=methodsFor(id)
  assert.equal(new Set(rows.map(r=>r.title)).size,rows.length)
  for(const {title,note,links} of rows){
   assert.ok(title&&note&&links.length)
   assert.equal(new Set(links.map(t=>t.id)).size,links.length)
   for(const target of links){
    assert.notEqual(id,target.id)
    assert.ok(target.text&&ids.includes(target.id),target.link)
    const back=methodsFor(target.id).find(r=>r.title===title)
    assert.ok(back?.links.some(t=>t.id===id),target.link)
   }
  }
 }
})

test('移動先のモード・例題・試験片が各ツールで選べる',()=>{
 const options={fem,md:{...md,melt:true,diffusion:true},'phase-field':phase,
  'monte-carlo':mc,plasma,electromagnetics:fields,fdtd:waves}
 for(const {id,link} of ids.flatMap(methodsFor).flatMap(r=>r.links)){
  const {pathname,searchParams:q}=new URL(link,'https://example.org')
  assert.equal(pathname,'/tools/'+id)
  if(!options[id]){assert.equal(q.size,0);continue}
  const mode=q.get('mode')
  assert.ok(Object.hasOwn(options[id],mode),link)
  if(['monte-carlo','plasma','electromagnetics','fdtd'].includes(id))
   assert.ok(Object.hasOwn(options[id][mode][1],q.get('model')),link)
  if(q.has('shape'))assert.ok(id==='fem'&&Object.hasOwn(specimens,q.get('shape')),link)
 }
})

test('FEMからき裂進展と円孔周囲の集中を該当モデルで開ける',()=>{
 const links=methodsFor('fem').flatMap(row=>row.links.map(t=>t.link))
 for(const target of ['phase-field?mode=crack','md?mode=crack','electromagnetics?mode=current&model=hole'])
  assert.ok(links.includes('/tools/'+target))
})
