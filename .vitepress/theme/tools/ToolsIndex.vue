<script setup>
import { ref, computed } from 'vue'
import { useData } from 'vitepress'
import { groups } from './menu.mjs'
import ToolCards from './ToolCards.vue'

const search = ref('')
const visible = computed(() => {
  const term = search.value.trim().normalize('NFKC').toLowerCase()
  return groups.map(g => ({ ...g, items: g.items.filter(t =>
    [t.text,t.summary,t.category,t.link].join(' ').normalize('NFKC').toLowerCase().includes(term)
  ) })).filter(g => g.items.length)
})
const { frontmatter } = useData()
</script>

<template>
  <main class="physics-tool">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
        <div class="tool-wrap"><input v-model="search" type="search" aria-label="ツールを検索" placeholder="ツールを検索　例　XRD、磁化、合金"></div>
    </header>
    <div class="tool-wrap tool-body">
      <section v-for="group in visible" :key="group.text">
        <h2>{{ group.text }}</h2>
        <ToolCards :items="group.items" />
      </section>
      <p v-if="!visible.length" role="status">該当するツールはありません。</p>
    </div>
  </main>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
input {margin-top:20px; width:min(100%,520px); padding:12px 18px; border-radius:12px; background:var(--vp-c-bg);color:var(--vp-c-text-1); border:1px solid var(--vp-c-divider)}
input:focus {outline:3px solid #c4b5fd}
p[role] {color:white}
section + section {margin-top:34px}
h2 {font-size:20px;line-height:30px;font-weight:650;margin-bottom:14px}
section:first-child h2 {color:white}
</style>
