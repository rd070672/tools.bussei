import { writeFileSync } from 'node:fs'
import { fields } from './theme/tools/menu.mjs'

const items = fields.map(({ text, items: [first] }) => ({
  title: first.text, path: first.link, detail: text
}))
if (!items.length) throw new Error('ダイジェストの項目がありません')
writeFileSync('src/public/digest.json',JSON.stringify(items.slice(0,5),null,2)+'\n')
