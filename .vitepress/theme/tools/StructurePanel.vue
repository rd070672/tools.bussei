<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useData } from 'vitepress'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'

defineProps({ source: String })
const { frontmatter, isDark } = useData()
const panel = ref()
const generation = ref(0)
const guide = ref()
const warning = ref('')
function restore() {
  warning.value = ''
  generation.value++
}
const height = ref(820)
const loaded = ref(false)
function startFrame(){
  setTheme()
  if(generation.value||!['/tools/crystal/','/tools/tem','/tools/xrd'].includes(frontmatter.value.toolPath))return
  const params=new URLSearchParams(location.search)
  const target=frontmatter.value.toolPath.split('/')[2]
  if(params.get('from')==='crystal'&&['tem','xrd'].includes(target)){
    const key='bussei:'+target+':input'
    const structure=sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    panel.value.contentWindow.postMessage({structure:structure||''},'*')
    return
  }
  const jid=params.get('jid')
  if(/^JVASP-\d+$/.test(jid))panel.value?.contentWindow?.postMessage({jid},'*')
}
function setTheme() {
  panel.value?.contentWindow?.postMessage({ dark: isDark.value, english: document.documentElement.lang==='en' }, '*')
}
function fit(event) {
  if (event.source !== panel.value?.contentWindow) return
  if (event.data?.parametersChanged) panel.value.dispatchEvent(new Event('parameter-change', {bubbles:true}))
  if(typeof event.data?.structure==='string'){
    const {target,structure}=event.data
    const source=frontmatter.value.toolPath==='/tools/interface'?'interface':'crystal'
    if(!['tem','xrd','dft','md'].includes(target)||(source==='interface'&&target!=='dft'))return
    // Same-origin storage belongs to the destination tab only.
    const next=window.open('about:blank','_blank')
    try{
      if(!next||structure.length>1000000)throw Error()
      next.opener=null
      next.sessionStorage.setItem('bussei:'+target+':input',structure)
      next.location.replace((document.documentElement.lang==='en'?'/en':'')+'/tools/'+target+'?from='+source)
    }catch{
      next?.close()
      panel.value.contentWindow.postMessage({transferError:true},'*')
    }
    return
  }
  if (event.data?.hasFile) warning.value = '読み込んだ構造を画面から外します。元のファイルは変更されません。初期状態に戻しますか？'
  if (event.data?.requestReset) guide.value?.restore()
  const h = event.data?.height
  if (Number.isInteger(h) && h > 0) height.value = h + 2
}
watch(isDark, setTheme)
onMounted(() => {
  window.addEventListener('message', fit)
  loaded.value = true
})
onBeforeUnmount(() => window.removeEventListener('message', fit))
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
    <main class="tool-wrap tool-body">
      <ToolGuide ref="guide" :confirm-reset="warning" @reset="restore" />
      <iframe v-if="loaded" :key="generation" ref="panel" :srcdoc="source" :height="height" :title="frontmatter.title"
        sandbox="allow-scripts allow-downloads" @load="startFrame"></iframe>
      <div class="vp-doc notes"><slot /></div>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
iframe { width:100%; border:0; display:block; }
</style>
