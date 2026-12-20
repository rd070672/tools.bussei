import { h, onBeforeMount, onMounted } from 'vue'
import DefaultTheme from 'vitepress/theme'
import './style.css'
import Conditions from './Conditions.vue'
import PageScroll from './components/PageScroll.vue'
import Bussei from './Bussei.vue'
import './accent.css'
import './brand.css'
import './english/english.css'

export default {
  extends: DefaultTheme,
  setup() {
    if (typeof window === 'undefined') return
    const locale = (window as any).__BUSSEI_EN__
    if (!locale) return
    onBeforeMount(() => locale.prepare())
    onMounted(() => locale.finish())
  },
  Layout: () => h(DefaultTheme.Layout, null, {
      'layout-bottom': () => [h(Bussei, {area:'footer'}), h(PageScroll), h(Conditions)],
      'layout-top': () => h(Bussei, {area:'top'}),
      'not-found': () => h(Bussei, {area:'404'}),
      'doc-before': () => h(Bussei, {area:'trail'}),
      'doc-after': () => h(Bussei, {area:'related'}),
      'page-bottom': () => h(Bussei, {area:'related'}),
  })
}
