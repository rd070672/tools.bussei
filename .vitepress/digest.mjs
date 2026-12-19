import { readFileSync, writeFileSync } from 'node:fs'
const source = readFileSync('src/index.md','utf8')
import { groups } from './theme/tools/menu.mjs'
const items = groups.map(({text,items})=>({title:items[0].text,path:items[0].link,detail:text}))
if (!items.length) throw new Error('ダイジェストの項目がありません')
writeFileSync('src/public/digest.json',JSON.stringify(items.slice(0,5),null,2)+'\n')
