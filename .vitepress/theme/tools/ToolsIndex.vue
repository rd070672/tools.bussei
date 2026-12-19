<script setup>
import { computed, ref } from 'vue'
import { groups, tools, simulations } from './menu.mjs'
import ToolCards from './ToolCards.vue'

const search = ref('')
const category = ref('')
const visible = computed(() => {
  const words = search.value.normalize('NFKC').trim().toLowerCase().split(/\s+/)
  return groups.filter(g => !category.value || g.text === category.value)
    .map(g => ({ ...g, items: g.items.filter(t => {
      const text = [t.text,t.summary,t.category,t.keywords,t.link].join(' ').normalize('NFKC').toLowerCase()
      return words.every(word => text.includes(word))
    }) })).filter(g => g.items.length)
})
const simulation = computed(() => visible.value.find(g => g.text === simulations.text))
const count = computed(() => visible.value.reduce((sum,group) => sum+group.items.length,0))
</script>

<template>
  <main id="catalog" class="bussei-frame catalog" style="scroll-margin-top:130px">
    <div class="filter">
      <label>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
        <input ref="keyword" type="search" v-model="search" placeholder="ツールを検索　例　XRD、磁化、合金" aria-label="ツールを検索">
      </label>
      <select v-model="category" aria-label="分野で絞り込み">
        <option value="">すべての分野</option>
        <option v-for="g in groups" :key="g.text">{{ g.text }}</option>
      </select>
      <span role="status">{{ count }}<template v-if="search || category"> / {{ tools.length }}</template> 件</span>
      <button v-if="search || category" type="button" @click="search='';category=''; $refs.keyword.focus()">条件をクリア</button>
    </div>
    <section v-if="simulation" id="simulations">
      <h2>シミュレーション</h2>
      <ToolCards :items="simulation.items" />
    </section>
    <section v-for="group in visible.filter(g => g !== simulation)" :key="group.text">
      <h2>{{ group.text }}</h2>
      <ToolCards :items="group.items" />
    </section>
    <p v-if="!visible.length">
      該当するツールがありません。検索語を短くするか、「すべての分野」で検索してください。
    </p>
  </main>
</template>

<style scoped>
.catalog {position:relative;margin-top:calc(-1 * var(--filter-overlap,48px))}
.filter {display:flex;gap:16px;align-items:center;background:var(--vp-c-bg);border:1px solid var(--vp-c-divider);box-shadow:0 8px 26px #13284e10;padding:22px;border-radius:18px}
label {position:relative;flex:1;min-width:0}
svg {width:20px;position:absolute;top:14px;left:14px;stroke:currentColor;stroke-width:1.7;fill:none}
input,select {background:var(--vp-c-bg-soft);color:var(--vp-c-text-1);height:48px;border:1px solid var(--vp-c-divider);border-radius:11px;font-size:16px;padding:0 14px}
select {appearance:auto;cursor:pointer;min-width:230px}
input {width:100%;padding-left:44px}
input:focus,select:focus {outline:2px solid var(--accent);outline-offset:2px}
span {min-width:60px;text-align:center;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}
h2 {font-size:21px;line-height:1.45;font-weight:700;display:flex;align-items:center;gap:12px;margin:36px 0 16px}
h2::before {content:"";display:block;width:4px;height:21px;background:var(--accent);border-radius:3px}
#simulations {scroll-margin-top:150px;margin:32px 0 40px;padding:20px;border-radius:16px;background:var(--vp-c-brand-soft)}
#simulations h2 {margin-top:0}
p {margin-top:38px}
button {min-height:40px;padding:6px 10px;border-radius:8px;background:var(--vp-c-brand-soft);font-size:14px;color:var(--vp-c-brand-1);font-weight:600;text-decoration:underline}
@media(max-width:767px){
  button {width:100%}
  .filter {flex-wrap:wrap;padding:14px;gap:12px}
  label {flex:0 0 100%} select {min-width:0;flex:1;width:100%}
  input {padding-left:34px;padding-right:6px}svg{width:17px;left:10px}
  input::placeholder {font-size:13px}
  h2{font-size:19px;margin-top:28px}
}
</style>
