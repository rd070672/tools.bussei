import { readFileSync } from 'node:fs'
import { buildSync } from 'esbuild'

// Bundle locally at build time. The isolated document requires no network access,
// including when VitePress is served by a host without cross-origin headers.
export function structureFrame(name) {
  const dir = 'src/public/tools/crystal/'
  const template = '.vitepress/theme/tools/' + name + '.html'
  return {
    watch: ['.vitepress/theme/english/viewer.mjs', dir + '*.mjs', dir + '*.css', dir + '*.json', template, '.vitepress/theme/tools/crystal.html', '.vitepress/theme/tools/assistant-fields.mjs'],
    load() {
      const read = path => readFileSync(path, 'utf8')
      const js = buildSync({
        entryPoints: [dir + (name === 'crystal' ? 'app' : name) + '.mjs'],
        bundle: true, write: false, minify: true, target: 'es2022', format: 'iife'
      }).outputFiles[0].text
      const css = read(dir+'viewer.css') + (name==='crystal'?'':read(dir+name+'.css'))
      const html = name==='tem' || name==='xrd'
        ? read('.vitepress/theme/tools/crystal.html').replace('<div class="stage">',()=>read(template)+'<div class="stage">')
        : read(template)
      return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<style>${css}</style></head><body>${html}
<script>
for (const type of ['input','change','drop','click']) {
  document.addEventListener(type, event => {
    if (!event.isTrusted || (type==='click' && !event.target.closest('button:not(#clear):not(#reset)'))) return
    parent.postMessage({parametersChanged:true}, '*')
  }, true)
}
for (const type of ['change','drop']) {
  document.addEventListener(type, event => {
    if (event.target.files?.length || event.dataTransfer?.files.length) parent.postMessage({hasFile:true}, '*')
  }, true)
}
document.addEventListener('click', event => {
  if (!event.target.closest('#reset, #clear')) return
  event.stopImmediatePropagation()
  parent.postMessage({requestReset:true}, '*')
}, true)
new ResizeObserver(()=>parent.postMessage({height:document.body.offsetHeight}, '*')).observe(document.body)
window.addEventListener('message', e=>{
  if(e.source!==parent)return
  if(e.data?.showResult){
    const target=document.querySelector('#xPattern,#images,#match')||document.querySelector('.viewer')
    if(target)parent.postMessage({resultOffset:Math.round(target.getBoundingClientRect().top)},'*')
    return
  }
  if(typeof e.data?.dark!=='boolean')return
  if(e.data.english) (${read('.vitepress/theme/english/viewer.mjs').replace('export default ', '')})(e.data.english)
  document.documentElement.dataset.theme=e.data.dark?'dark':'light'
  window.dispatchEvent(new Event('palette'))
})
;${js}
;(${read('.vitepress/theme/tools/assistant-fields.mjs').replace('export default ', '')})(${JSON.stringify(name)})
</script></body></html>`
    }
  }
}
