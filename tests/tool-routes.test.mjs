import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import {keepOldAddresses,redirects} from '../.vitepress/old-addresses.mjs'
import {renamedTools,toolPath} from '../.vitepress/theme/tools/tool-routes.mjs'
import {tools} from '../.vitepress/theme/tools/menu.mjs'

test('published links have a unique destination, a menu entry and a page',()=>{
 const names=Object.values(renamedTools)
 assert.equal(new Set(names).size,names.length)
 for(const [previous,current] of Object.entries(renamedTools)){
  const url='/tools/'+current
  assert.equal(toolPath(previous),url)
  assert.equal(toolPath(current),url)
  assert.equal(tools.filter(t=>t.link===url).length,1)
  assert.ok(!tools.some(t=>t.link==='/tools/'+previous))
  const source=fs.readFileSync('src/tool-'+current+'.md','utf8')
  assert.ok(source.includes('toolPath: '+url+'\n')||source.includes('toolPath: '+url+'\r\n'))
 }
})

test('Rietveld and FEFF keep the established public paths',()=>{
 for(const id of ['rietveld','feff']){
  const url='/tools/'+id
  assert.equal(toolPath(id),url)
  assert.equal(tools.filter(t=>t.link===url).length,1)
  assert.ok(!Object.hasOwn(redirects,id))
  assert.ok(fs.readFileSync('src/tool-'+id+'.md','utf8').includes('toolPath: '+url))
 }
})

test('old tool bookmarks preserve language, example, atom, frame and section',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tools-local-structure-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 for(const base of ['tools','en/tools']){
  fs.mkdirSync(path.join(dir,base),{recursive:true})
  for(const name of ['crystal',...Object.values(redirects)])fs.writeFileSync(path.join(dir,base,name+'.html'),name)
 }
 keepOldAddresses(dir)
 for(const base of ['tools','en/tools'])for(const [previous,current] of Object.entries(redirects))for(const suffix of ['.html','/index.html']){
  const page=fs.readFileSync(path.join(dir,base,previous+suffix),'utf8')
  const search='?example=lab6&frame=179&atom=167&pair=1',hash='#extract'
  let target
  vm.runInNewContext(page.match(/<script>(.*?)<\/script>/)[1],{location:{search,hash,replace:url=>{target=url}}})
  assert.equal(target,'/'+base+'/'+current+search+hash)
  assert.match(page,/noindex/)
  assert.ok(page.includes('https://tools.bussei.jp/'+base+'/'+current+'"'))
 }
})

test('both update modes include the redirect generator needed by the postbuild step',()=>{
 const lines=fs.readFileSync('up.cmd','utf8').split(/\r?\n/).filter(l=>/^\s*git add -- src /.test(l))
 assert.equal(lines.length,2)
 for(const line of lines)assert.ok(line.split(/\s+/).includes('.vitepress/old-addresses.mjs'))
})
