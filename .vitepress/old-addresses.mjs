// The crystal viewer was published at /tools/crystal/ before it moved to /tools/crystal
// like every other tool. Keep the old address working for links and bookmarks.
// The canonical URL in the copied page already names the new address.
import fs from 'node:fs'
import {renamedTools} from './theme/tools/tool-routes.mjs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

// FEFF also has a public directory containing examples and the Python launcher.
export const moved=['tools/crystal','tools/feff']
export const redirects={
 ...renamedTools,
 // URLs used in the preview before the original method names were retained.
 'xrd-phase-analysis':'rietveld',
 'xafs-simulation':'feff'
}
// Static hosting has no server-side rewrite table. Keep old bookmarks,
// including the selected atom, frame, pair and section, out of the sitemap.
function toolRedirect(dist,lang,previous,current){
 let from=lang+'tools/'+previous,to=lang+'tools/'+current
 if(!fs.existsSync(path.join(dist,to+'.html'))){
  // A Japanese-only release may retain an older English edition.
  if(!lang||!fs.existsSync(path.join(dist,from+'.html')))throw Error('Missing page '+to)
  ;[from,to]=[to,from]
 }
 const label=lang?'Open tool':'移動先のツールを開く'
 const html=`<!doctype html><html lang="${lang?'en':'ja'}"><head><meta charset="utf-8">
<title>${label}</title><meta name="robots" content="noindex,follow">
<link rel="canonical" href="https://tools.bussei.jp/${to}">
<script>location.replace('/${to}'+location.search+location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=/${to}"></noscript>
</head><body><a href="/${to}">${label}</a></body></html>`
 fs.mkdirSync(path.join(dist,from),{recursive:true})
 for(const suffix of ['.html','/index.html'])fs.writeFileSync(path.join(dist,from+suffix),html)
}
export function keepOldAddresses(dist){
 for(const [previous,current] of Object.entries(redirects)){
   for(const lang of ['','en/'])toolRedirect(dist,lang,previous,current)
 }
 for(const page of moved)for(const path of [page,'en/'+page]){
   // An English edition pinned to an earlier release still has the old layout only.
   if(fs.existsSync(`${dist}/${path}.html`))fs.cpSync(`${dist}/${path}.html`,`${dist}/${path}/index.html`)
   else if(!fs.existsSync(`${dist}/${path}/index.html`))throw Error('Missing page '+path)
 }
}
// node .vitepress/old-addresses.mjs [build directory]
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)keepOldAddresses(process.argv[2]||'.vitepress/dist')
