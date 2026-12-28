// The crystal viewer was published at /tools/crystal/ before it moved to /tools/crystal
// like every other tool. Keep the old address working for links and bookmarks.
// The canonical URL in the copied page already names the new address.
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

export const moved=['tools/crystal']
export function keepOldAddresses(dist){
 for(const page of moved)for(const path of [page,'en/'+page]){
   // An English edition pinned to an earlier release still has the old layout only.
   if(fs.existsSync(`${dist}/${path}.html`))fs.cpSync(`${dist}/${path}.html`,`${dist}/${path}/index.html`)
   else if(!fs.existsSync(`${dist}/${path}/index.html`))throw Error('Missing page '+path)
 }
}
// node .vitepress/old-addresses.mjs [build directory]
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)keepOldAddresses(process.argv[2]||'.vitepress/dist')
