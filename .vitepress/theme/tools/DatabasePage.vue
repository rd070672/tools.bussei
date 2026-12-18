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
      <div class="vp-doc notes"><slot name="notes" /></div>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
@media(max-width:375px) { .tool-wrap {width:calc(100% - 20px)} }
</style>
