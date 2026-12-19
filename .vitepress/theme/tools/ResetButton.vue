<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
const props = defineProps({ confirmReset: String })
const emit = defineEmits(['reset'])
const done = ref(false)
const changed = ref(false)
const button = ref()
let main, timer
function markChanged(event) {
  if (event.target.closest('.library, .ms-tabs, .restore-defaults, input[type=search], .notes')) return
  if (event.type==='click' && !event.target.closest('button[aria-pressed],button[data-parameter]')) return
  changed.value = true
}
const events=['input','change','click','parameter-change']
onMounted(() => {
  main = button.value.closest('main') || button.value.parentElement.parentElement
  for(const type of events) main.addEventListener(type, markChanged, true)
})
onBeforeUnmount(() => {
  for(const type of events) main?.removeEventListener(type, markChanged, true)
})
function restore() {
  if (props.confirmReset && !window.confirm(props.confirmReset)) return
  changed.value = false
  emit('reset')
  done.value = true
  clearTimeout(timer)
  timer = setTimeout(() => { done.value = false }, 1800)
}
defineExpose({ restore })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <button ref="button" v-show="changed || done" type="button" class="restore-defaults" aria-label="入力条件を戻す" @click="restore">
    <span aria-hidden="true">{{ done ? '✓' : '↺' }}</span>
    <span role="status">{{ done ? '戻しました' : '入力条件を戻す' }}</span>
  </button>
</template>

<style scoped>
button.restore-defaults {
  display:inline-flex; align-items:center; justify-content:center; gap:7px;
  scroll-margin-top:140px;
  flex:none; min-width:10.6em; min-height:42px; padding:6px 12px; border-radius:9px;
  border:1px solid var(--vp-c-divider); color:var(--vp-c-brand-1);
  background:var(--vp-c-bg); font-size:14px; font-weight:600; cursor:pointer;
}
.restore-defaults span:first-child {font-size:19px;line-height:1}
button.restore-defaults:hover {border-color:currentColor;background:var(--vp-c-brand-soft)}
button.restore-defaults:focus-visible {outline:2px solid currentColor;outline-offset:3px}
</style>
