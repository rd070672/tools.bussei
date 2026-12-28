<script setup>
import ElementField from './ElementField.vue'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
const props=defineProps({elements:{type:Array,required:true}})
const number=defineModel({type:Number,required:true})
const atom=computed(()=>props.elements[number.value-1])
const periodic=ref()
const symbol=computed({get:()=>atom.value.symbol,set:s=>{const a=props.elements.find(a=>a.symbol===s);if(a)number.value=a.z}})
function revealElement() {
  const area=periodic.value
  const el=area.querySelector('[data-z="'+number.value+'"]')
  const left=el.getBoundingClientRect().left-area.getBoundingClientRect().left
  if(left<0 || left+el.offsetWidth>area.clientWidth)
    area.scrollLeft+=left-(area.clientWidth-el.offsetWidth)/2
}
let observer
onMounted(()=>{
  observer=new ResizeObserver(revealElement)
  observer.observe(periodic.value)
})
onBeforeUnmount(()=>observer?.disconnect())
watch(number,revealElement,{flush:'post'})
</script>

<template>
  <section class="periodic" aria-label="元素の選択">
    <div class="bar">
      <input type="hidden" data-share-text aria-label="元素" v-model="symbol">
      <div class="direct"><ElementField v-model="symbol" inline label="元素記号・元素名・原子番号"/><small>記号・元素名・原子番号で指定</small></div>
      <slot />
    </div>
    <div class="scroll" ref="periodic">
      <div class="periods" :class="{readings:atom.reading}">
        <button v-for="a in elements" :key="a.z" :data-z="a.z" :aria-label="a.symbol+' '+a.name+(a.reading?a.caption:'')"
          :aria-pressed="a.z===number" :title="a.z+' '+a.name+(a.caption || (a.missing?'（未収録）':''))"
          :class="{ mapped: a.tile, missing: a.missing, inner: a.row>7, metal: a.col>=3 && a.col<=12 && a.row<=7 }"
          :style="{gridRow:a.row,gridColumn:a.col,'--tile':a.tile}" @click="number=a.z">
          <small>{{ a.z }}</small>{{ a.symbol }}
          <span v-if="a.reading" class="reading">{{ a.reading }}</span>
        </button>
        <span class="lanth">57–71</span><span class="act">89–103</span>
        <div class="focus">
          <strong>{{ atom.symbol }}</strong><span>{{ atom.name }}<small>原子番号 {{ number }}</small></span>
        </div>
      </div>
    </div>
    <p class="guide"><span class="swipe">周期表は左右にスクロールできます。 </span><slot name="guide">薄い文字はデータ未収録の元素です。</slot></p>
  </section>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.periodic {
  border:1px solid var(--line);
  background:var(--vp-c-bg);
  box-shadow:var(--vp-shadow-2);
  border-radius:14px;
  padding:20px 24px;
}
.periodic .bar { margin-bottom:8px }
.periodic:has(.readings) .bar select {width:min(100%,285px)}
.direct{width:min(50%,220px)}.direct small{font-size:12px;color:var(--muted)}

.scroll { overflow-x:auto; padding:4px; margin-inline:-4px }
.periods {
  display:grid; grid-template-columns:repeat(18,minmax(0,1fr));
  gap:4px; min-width:626px; text-align:center;
}
.periods button {
  min-height:35px; background:var(--vp-c-bg-soft); border-radius:5px;
  line-height:1.1; font-size:15px; font-weight:600; padding-block:3px;
}
.periods small,.guide { color:var(--muted); font-weight:400 }
.periods small { display:block; font-size:11px; margin-bottom:1px }
.periods.readings {min-width:878px}
.reading {display:block;margin-top:2px;font-size:11px;font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.25}
.periods .metal { background:var(--vp-c-brand-soft) }
.periods .inner { background:color-mix(in srgb,var(--vp-c-green-1) 10%,var(--vp-c-bg)) }
.periods .missing { opacity:.46 }
.periods button:hover { box-shadow:inset 0 0 0 1px var(--accent) }
.periods [aria-pressed=true] {
  opacity:1; color:var(--vp-c-bg); background:var(--accent);
  outline:1px solid var(--accent); outline-offset:1px;
}
.periods [aria-pressed=true] small { color:inherit }
.lanth,.act { align-self:center; font-size:10px; color:var(--muted); grid-column:3; white-space:nowrap }
.lanth { grid-row:6 }
.act { grid-row:7 }
.focus { grid-area:1/3/4/13; display:flex; gap:16px; justify-content:center; align-items:center; text-align:left }
.focus strong { font-size:38px; color:var(--accent); line-height:1 }
.focus span { font-weight:600; font-size:17px }
.focus small { font-size:13px; margin-top:4px }
.guide { font-size:13px; line-height:1.65; margin-top:10px }
.swipe { display:none }
.periods .mapped:not([aria-pressed=true]) { background:var(--tile) }
@media(max-width:767px) {
  .periodic { padding:14px 12px }
  .periods { min-width:685px }
  .periods button { min-height:42px }
  .swipe { display:inline }
  .focus { display:none }
  .readings .focus { display:flex;gap:10px }
  .readings .focus strong { font-size:28px }
}
@media(max-width:375px) {
  .periodic select { font-size:14px }
}
</style>
