<script setup lang="ts">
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
  <div class="page-scroll" role="group" aria-label="ページ内の移動">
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
  --bussei-launch-height: 52px;
  --bussei-launch-bottom: var(--bussei-scroll-bottom);
}
.page-scroll {
  position: fixed;
  right: var(--bussei-scroll-right);
  bottom: calc(var(--bussei-scroll-bottom) + var(--bussei-launch-height) + var(--bussei-scroll-gap));
  z-index: 10;
  display: grid;
  gap: var(--bussei-scroll-gap);
  pointer-events: none;
}
.page-scroll button {
  font-family: var(--vp-font-family-base);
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
    --bussei-launch-height: 44px;
  }
  .page-scroll button { position: relative; }
  /* 見た目を小さくしてもタップ領域は44pxを保つ。 */
  .page-scroll button::before { content: ''; position: absolute; inset: -3px; }
  .page-scroll svg { width: 20px; height: 20px; }
}
/* The empty mobile outline contains only a second return-to-top button. */
:global(.VPLocalNav.empty:not(.has-sidebar)) { display: none; }
:global(body:has(.VPNavScreen, .VPLocalSearchBox, dialog[open]) :is(.page-scroll, #bussei-chat:not([data-inline]))) { display: none; }
@media print {
  .page-scroll { display: none; }
}
</style>
