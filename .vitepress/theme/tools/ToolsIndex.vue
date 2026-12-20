<script setup>
import { groups, simulations } from './menu.mjs'
import ToolCards from './ToolCards.vue'
</script>

<template>
  <main id="catalog" class="bussei-frame catalog">
    <section v-for="group in groups" :key="group.text" :id="group === simulations ? 'simulations' : undefined">
      <h2>{{ group.text }}</h2>
      <ToolCards :items="group.items" />
    </section>
  </main>
</template>

<style scoped>
.catalog {padding-top:40px;scroll-margin-top:110px}
section {scroll-margin-top:150px}
section + section {margin-top:32px}
h2 {
  margin:0 0 16px;
  padding-bottom:10px;
  border-bottom:2px solid var(--vp-c-brand-1);
  font-size:1.25rem;
  line-height:1.6;
  font-weight:600;
}
</style>
