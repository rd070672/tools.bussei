import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {create} from '../.vitepress/theme/tools/coupling/segregation/solve.mjs'
import {defaults} from '../.vitepress/theme/tools/coupling/segregation/config.mjs'

const read=name=>fs.readFileSync('src/public/tools/eam/'+name,'utf8')
const next=await create(defaults,read),frames=[]
for(let f;(f=next());)frames.push(f)
const data=JSON.stringify({p:defaults,frames},(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v)
fs.writeFileSync('src/public/tools/md-mc.bin',gzipSync(data))
