<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { groups } from './menu.mjs'
import { methodsFor } from './methods.mjs'

const { frontmatter } = useData()
const refs = computed(() => frontmatter.value.toolReferences || [])
const currentId = computed(() => frontmatter.value.tool || frontmatter.value.toolPath?.split('/').filter(Boolean).at(-1))
const comparisons = computed(() => methodsFor(currentId.value))
const related=computed(()=>{
 const id=currentId.value
 const linked=new Set(comparisons.value.flatMap(row=>row.links.map(item=>item.id)))
 const paths=[
  ['particles','md','trajectory','micromagnetics'],
  ['fem','phase-field','film-stress','electromagnetics'],
  ['mae','dft','micromagnetics'],
  ['gst225','trajectory','neb','dft','kinetics'],['neb','md','monte-carlo'],
  ['magnetic-units','demag','domain-wall','micromagnetics'],['magnetostriction','micromagnetics','fmr','film-stress'],
  ['skin-depth','electromagnetics','fdtd'],['xray','xafs','xps','elements'],['xps','mean-free-path','clebsch-gordan'],
  ['crystal','xrd','rietveld','tem'],['sqs','crystal-ai','crystal','dft'],['brillouin','pole-figure','crystal','dft'],
  ['interface','film-stress','crystal','dft'],['elements','composition','mixing','ellingham'],
  ['kinetics','nano','phase-field','monte-carlo'],['md','trajectory','sqs','monte-carlo'],['gst225','trajectory','md','sqs'],['neb','dft','monte-carlo'],['plasma','electromagnetics','mean-free-path']
 ]
 const tools=groups.flatMap(g=>g.items)
 return [...new Set(paths.filter(p=>p.includes(id)).flat())].filter(k=>k!==id&&!linked.has(k)).slice(0,5)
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
  <section v-if="comparisons.length" class="method-links" aria-labelledby="method-heading">
    <h2 id="method-heading">別の手法で比較</h2>
    <p>リンク先は別のタブで開きます。入力値は引き継がれません。寸法・単位・境界条件を確認して比較してください。</p>
    <div v-for="row in comparisons" :key="row.title" class="method-row">
      <div><h3>{{row.title}}</h3><p>{{row.note}}</p></div>
      <div class="destinations">
        <a v-for="item in row.links" :key="item.link" :href="withBase(item.link)" target="_blank" rel="noopener">
          <span>{{item.text}}</span><span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  </section>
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
    <h2 id="物性計算ツール"><a :href="withBase('/tools/')">物性計算ツール</a></h2>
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
.method-links{margin:28px 0;scroll-margin-top:calc(var(--tool-sticky-top,100px) + 76px)}
.method-links h2{margin-bottom:6px}
.method-links p{margin:0;color:var(--vp-c-text-2);font-size:14px;line-height:1.7}
.method-links>p{margin-bottom:14px}
.method-row{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);align-items:center;gap:8px 24px;border-top:1px solid var(--line);padding:15px 0}
.method-row h3{margin:0 0 4px;font-size:16px;color:var(--vp-c-text-1)}
.destinations{display:grid;gap:7px}
.destinations a{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border:1px solid var(--line);border-radius:8px;color:var(--accent);font-weight:600;font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.destinations a:hover,.destinations a:focus-visible{border-color:var(--accent);background:var(--vp-c-brand-soft)}
@media(max-width:720px){.method-row{grid-template-columns:minmax(0,1fr)}}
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
