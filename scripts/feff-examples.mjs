// Run with node scripts/feff-examples.mjs [--collect] in the Tools checkout.
// Execute each input with feff-local.py before --collect.
import fs from 'node:fs'
import {example,presets,defaults} from '../.vitepress/theme/tools/feff/structure.mjs'
import {inputZip,jobFor,readZip} from '../.vitepress/theme/tools/feff/archive.mjs'
const path='.cache/feff-examples'
fs.mkdirSync(path,{recursive:true})
for(const p of presets){
 const job=jobFor(example(p.id),p.sites,p.weights,defaults,p.name)
 if(process.argv.includes('--collect')){
  const file=fs.readFileSync(path+'/'+p.id+'.result.zip')
  const {sites}=readZip(file)
  console.log(p.id,sites.map(s=>s.paths.length))
  fs.writeFileSync('src/public/tools/feff/'+p.id+'.zip',file)
 }else fs.writeFileSync(path+'/'+p.id+'.zip',inputZip(job))
}
