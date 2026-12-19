<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { groups } from './menu.mjs'

const { frontmatter } = useData()
const refs = computed(() => frontmatter.value.toolReferences || [])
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
    <section v-for="group in others" :key="group.text">
      <h3>{{ group.text }}</h3>
      <nav :aria-label="group.text">
        <a v-for="item in group.items" :key="item.link" :href="withBase(item.link)"
          :target="item.target" :rel="item.rel">{{ item.text }} <span aria-hidden="true">{{ item.target ? '↗' : '→' }}</span></a>
      </nav>
    </section>
  </footer>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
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
