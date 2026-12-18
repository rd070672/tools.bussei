<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { tools } from './menu.mjs'

const { frontmatter } = useData()
const others = computed(() => {
  const page = frontmatter.value
  const current = page.toolPath ?? '/tools/' + page.tool
  return tools.filter(item => item.link !== current)
})
</script>

<template>
  <footer class="tool-footer">
    <h2 id="物性計算ツール"><a :href="withBase('/tools/')">物性計算ツール</a></h2>
    <nav aria-labelledby="物性計算ツール">
      <a v-for="item in others" :key="item.link" :href="withBase(item.link)"
        :target="item.target" :rel="item.rel">{{ item.text }} <span aria-hidden="true">{{ item.target ? '↗' : '→' }}</span></a>
    </nav>
  </footer>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.tool-footer { padding-top: 1.75rem; }
h2 { margin: 0 0 18px; font-size: 22px; font-weight: 650; line-height: 1.5; text-align: left; }
h2 a:hover { color: var(--accent); }
</style>
