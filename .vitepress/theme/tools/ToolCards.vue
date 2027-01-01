<script setup>
import { nextTick, ref, watch } from 'vue'
import { withBase } from 'vitepress'
const props = defineProps({ items: { type: Array, required: true }, home: Boolean, nested: Boolean })
const previewCount = 6
const expanded = ref(false)
const cards = ref()
watch(() => props.items, () => { expanded.value = false })

async function togglePreview(event) {
  const button = event.currentTarget
  expanded.value = !expanded.value
  await nextTick()
  if (expanded.value) {
    cards.value.children[previewCount]?.focus({ preventScroll: true })
  } else {
    button.scrollIntoView({ block: 'center' })
  }
}
</script>

<template>
  <div ref="cards" class="cards" :class="{ home }" :id="home ? 'home-tool-cards' : undefined">
    <a v-for="(item, index) in items" :key="item.link" :href="withBase(item.link)" :title="item.text + ' — ' + item.summary"
      :class="{ 'past-preview': home && !expanded && index >= previewCount }">
      <span v-if="home" class="category">{{ item.category }}</span>
      <component :is="nested ? 'h4' : 'h3'" class="card-title">{{ item.text }}</component>
      <p>{{ item.summary }}</p>
    </a>
  </div>
  <button v-if="home && items.length > previewCount" class="toggle" type="button"
    aria-controls="home-tool-cards" :aria-expanded="expanded" @click="togglePreview">
    {{ expanded ? '折りたたむ' : 'すべてのツールを見る' }}
  </button>
</template>

<style scoped>
.toggle { display: none; }
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.cards.home {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.cards a {
  position: relative;
  display: block;
  padding: 22px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  box-shadow: var(--vp-shadow-1);
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition: border-color .2s;
}
.cards a::after {
  content: '→';
  position: absolute;
  top: 22px;
  right: 20px;
  line-height: 24px;
  color: var(--vp-c-brand-1);
  font-size: 20px;
}
.cards a:hover, .cards a:focus-visible { border-color: var(--vp-c-brand-1); }
.cards a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.cards a:hover .card-title, .cards a:focus-visible .card-title { color: var(--vp-c-brand-1); }
.cards .card-title {
  margin: 0 24px 10px 0;
  font-weight: 650;
  font-size: 18px;
  line-height: 1.5;
  text-wrap: balance;
}
.cards p {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.75;
}
.home a { padding: 17px 18px 19px; }
.home a::after { top: 14px; right: 16px; }
.category {
  display: block;
  margin: 0 22px 8px 0;
  font-size: 12px;
  line-height: 18px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}
.home .card-title { margin: 0 0 6px; font-size: 16px; }
@media (max-width: 959px) {
  .cards.home { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 850px) {
  .cards, .cards.home { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 570px) {
  .cards, .cards.home { grid-template-columns: 1fr; gap: 12px; }
  .cards .past-preview { display: none; }
  .toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 18px auto 0;
    padding: 8px 20px;
    min-height: 44px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 24px;
    color: var(--vp-c-brand-1);
    font-size: 14px;
    font-weight: 600;
    overflow-anchor: none;
  }
  .toggle:hover { background: var(--vp-c-brand-soft); }
  .toggle:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
  .toggle::after {
    content: '';
    width: 7px;
    height: 7px;
    border-right: 1.5px solid;
    border-bottom: 1.5px solid;
    transform: translateY(-2px) rotate(45deg);
  }
  .toggle[aria-expanded="true"]::after { transform: translateY(2px) rotate(225deg); }
  .cards a { padding: 16px 18px; }
  .cards a:lang(ja) { padding-inline: 13px; }
  .cards a::after { top: 15px; right: 16px; }
  .cards a:lang(ja)::after { right: 12px; }
  .cards .card-title { margin-bottom: 6px; }
  .category { margin-bottom: 4px; }
}
/* Keep all category grids on the same rhythm, including filtered results. */
.cards:not(.home) {gap:clamp(16px,1.8vw,24px)}
.cards:not(.home) a {background:var(--vp-c-bg);box-shadow:0 4px 14px #18153708;min-width:0}
.cards:not(.home) a::after {content:'→';font-weight:500}
.cards:not(.home) :is(.card-title,p) {display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
.cards:not(.home) .card-title {height:2lh;-webkit-line-clamp:2;text-wrap:pretty}
.cards:not(.home) p {height:3lh;-webkit-line-clamp:3;font-size:15px}
.cards:not(.home) .card-title {height:auto;min-height:1lh;-webkit-line-clamp:unset}
@media(max-width:570px) {
  .cards:not(.home) {gap:12px}
  .cards:not(.home) .card-title {font-size:16px;height:auto}
  .cards:not(.home) p {height:2lh;-webkit-line-clamp:2;font-size:14px}
}
.cards .card-title:lang(ja) { word-break: keep-all; overflow-wrap: anywhere; text-wrap: wrap; }
</style>
