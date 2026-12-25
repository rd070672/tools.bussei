import { h, onBeforeMount, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import { tools } from './tools/menu.mjs'
import './style.css'
import Conditions from './Conditions.vue'
import { manageChat } from './components/manage-chat.mjs'
import PageScroll from './components/PageScroll.vue'
import Bussei from './Bussei.vue'
import './accent.css'
import './brand.css'
import './english/english.css'

export default {
  extends: DefaultTheme,
  setup() {
    if (typeof window === 'undefined') return
    if (window.top === window) {
      const route = useRoute()
      const toolPaths = new Set(tools.map((item: {link: string}) => item.link.replace(/\/$/, '')))
      let dispose: undefined | (() => void)
      let revision = 0
      const clear = () => { revision++; dispose?.(); dispose = undefined }
      onMounted(() => watch(() => route.path, async path => {
        clear()
        const match = /^\/(en\/)?tools\/([\w-]+)(?:\.html|\/)?$/.exec(path)
        if (!match || !toolPaths.has('/tools/' + match[2])) return
        const current = revision
        const url = '/llm/assistant/' + (match[1] ? 'en-widget' : 'widget') + '.js'
        try {
          const chat = await import(/* @vite-ignore */ url)
          if (revision === current) dispose = manageChat(chat.mount())
        } catch (error) { console.warn('Bussei LLM unavailable', error) }
      }, { immediate: true, flush: 'post' }))
      onUnmounted(clear)
    }
    const locale = (window as any).__BUSSEI_EN__
    if (!locale) return
    onBeforeMount(() => locale.prepare())
    onMounted(() => locale.finish())
  },
  Layout: () => h(DefaultTheme.Layout, null, {
      'nav-bar-content-before': () => h(PageScroll, { compact: true }),
      'layout-bottom': () => [h(Bussei, {area:'footer'}), h(PageScroll), h(Conditions)],
      'layout-top': () => h(Bussei, {area:'top'}),
      'not-found': () => h(Bussei, {area:'404'}),
      'doc-before': () => h(Bussei, {area:'trail'}),
      'doc-after': () => h(Bussei, {area:'related'}),
      'page-bottom': () => h(Bussei, {area:'related'}),
  })
}
