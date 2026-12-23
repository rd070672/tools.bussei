<script setup>
import {computed,ref} from 'vue'
import { groups, simulations } from './menu.mjs'
import ToolCards from './ToolCards.vue'
const query=ref('')
const visible=computed(()=>{
 const words=query.value.toLowerCase().trim().split(/\s+/)
 return groups.map(group=>({group,items:group.items.filter(t=>words.every(w=>[t.text,t.category,t.keywords,t.summary,t.link].join(' ').toLowerCase().includes(w)))})).filter(g=>g.items.length)
})
</script>

<template>
  <main id="catalog" class="bussei-frame catalog">
    <input v-model="query" type="search" aria-label="ツールを検索" placeholder="名前・測定法・目的で検索　例　XRD、磁歪、SQS">
    <p v-if="!visible.length" role="status">該当するツールがありません。検索語を変えてください。</p>
    <section v-for="{group,items} in visible" :key="group.text" :id="group === simulations ? 'simulations' : undefined">
      <h2>{{ group.text }}</h2>
      <ToolCards :items="items" />
    </section>
  </main>
</template>

<style scoped>
input{padding:12px 16px;border:1px solid var(--vp-c-divider);border-radius:10px;width:min(100%,580px);margin-bottom:24px;background:var(--vp-c-bg)}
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
