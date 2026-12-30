import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {configs} from '../.vitepress/theme/tools/coupling/lattice/settings.mjs'
import {phase} from '../.vitepress/theme/tools/coupling/lattice/phase.mjs'
import {mechanical} from '../.vitepress/theme/tools/coupling/lattice/mechanical.mjs'
import {pack} from '../.vitepress/theme/tools/coupling/lattice/archive.mjs'

for(const kind of ['pf','fem']){
  const p=configs[kind],frames=[],next=kind==='pf'?phase(p):mechanical(p)
  for(let f;(f=next());)frames.push(f)
  console.log(kind,frames.at(-1).stats)
  writeFileSync('src/public/tools/mc-'+kind+'.bin',gzipSync(Buffer.concat(pack(p,frames))))
}
