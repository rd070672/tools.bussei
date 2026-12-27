<script setup>
import { useData } from 'vitepress'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
defineEmits(['reset'])
const { frontmatter }=useData()
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
    </header>
    <main class="tool-wrap tool-body">
      <ToolGuide @reset="$emit('reset')" />
      <slot />
      <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot name="notes" /></div></details>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
@media(max-width:375px) { .tool-wrap {width:calc(100% - 20px)} }
</style>
