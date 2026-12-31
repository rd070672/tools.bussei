<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { fields, methods, coupled, overview, views } from './menu.mjs'
import ToolCards from './ToolCards.vue'

const active = ref('catalog')
const lists = [
  { id: 'catalog', groups: fields },
  { id: 'simulations', groups: methods }
]

// Keep the native disclosure state when switching views. A direct field link opens its target.
async function reveal() {
  const id = location.hash.slice(1)
  if (fields.some(field => field.id === id)) {
    active.value = 'catalog'
    await nextTick()
    const target = document.getElementById(id)
    if (target) {
      target.open = true
      target.scrollIntoView()
    }
  } else if (!id || views.some(view => view.id === id)) {
    active.value = id || 'catalog'
  }
}

// Selecting a field again from the header may leave the URL unchanged.
function repeatLink(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = event.target.closest('a')
  if (link?.hash && link.href === location.href) reveal()
}
onMounted(() => {
  reveal()
  document.addEventListener('click', repeatLink)
  window.addEventListener('hashchange', reveal)
})
onUnmounted(() => {
  document.removeEventListener('click', repeatLink)
  window.removeEventListener('hashchange', reveal)
})
</script>

<template>
  <main class="bussei-frame catalog">
    <nav aria-label="ツールの探し方">
      <a v-for="view in views" :id="view.id" :key="view.id" :href="'#' + view.id"
        :aria-current="active === view.id ? 'location' : undefined">{{ view.text }}</a>
    </nav>

    <section v-for="list in lists" v-show="active === list.id" :key="list.id" :aria-labelledby="list.id">
      <details v-for="group in list.groups" :id="group.id" :key="group.id" open>
        <summary><h2>{{ group.text }}</h2><small>{{ group.items.length }}</small></summary>
        <div class="content">
          <ToolCards :items="group.items" />
          <div v-if="group.related.length" class="related">
            <strong>関連ツール</strong>
            <a v-for="item in group.related" :key="item.link" :href="withBase(item.link)">{{ item.text }}</a>
          </div>
        </div>
      </details>
    </section>

    <section v-show="active === 'multiscale'" aria-labelledby="multiscale">
      <a class="overview" :href="withBase(overview.link)">{{ overview.text }} →</a>
      <article class="model" v-for="item in coupled" :key="item.link">
        <h2>{{ item.text }}</h2>
        <p class="content">{{ item.summary }}</p>
        <a class="launch" :href="withBase(item.link)" :title="item.text">
          <span>計算を開く</span> <span aria-hidden="true">→</span>
          <span class="visually-hidden">{{ item.text }}</span>
        </a>
      </article>
    </section>
  </main>
</template>

<style scoped>
.catalog { padding-block:20px 48px; }
nav { display:flex; gap:clamp(16px, 2.4vw, 36px); border-bottom:1px solid var(--vp-c-divider); }
nav a { padding:16px 0; border-bottom:3px solid transparent; font-weight:650; color:var(--vp-c-text-2); }
nav a[aria-current] { color:var(--vp-c-brand-1); border-color:currentColor; }
a:hover, summary:hover, details[open] summary { color:var(--vp-c-brand-1); }
a:focus-visible, summary:focus-visible { outline:2px solid var(--vp-c-brand-1); outline-offset:2px; }
section { margin-top:12px; }
details, .model { border-bottom:1px solid var(--vp-c-divider); }
summary {
  display:flex; align-items:center; gap:12px; cursor:pointer; list-style:none;
  min-height:60px; padding:14px 4px; line-height:1.55;
}
summary::-webkit-details-marker { display:none; }
summary::before {
  content:''; flex:none; border-block:6px solid transparent;
  border-left:9px solid var(--vp-c-brand-1); margin:0 3px;
}
details[open] summary::before { transform:rotate(90deg); }
h2 { font-size:18px; font-weight:650; }
small { flex:none; background:var(--vp-c-bg-soft); border-radius:20px; text-align:center; min-width:26px; line-height:26px; font-size:14px; font-weight:600; color:var(--vp-c-text-2); }
.content { padding:4px 0 24px; }
.related { display:flex; flex-wrap:wrap; gap:5px 18px; margin-top:14px; font-size:14px; color:var(--vp-c-text-2); }
section a { color:var(--vp-c-brand-1); font-size:14px; font-weight:550; }
section a:hover { text-decoration:underline; text-underline-offset:4px; }
.overview { display:inline-block; padding-block:10px; }
.model { position:relative; }
.model h2 { padding:16px 10rem 8px 0; line-height:1.55; }
.model .content { color:var(--vp-c-text-2); line-height:1.8; }
.launch { position:absolute; right:4px; top:8px; display:flex; align-items:center; gap:6px; min-height:44px; }
.visually-hidden { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
@media (max-width:670px) {
  .catalog { padding-top:12px; }
  nav { justify-content:space-between; gap:6px; }
  nav a { display:grid; align-items:center; font-size:clamp(12px,3.5vw,15px); text-align:center; line-height:1.4; padding:12px 0; text-wrap:balance; }
  h2 { font-size:16px; }
  .related strong { width:100%; }
  .model h2 { padding-right:50px; }
  .launch { width:44px; justify-content:center; font-size:20px; }
  .launch span:first-child { display:none; }
}
</style>
