<script setup>
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { fields as groups, tools } from './menu.mjs'
import ToolCards from './ToolCards.vue'

const selected = ref('')
const visible = computed(() => groups.find(group => group.text === selected.value)?.items ?? tools)
</script>

<template>
  <section class="home-tools" aria-labelledby="物性計算ツール">
    <div class="tools-heading">
      <h2 id="物性計算ツール"><a :href="withBase('/tools/')">物性計算ツール</a></h2>
      <select v-model="selected" aria-label="物性計算ツールを分野で絞り込む">
        <option value="">すべての分野</option>
        <option v-for="group in groups" :key="group.text" :value="group.text">{{ group.text }}</option>
      </select>
    </div>
    <ToolCards :items="visible" home />
  </section>
</template>

<style scoped>
.home-tools { margin-top: 48px; }
.tools-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 20px;
  padding-bottom: 14px;
  border-bottom: 2px solid var(--vp-c-brand-1);
}
.home-tools h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-size: 22px;
  line-height: 1.5;
  scroll-margin-top: 90px;
}
.home-tools h2 a { color: inherit; font-weight: inherit; text-decoration: none; }
.home-tools h2 a:hover { color: var(--vp-c-brand-1); }
.home-tools select {
  appearance: auto;
  padding: 6px 10px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  border: 1px solid var(--vp-c-border);
  border-radius: 7px;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
}
.home-tools :is(select,a):focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
@media (max-width: 560px) {
  .home-tools h2 { font-size: 18px; }
  .home-tools select { font-size: 13px; padding-inline: 6px; }
}
</style>
