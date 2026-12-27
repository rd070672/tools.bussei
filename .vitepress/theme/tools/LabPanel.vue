<script setup>
import { useData } from 'vitepress'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
const { frontmatter } = useData()
const headings={fmr:'共鳴条件・減衰定数',demag:'各軸の反磁場係数','film-stress':'膜応力と反り',magnetostriction:'磁歪と磁気弾性定数',kinetics:'回帰結果と結晶化挙動',xafs:'試料厚さと必要量',mixing:'混合エンタルピーと組成',micromagnetics:'磁化分布と時間変化',brillouin:'逆格子と高対称点','mean-free-path':'平均自由行程'}
defineProps({ result: Object, label: String, confirmReset: String })
defineEmits(['reset'])
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
    </header>
    <main class="tool-wrap tool-body" :data-conditions="$slots.modes ? '' : null">
      <ToolGuide @reset="$emit('reset')" :confirm-reset="confirmReset" />
      <slot name="modes" />
      <div class="workbench">
        <section class="editor">
          <div class="bar"><h2>{{ label }}</h2></div>
          <slot name="input" />
        </section>
        <section class="answers">
          <div class="bar"><h2>{{headings[frontmatter.tool||frontmatter.toolPath?.split('/').at(-1)]||'計算結果'}}</h2><slot v-if="!result.error" name="actions" /></div>
          <p v-if="result.error" class="problem" role="alert">{{ result.error }}</p>
          <template v-else>
            <slot name="summary">
            <dl aria-live="polite">
              <div v-for="([name,value,unit],i) in result.rows" :key="name" :class="{primary:!i}">
                <dt>{{ name }}</dt>
                <dd>{{ typeof value === 'number' ? Number(value.toPrecision(6)) : value }} <span>{{ unit }}</span></dd>
              </div>
            </dl>
            </slot>
            <slot name="output" />
          </template>
          <slot name="controls" />
        </section>
      </div>
      <p class="local">入力値はブラウザ内で計算します。</p>
      <slot name="notes"><details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot /></div></details></slot>
      <ToolFooter />
    </main>
  </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.editor :deep(.fields) {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
.editor :deep(.wide) {grid-column:1/-1}
.editor :deep(.fields input), .editor :deep(.fields select) {margin-top:4px}
.editor :deep(.sub) {font-size:14px;font-weight:600;margin:18px 0 10px;color:var(--accent)}
.editor :deep(.hint), .answers :deep(.hint) {margin-top:12px}
.editor :deep(label) {overflow-wrap:anywhere}
.answers :deep(h3) {font-size:16px;margin:20px 0 8px;font-weight:600}
.answers :deep(table) {width:100%;font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums}
.answers :deep(th),.answers :deep(td) {text-align:right;padding:6px 0;border-bottom:1px solid var(--line)}
.answers :deep(:is(th,td):first-child){text-align:left}
@media(max-width:470px) {
  .editor :deep(.fields) {gap:6px 8px}
  .editor :deep(.fields label) {display:flex;flex-direction:column;justify-content:flex-end;font-size:13px}
  .editor :deep(select) {font-size:14px}
  .editor :deep(input) {padding-inline:7px}
}
</style>
