import {test} from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {file,jsonFile,prepareFiles,singleFile} from '../.vitepress/theme/tools/simulation-files.mjs'
import {buildZip} from '../.vitepress/theme/tools/dft/archive.mjs'
import {gridContent} from '../.vitepress/theme/tools/em/export.mjs'
import {resultFiles} from '../.vitepress/theme/tools/particles/io.mjs'

async function archive(collect){
 const zip=await buildZip(collect,new AbortController().signal,()=>{})
 return unzipSync(new Uint8Array(await zip.arrayBuffer()))
}
test('ZIP freezes the selected step, quotes CSV fields and matches standalone data',async()=>{
 let step=1
 const items=[
  file('a.csv','',()=>[['title','step'],['1,"a"',step]]),
  jsonFile('b.json','',()=>({step,v:new Float64Array([-1,2])})),
  file('c.png','',()=>Promise.resolve(new Blob([Uint8Array.of(137,80,78,71)])))
 ]
 const standalone=await Promise.all(items.map(singleFile))
 const collect=prepareFiles(items)
 step++
 const files=await archive(collect)
 assert.equal(JSON.parse(strFromU8(files['b.json'])).step,1)
 assert.deepEqual(JSON.parse(strFromU8(files['manifest.json'])).files,items.map(v=>v.name))
 assert.match(strFromU8(files['a.csv']),/"1,""a""",1/)
 assert.equal((await standalone[0].text()).replaceAll('\r\n','\n')+'\n',strFromU8(files['a.csv']).replace(/^\ufeff/,''))
 for(let i=1;i<items.length;i++)assert.deepEqual(files[items[i].name],new Uint8Array(await standalone[i].arrayBuffer()))
})
test('NPY preserves signed fields and VTK writes rows from bottom to top',()=>{
 const grid={n:2,h:2,dx:1},data=new Float64Array([-1,2,3,-4])
 const bytes=gridContent('npy',grid,data,'Bx')
 assert.deepEqual(new Float64Array(bytes.buffer,10+bytes[8]+256*bytes[9]),data)
 assert.match(gridContent('vtk',grid,data,'Bx'),/3 -4\n-1 2\n$/)
})
test('plasma without frames still saves sheath and impact results',async()=>{
 const r={frames:[],profile:[{distance:0,V:-2}],ions:[[2,15]]}
 const items=resultFiles({model:'ion'},r,undefined,null,true,false,false).filter(x=>!x.name.endsWith('.png'))
 const files=await archive(prepareFiles(items))
 assert.match(strFromU8(files['sheath.csv']),/0,-2/)
 assert.match(strFromU8(files['impacts.csv']),/2,15/)
})
