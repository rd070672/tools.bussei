<script setup>
import { onMounted, onUnmounted } from 'vue'
import { fields, simulations, multiscale } from './menu.mjs'
import ToolCards from './ToolCards.vue'

// A second click on the same hero link doesn't trigger hashchange.
function reveal(event) {
  const link = event.type === 'click' ? event.target.closest('a') : location
  if (link?.origin !== location.origin || link.pathname !== location.pathname) return
  if (link.hash !== '#catalog' && link.hash !== '#simulations' && link.hash !== '#multiscale') return
  const section = document.getElementById(link.hash.slice(1))
  if (section && !section.open) {
    section.open = true
    section.scrollIntoView()
  }
}
onMounted(() => {
  document.addEventListener('click', reveal, true)
  window.addEventListener('hashchange', reveal)
})
onUnmounted(() => {
  document.removeEventListener('click', reveal, true)
  window.removeEventListener('hashchange', reveal)
})
</script>

<template>
  <main class="bussei-frame catalog">
    <details id="catalog" open>
      <summary><h2>分野別ツール</h2></summary>
      <section v-for="group in fields" :key="group.text">
        <h3>{{ group.text }}</h3>
        <ToolCards :items="group.items" nested />
      </section>
    </details>
    <details id="simulations" open>
      <summary><h2>シミュレーション</h2></summary>
      <ToolCards :items="simulations.items" />
    </details>
    <details id="multiscale" open>
      <summary><h2>{{ multiscale.text }}</h2></summary>
      <ToolCards :items="multiscale.items.slice(0,-1)" />
      <a class="overview" :href="multiscale.items.at(-1).link">{{ multiscale.items.at(-1).text }} →</a>
    </details>
  </main>
</template>

<style scoped>
.overview { display:inline-block; margin-top:16px; color:var(--vp-c-brand-1); font-weight:600; }
.catalog { padding-top: 40px; }
details { scroll-margin-top: 90px; }
details + details, section + section { margin-top: 32px; }
summary {
  cursor: pointer;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--vp-c-brand-1);
  font-size: 1.25rem;
  line-height: 1.6;
  font-weight: 600;
}
details[open] > summary { margin-bottom: 16px; }
summary::marker, summary:hover { color: var(--vp-c-brand-1); }
summary:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 4px; }
h2 { display: inline; font: inherit; }
h3 { margin-bottom: 12px; font-size: 1.125rem; line-height: 1.6; font-weight: 650; }
</style>
