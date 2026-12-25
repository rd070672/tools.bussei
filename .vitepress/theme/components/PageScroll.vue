<script setup lang="ts">
defineProps<{compact?:boolean}>()
function ask(){
  document.querySelector('#bussei-chat')?.shadowRoot?.querySelector<HTMLButtonElement>('.launch')?.click()
}
const controls = [
  { direction: 'up', label: 'ページの先頭へ' },
  { direction: 'down', label: 'ページの末尾へ' }
] as const

function jump(direction: 'up' | 'down') {
  window.scrollTo({
    top: direction === 'up' ? 0 : document.documentElement.scrollHeight,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  })
}
</script>

<template>
  <div :class="compact ? 'nav-tools' : 'page-scroll'"  role="group" aria-label="ページ内の移動">
    <button v-if="compact" type="button" class="ask" aria-label="Bussei LLM" @click="ask">LLM</button>
    <button v-for="{ direction, label } in controls" :key="direction" type="button"
      :aria-label="label" :title="label" @click="jump(direction)">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        :class="direction">
        <path d="M12 4v16m-7-7 7 7 7-7" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
:global(:root) {
  --bussei-scroll-right: calc(clamp(6px, (var(--series-gutter, 76px) - 44px) / 2, 16px) + env(safe-area-inset-right, 0px));
  --bussei-scroll-bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  --bussei-scroll-size: 44px;
  --bussei-scroll-gap: 8px;
  --bussei-launch-bottom: var(--bussei-scroll-bottom);
}
.page-scroll {
  position: fixed;
  right: var(--bussei-scroll-right);
  bottom: var(--bussei-scroll-bottom);
  z-index: 10;
  display: grid;
  gap: var(--bussei-scroll-gap);
  pointer-events: none;
}
body:has(#bussei-chat:not([data-inline])) .page-scroll {
  bottom: calc(var(--bussei-scroll-bottom) + 64px);
}
.page-scroll button {
  display: grid;
  place-items: center;
  width: var(--bussei-scroll-size);
  height: var(--bussei-scroll-size);
  border: 1px solid currentColor;
  border-radius: 50%;
  background: var(--vp-c-bg-elv);
  color: var(--vp-c-brand-1);
  box-shadow: 0 2px 6px rgb(0 0 0 / 16%);
  pointer-events: auto;
}
.page-scroll button:hover {
  background: color-mix(in srgb, var(--accent) 10%, var(--vp-c-bg-elv));
  color: var(--vp-c-brand-1);
}
.page-scroll button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.up { transform: rotate(180deg); }
@media (max-width: 639px) {
  :global(:root) {
    --bussei-scroll-right: calc(8px + env(safe-area-inset-right, 0px));
    --bussei-scroll-size: 40px;
  }
  .page-scroll button { position: relative; }
  /* 見た目を小さくしてもタップ領域は44pxを保つ。 */
  .page-scroll button::before { content: ''; position: absolute; inset: -3px; }
  .page-scroll svg { width: 20px; height: 20px; }
}
:global(body:has(.VPNavScreen, .VPLocalSearchBox, dialog[open]) .page-scroll) { display: none; }

.nav-tools,.nav-tools .ask{display:none}
@media(max-width:959px){
  .page-scroll{display:none}
  .nav-tools{display:flex;align-items:center;gap:1px;margin-right:3px}
  .nav-tools button{display:grid;place-items:center;height:42px;width:clamp(32px,10vw,42px);color:var(--vp-c-brand-1)}
  :global(body:has(#bussei-chat:not([data-inline]))) .nav-tools .ask{display:grid;font:bold 12px system-ui}
  .nav-tools button:focus-visible{outline:2px solid currentColor}
  .nav-tools svg{width:18px}
}
@media print { .nav-tools{display:none}
  .page-scroll { display: none; }
}
</style>
