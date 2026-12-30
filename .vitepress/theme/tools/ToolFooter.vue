<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { useData, withBase } from 'vitepress'
import { groups } from './menu.mjs'

const { frontmatter } = useData()
// VitePress のページ内遷移では、スクロール前に参照先の解説を開く。
function revealArticle() {
  if (!location.hash) return
  let id
  try { id = decodeURIComponent(location.hash.slice(1)) } catch { return }
  const target = document.getElementById(id)
  const notes = target?.closest('details.notes')
  if (!notes) return
  for (let node = target; node; node = node.parentElement) {
    if (node.tagName === 'DETAILS') node.open = true
    if (node === notes) break
  }
}
onMounted(() => {
  revealArticle()
  window.addEventListener('hashchange', revealArticle)
})
onUnmounted(() => window.removeEventListener('hashchange', revealArticle))

const refs = computed(() => frontmatter.value.toolReferences || [])
const related=computed(()=>{
 const id=frontmatter.value.tool||frontmatter.value.toolPath?.split('/').filter(Boolean).at(-1)
 const paths=[
  ...['md','phase-field','fem','dft','micromagnetics'].map(key=>[key,'multiscale']),
  ['particles','md','trajectory','micromagnetics'],
  ['fem','phase-field','film-stress','electromagnetics'],
  ['mae','dft','micromagnetics'],
  ['local-structure','trajectory','reaction-path','dft','kinetics'],['reaction-path','md','monte-carlo'],
  ['magnetic-units','demag','domain-wall','micromagnetics'],['magnetostriction','micromagnetics','fmr','film-stress'],
  ['skin-depth','electromagnetics','fdtd'],['xray','xafs-thickness','feff','xps','elements'],['feff','crystal','md','dft','xrd'],['xps','mean-free-path','clebsch-gordan'],
  ['crystal','xrd','rietveld','tem'],['alloy-order','crystal-ai','crystal','dft'],['brillouin','pole-figure','crystal','dft'],
  ['interface','film-stress','crystal','dft'],['elements','composition','mixing','ellingham'],
  ['kinetics','nucleation-growth','phase-field','monte-carlo'],['md','trajectory','alloy-order','monte-carlo'],['local-structure','trajectory','md','alloy-order'],['plasma','electromagnetics','mean-free-path']
 ]
 const tools=groups.flatMap(g=>g.items)
 return [...new Set(paths.filter(p=>p.includes(id)).flat())].filter(k=>k!==id).slice(0,5)
   .map(k=>tools.find(t=>t.link.split('/').filter(Boolean).at(-1)===k)).filter(Boolean)
})
const others = computed(() => {
  const page = frontmatter.value
  const current = page.toolPath ?? '/tools/' + page.tool
  const related = groups.find(group => group.items.some(item => item.link === current))
  if (!related) return groups
  return [
    { ...related, items: related.items.filter(item => item.link !== current) },
    ...groups.filter(group => group !== related)
  ].filter(group => group.items.length)
})
</script>

<template>
  <section v-if="related.length" class="related">
    <h2>関連ツール</h2>
    <nav><a v-for="item in related" :key="item.link" :href="withBase(item.link)"><strong>{{item.text}} →</strong><small>{{item.summary}}</small></a></nav>
  </section>
  <section v-if="refs.length > 2" class="sources" aria-labelledby="tool-sources">
    <h2 id="tool-sources">参考文献・データ出典</h2>
    <ol>
      <li v-for="ref in refs" :id="'tool-ref-'+ref.number" :key="ref.href">
        <span>[{{ref.number}}]</span>
        <div><a :href="ref.href">{{ref.label}}</a>　{{ref.publisher === 'doi.org' ? 'DOI ' + ref.href.split('doi.org/')[1] : ref.publisher}}</div>
      </li>
    </ol>
  </section>
  <footer class="tool-footer">
    <h2 id="物性計算ツール"><a :href="withBase('/#catalog')">物性計算ツール</a></h2>
    <details><summary>すべての分野を表示</summary>
    <section v-for="group in others" :key="group.text">
      <h3>{{ group.text }}</h3>
      <nav :aria-label="group.text">
        <a v-for="item in group.items" :key="item.link" :href="withBase(item.link)"
          :target="item.target" :rel="item.rel">{{ item.text }} <span aria-hidden="true">{{ item.target ? '↗' : '→' }}</span></a>
      </nav>
    </section>
    </details>
  </footer>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.related{margin:28px 0}
.related nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(275px,100%),1fr));gap:10px}
.related nav a{display:block;padding:14px;border-radius:10px;border:1px solid var(--line);background:var(--vp-c-bg)}
.related nav a:hover{border-color:var(--accent)}
.related strong{color:var(--accent);font-weight:600}
.related small{display:block;margin-top:5px;font-size:13px;color:var(--muted);line-height:1.6}
summary{cursor:pointer;color:var(--vp-c-brand-1)}
.sources {margin-block:24px;color:var(--vp-c-text-2);font-size:14px;line-height:1.8}
.sources li {display:flex;gap:12px;overflow-wrap:anywhere;padding:5px 0}
.sources li:target {background:var(--vp-c-brand-soft)}
.sources li span {min-width:2em}
.sources a {color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.tool-footer { padding-top: 1.75rem; }
h2 { margin: 0 0 18px; font-size: 22px; font-weight: 650; line-height: 1.5; text-align: left; }
h2 a:hover { color: var(--accent); }
h3 { margin: 1.5rem 0 .75rem; font-size: 16px; font-weight: 600; color: var(--vp-c-brand-1); }
nav { grid-template-columns: repeat(auto-fill, minmax(min(100%, 245px), 1fr)); }
</style>
