<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useData } from 'vitepress'
import { openStructure } from './structure-transfer.mjs'
import { loadFavorites, updateFavorites, viewerSnapshot, storageKey } from './crystal-ai/favorites.mjs'
import { materials, exampleRows } from './crystal-ai/examples.mjs'
import { formula, subscript } from './crystal-ai/analysis.mjs'
import ElementField from './ElementField.vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'

defineProps({ source: String })
const { frontmatter, isDark } = useData()
const panel = ref()
const generation = ref(0)
const guide = ref()
const picker=ref(),species=ref(''),blocked=ref([])
let slot=0
function chooseSpecies(symbol){
  panel.value?.contentWindow.postMessage({symbol,slot},'*')
  panel.value.dispatchEvent(new Event('parameter-change',{bubbles:true}))
}
const warning = ref('')
function restore() {
  warning.value = ''
  generation.value++
}
const height = ref(820)
const loaded = ref(false)
// The isolated srcdoc cannot access localStorage. Keep storage and confirmation here.
const hasLibrary=()=>['/tools/crystal','/tools/tem','/tools/xrd'].includes(frontmatter.value.toolPath)
function syncLibrary(event){
  if(!hasLibrary()||(event&&event.key!==null&&event.key!==storageKey))return
  let favorites=[],libraryError=''
  try{
    favorites=loadFavorites(window.localStorage).map(({model,seed,record})=>{
      const title=subscript(formula(model))
      const name=model.name||title+' · Seed '+seed
      return {model:{...model,name},record,label:model.name?name+' · '+title:name}
    })
  }catch{libraryError='このブラウザではお気に入りを読み込めません。'}
  const aiExamples=materials.flatMap(key=>exampleRows(key).map(row=>row.model))
  panel.value?.contentWindow?.postMessage({favorites,aiExamples,libraryError},'*')
}
function changeFavorite({action,model,record}){
  const remove=action==='remove'
  if(remove&&!window.confirm('選択した構造をお気に入りから削除しますか？'))return
  try{
    updateFavorites(window.localStorage,remove?record:viewerSnapshot(model),remove)
    syncLibrary()
    panel.value.contentWindow.postMessage({favoriteStatus:remove?'お気に入りから削除しました。':'このブラウザに保存しました。'},'*')
  }catch{
    panel.value.contentWindow.postMessage({libraryError:'お気に入りを更新できません。ブラウザの保存設定と空き容量を確認してください。'},'*')
  }
}
let whenReady
const ready=new Promise(resolve=>{whenReady=resolve})
// Forward approved fields from the calculator itself, which is the only
// parent accepted by the isolated viewer even inside a chat preview.
async function applyAssistantFields(event) {
  const { tool, values, port } = event.detail
  if (tool !== frontmatter.value.toolPath.split('/')[2]) return
  await ready
  panel.value?.contentWindow?.postMessage({command:'assistant-fields',tool,values},'*',[port])
}
async function share(input){
  await ready
  const {port1,port2}=new MessageChannel()
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{port1.close();reject(Error())},8000)
    port1.onmessage=({data})=>{
      clearTimeout(timeout);port1.close()
      if(data.error)reject(Error(data.error))
      else resolve(data.value)
    }
    panel.value.contentWindow.postMessage({command:'settings',input},'*',[port2])
  })
}
function startFrame(){
  whenReady()
  setTheme()
  syncLibrary()
  if(generation.value||!hasLibrary())return
  const params=new URLSearchParams(location.search)
  const target=frontmatter.value.toolPath.split('/')[2]
  if((['rietveld','local-md','feff'].includes(params.get('from'))&&target==='crystal')||
     (['crystal','tem','xrd'].includes(params.get('from'))&&['tem','xrd'].includes(target))||
     (params.get('from')==='crystal-ai'&&['crystal','tem','xrd'].includes(target))){
    const key='bussei:'+target+':input'
    const structure=sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    panel.value.contentWindow.postMessage({structure:structure||''},'*')
    return
  }
  const jid=params.get('jid')
  if(/^JVASP-\d+$/.test(jid))panel.value?.contentWindow?.postMessage({jid},'*')
}
async function setTheme() {
  const frame = panel.value
  const english = document.documentElement.lang === 'en'
    ? (await import('../english/viewer.json')).default
    : null
  if (frame === panel.value) frame?.contentWindow?.postMessage({ dark: isDark.value, english }, '*')
}
function fit(event) {
  if (event.source !== panel.value?.contentWindow) return
  const offset=event.data?.resultOffset
  if(Number.isInteger(offset)&&offset>=0&&offset<=height.value){
    const frame=panel.value
    const top=parseFloat(getComputedStyle(frame).scrollMarginTop)||120
    window.scrollBy({top:frame.getBoundingClientRect().top+offset-top})
    return
  }
  if(hasLibrary()&&Number.isInteger(event.data?.pick)){
    slot=event.data.pick
    species.value=event.data.current
    blocked.value=event.data.blocked
    picker.value.open()
    return
  }
  if(hasLibrary()&&['save','remove'].includes(event.data?.favorite?.action)){
    changeFavorite(event.data.favorite)
    return
  }
  if (event.data?.parametersChanged) panel.value.dispatchEvent(new Event('parameter-change', {bubbles:true}))
  if(typeof event.data?.structure==='string'){
    const {target,structure}=event.data
    const source=frontmatter.value.toolPath.split('/')[2]
    if(!['tem','xrd','dft','md','rietveld','feff'].includes(target)||(source==='interface'&&!['dft','feff'].includes(target)))return
    try{
      openStructure(target,structure,source,event.data.settings)
    }catch{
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
  window.addEventListener('storage', syncLibrary)
  loaded.value = true
})
onBeforeUnmount(() => {
  window.removeEventListener('message', fit)
  window.removeEventListener('storage', syncLibrary)
})
</script>

<template>
  <div class="physics-tool" :data-share="['/tools/crystal','/tools/xrd'].includes(frontmatter.toolPath)?frontmatter.toolPath+'-1':null" @tool-settings="$event.detail.request=share" @assistant-fields="applyAssistantFields">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
    </header>
    <main class="tool-wrap tool-body">
      <ToolGuide ref="guide" :confirm-reset="warning" @reset="restore" />
      <nav v-if="hasLibrary()" class="notes-links" aria-label="Bussei Notes">
        <template v-if="frontmatter.toolPath==='/tools/tem'"><a href="https://notes.bussei.jp/sys/tools-python#abtem" target="_blank" rel="noopener">Notes｜abTEM の実行と像の確認 ↗</a></template>
        <a href="https://notes.bussei.jp/exp/xrd#jarvis" target="_blank" rel="noopener">Notes｜JARVIS の構造と面指数 ↗</a>
      </nav>
      <ElementField v-if="hasLibrary()" ref="picker" :model-value="species" :exclude="blocked" external button-only @update:model-value="chooseSpecies"/>
      <iframe v-if="loaded" :key="generation" ref="panel" :srcdoc="source" :height="height" :title="frontmatter.title"
        sandbox="allow-scripts allow-downloads" @load="startFrame"></iframe>
      <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot /></div></details>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.notes-links { display:flex; flex-wrap:wrap; gap:4px 20px; margin:0 0 12px; font-size:14px; }
.notes-links a { color:var(--vp-c-brand-1); text-decoration:underline; text-underline-offset:3px; }
iframe { width:100%; border:0; display:block; }
</style>
