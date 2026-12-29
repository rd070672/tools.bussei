<script setup>
import {ref,onMounted,watch,nextTick} from 'vue'
import {useRoute} from 'vitepress'
const route=useRoute(),target=ref(null),note=ref(''),en=ref(false)
const version=__TOOLS_VERSION__
const t=(ja,english)=>en.value?english:ja
const equations={
 'domain-wall':'δ = π√(A/K), γ = 4√(AK), ℓ = √(2A/(μ₀Ms²))',
 'skin-depth':'δ = √(ρ/(πfμ₀μr))',
 'magnetic-units':'μ₀H = μ₀ × H, μ₀M = μ₀ × M, 1 emu/cm³ = 1000 A/m',
 'composition':'xᵢ = (wᵢ/Mᵢ) / Σⱼ(wⱼ/Mⱼ)',
 'xrd':'2d sin θ = nλ'

}
const selector='input[type=number],input[type=range],input[id^="val-"][type=text],input[type=checkbox],input[type=radio],select'
function fields(){
 const settings=[...document.querySelectorAll('.physics-tool [data-conditions]')]
 // Explicit groups include collapsed settings and exclude playback controls.
 if(settings.length)return settings.flatMap(group=>[...group.querySelectorAll(selector)]).filter(el=>!el.disabled&&!el.multiple&&!el.closest('[data-playback]'))
 return [...document.querySelectorAll('.physics-tool '+selector.split(',').join(',.physics-tool '))].filter(el=>!el.disabled&&!el.multiple&&!el.closest('form.contact,.conditions,[data-playback]')&&(el.getClientRects().length||el.closest('[data-fold-settings]')))
}
function kind(el){return el.type==='select-one'?'s':el.type==='checkbox'?'c':el.type==='radio'?'r':'n'}
function value(el){return kind(el)==='s'?el.selectedIndex:kind(el)==='n'?el.value:Number(el.checked)}
// Mode buttons marked for sharing decide which inputs exist, so links store them too.
const switches=()=>[...document.querySelectorAll('.physics-tool [data-share-switch]')]
const choices=el=>[...el.querySelectorAll('button')]
const pressed=()=>switches().map(el=>choices(el).findIndex(b=>b.getAttribute('aria-pressed')==='true'))
// Short text that decides the result: elements, a formula or indices. Some are hidden mirrors of a custom control.
const notes=()=>[...document.querySelectorAll('.physics-tool input[data-share-text]')]
const texts=()=>notes().map(el=>el.value)
const linkable=ref(true)
function look(){
 linkable.value=!!document.querySelector('.physics-tool[data-share],[data-private-input]')||!!(fields().length||switches().length||notes().length)
}
// Reject incompatible positional links before applying any values.
const settingsVersion=()=>Number(document.querySelector('.physics-tool [data-conditions]')?.dataset.settingsVersion||1)
function adapter(){
 const root=document.querySelector('.physics-tool[data-share]')
 if(!root?.dataset.share)return null
 const detail={}
 root.dispatchEvent(new CustomEvent('tool-settings',{detail}))
 if(!detail.request)throw Error()
 return {schema:root.dataset.share,request:detail.request}
}
async function state(){
 if(document.querySelector('[data-private-input]'))throw Error('private')
 const tool=adapter()
 const cells=tool?await tool.request():fields().map(el=>[kind(el),value(el)])
 if(!tool&&(!cells.length&&!switches().length&&!notes().length||texts().some(s=>s.length>200)||cells.length>120||cells.some(([type,v])=>type==='n'&&!numeric(v))))throw Error()
 const url=new URL(location.href)
 url.searchParams.delete('from')
 url.hash='settings='+encodeURIComponent(JSON.stringify([tool?.schema||settingsVersion(),cells,...(!tool&&(switches().length||notes().length)?[pressed()]:[]),...(!tool&&notes().length?[texts()]:[])]))
 if(url.href.length>7800)throw Error()
 return {url:url.href,details:tool?JSON.stringify(cells,null,2):''}
}
function numeric(s){return typeof s==='string'&&s.length<=32&&(!s||/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)&&Number.isFinite(Number(s)))}
async function restore(){
 if(!location.hash.startsWith('#settings='))return
 try{
  if(location.hash.length>7900)throw Error()
  const [schema,cells,modes,words]=JSON.parse(decodeURIComponent(location.hash.slice(10)))
  const tool=adapter()
  if(tool){
   if(schema!==tool.schema||!cells||typeof cells!=='object')throw Error()
   await tool.request(cells)
   note.value=t('共有された計算条件を復元しました。','Calculation settings restored.')
   return
  }
  if(!Array.isArray(cells)||!cells.length&&!modes||cells.length>120)throw Error()
  const list=(x,ok)=>x===undefined||Array.isArray(x)&&x.length<=40&&x.every(ok)
  if(!list(modes,m=>Number.isInteger(m)&&m>=-1)||!list(words,s=>typeof s==='string'&&s.length<=200))throw Error()
  // Tools that load a data set first show their inputs later.
  const ready=document.querySelector('.physics-tool[data-share-wait]')?.dataset.shareWait
  const page=route.path
  for(let i=0;ready&&i<80&&!document.querySelector(ready);i++){
   await new Promise(f=>setTimeout(f,250))
   if(route.path!==page)return
  }
  const phase=settingsVersion()===3&&route.path.split('/').at(-1)==='phase-field'
  if(schema===1&&phase){
   const detail={}
   document.querySelector('.physics-tool').dispatchEvent(new CustomEvent('phase-legacy',{detail}))
   await detail.restore(cells)
   note.value=t('共有された入力欄を復元しました。','Input values restored.')
   return
  }
  const v2=phase&&schema===2
  if(!v2&&schema!==settingsVersion())throw Error()
  // Links made before modes and text were stored omit these entries.
  // One input can reveal another mode or text, so repeat until everything agrees.
  const agrees=()=>JSON.stringify(fields().map(el=>[kind(el),value(el)]))===JSON.stringify(cells)
   &&(!modes||JSON.stringify(pressed())===JSON.stringify(modes))&&(!words||JSON.stringify(texts())===JSON.stringify(words))
  const passes=modes||words?3:1
  for(let pass=1;pass<=passes&&(pass===1||!agrees());pass++){
   try{
    for(const [i,m] of (modes||[]).entries()){
     const button=switches()[i]&&choices(switches()[i])[m]
     if(!button||button.getAttribute('aria-pressed')==='true')continue
     button.click()
     await nextTick()
    }
    for(const [i,s] of (words||[]).entries()){
     const el=notes()[i]
     if(!el||el.value===s)continue
     el.value=s
     el.dispatchEvent(new Event('input',{bubbles:true}))
     await nextTick()
    }
    await fill(cells,v2)
   }catch(e){if(pass===passes)throw e}
  }
  if(!agrees())throw Error()
  note.value=t('共有された入力欄を復元しました。','Input values restored.')
 }catch{note.value=t('復元できない項目があります。計算前に各入力を確認してください。','Some inputs could not be restored. Check the values before calculating.')}
}
async function fill(cells,v2){
  for(let i=0;i<cells.length;i++){
   const el=fields()[i]
   // New options follow the term switches and precede all coefficients.
   if(v2&&el?.name==='advanced')cells.splice(i,0,['c',0])
   const [type,v]=cells[i]
   if(!el||kind(el)!==type)throw Error()
   // A change event on an unchanged input can reset other settings.
   if(value(el)===v)continue
   if(type==='n'){
    if(!numeric(v)||v&&((el.min&&Number(v)<Number(el.min))||(el.max&&Number(v)>Number(el.max))))throw Error()
    el.value=v
   }else if(type==='s'){
    if(!Number.isInteger(v)||!el.options[v]||el.options[v].disabled)throw Error()
    el.selectedIndex=v
   }else{
    if(v!==0&&v!==1)throw Error()
    el.checked=!!v
     if(type==='r'&&!v)continue
   }
   el.dispatchEvent(new Event(type==='n'?'input':'change',{bubbles:true}))
   await nextTick()
  }
}
async function copy(link){
 try{
  let url,details
  try{({url,details}=await state())}catch(e){
   if(e.message==='private'){
    note.value=t('ファイル・手入力・お気に入りの構造はURLに含められません。構造ファイルと条件を別途保存してください。','Custom structures cannot be shared by URL. Save the structure and settings separately.')
    return
   }
   if(link||document.querySelector('[data-share]')){note.value=t('共有できる入力欄がないか、入力値が範囲外です。','No supported inputs or invalid values.');return}}
  const id=location.pathname.split('/').filter(Boolean).at(-1)
  const model=document.querySelector('.physics-tool [data-model]')
  const source=__TOOLS_EQUATIONS__[id]||[]
  // v-show hides inactive model sections. A closed theory panel still belongs to the active model.
  function activeFormula(el){
   for(let node=el;node;node=node.parentElement){
    if(node.style.display==='none'||node.hidden)return false
    if(node.classList.contains('notes'))return true
   }
   return false
  }
  const displays=document.querySelectorAll('.physics-tool .notes mjx-container[display="true"]')
  const math=model?[...model.querySelectorAll('[data-tex]')].map(el=>el.dataset.tex):
   ['md','fem','fdtd','electromagnetics','monte-carlo','plasma'].includes(id)?source.filter((_,i)=>activeFormula(displays[i])):source
  const formula=equations[id]||math.join('\n')||t('下記ページの計算方法を参照','See the method on the linked page')
  const lines=details?[details]:fields().map((el,i)=>{
   const label=el.getAttribute('aria-label')||el.labels?.[0]?.childNodes?.[0]?.textContent.trim()||el.id||'#'+(i+1)
   return label.slice(0,55)+' = '+(el.selectedOptions?.[0]?.textContent||value(el))
  })
  const name=el=>(el.getAttribute('aria-label')||el.labels?.[0]?.textContent.trim()||'').slice(0,55)
  if(!details)lines.unshift(...switches().map((el,i)=>name(el)+' = '+(choices(el)[pressed()[i]]?.textContent.trim()||'—')),...notes().map(el=>name(el)+' = '+el.value))
  const mu=['domain-wall','magnetic-units','skin-depth'].includes(id)?'μ₀ ≈ 4π × 10⁻⁷ H/m · ':''
  const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})
  const text=[document.querySelector('.physics-tool h1')?.textContent,'Bussei Tools · '+version+' · '+date+' JST',...lines,formula,
    mu+t('CODATA 版指定なし','No CODATA edition specified'),url||location.href.split('#')[0]].join('\n')
  await navigator.clipboard.writeText(link?url:text)
  if(link)history.replaceState(history.state,'',url)
  note.value=link?t('入力値を含むURLをコピーしました。','Link copied.'):t('計算条件をコピーしました。','Calculation details copied.')
 }catch{note.value=t('クリップボードを利用できません。','Clipboard unavailable.')}
}
async function save(){
 try{
  if(!('serviceWorker' in navigator))throw Error()
  await navigator.serviceWorker.register('/offline.js')
  const registration=await navigator.serviceWorker.ready
  // Some tools need a worker or a lazy export module before their first run.
  const detail={}
  document.querySelector('.physics-tool')?.dispatchEvent(new CustomEvent('tool-offline',{detail}))
  const assets=await detail.prepare?.()??[]
  const files=new Set([location.pathname,...assets.map(src=>new URL(src,location.href).pathname),...[...document.querySelectorAll('script[src],link[rel=stylesheet],link[rel=modulepreload]')].map(el=>new URL(el.src||el.href)).filter(u=>u.origin===location.origin).map(u=>u.pathname),...performance.getEntriesByType('resource').filter(item=>new URL(item.name).origin===location.origin).map(item=>new URL(item.name).pathname)])
  const port=new MessageChannel()
  port.port1.onmessage=e=>{note.value=e.data?t('この計算画面をオフライン用に保存しました。','This calculator is available offline.'):t('保存できないファイルがあります。','Some resources could not be saved.')}
  registration.active.postMessage({files:[...files],path:location.pathname},[port.port2])
  note.value=t('保存中…','Saving…')
 }catch{note.value=t('オフライン保存を利用できません。','Offline storage unavailable.')}
}
async function init(){
 target.value=null;note.value=''
 await nextTick()
 if(!/^\/(en\/)?tools\/[^/]+/.test(location.pathname))return
 // Numeric input links cannot encode a measurement, a crystal model or a DFT task.
 if(/^\/(en\/)?tools\/(rietveld|dft)\/?$/.test(location.pathname))return
 target.value=document.querySelector('.physics-tool .tool-hero .tool-wrap')
 en.value=document.documentElement.lang==='en'
 if(target.value)await restore()
}
onMounted(init)
watch(()=>route.path,init,{flush:'post'})
</script>
<template>
<Teleport v-if="target" :to="target">
 <details class="conditions" translate="no" @toggle="look">
  <summary>{{t('条件の共有・オフライン保存','Share or save offline')}}</summary>
  <p>{{t('表示中の数値・選択欄と、元素・化学式・指数が対象です。ファイル、図の操作、複数行のデータは含みません。URLは入力値を確認してから共有してください。','Includes visible numeric inputs, selectors, elements, formulas and indices. Files, plot interactions and multiline data are excluded. Check inputs before sharing.')}}</p>
  <button v-if="linkable" @click="copy(true)">{{t('入力値をURLに保存','Copy link with inputs')}}</button>
  <button @click="copy(false)">{{t('計算条件をコピー','Copy calculation details')}}</button>
  <button @click="save">{{t('この画面をオフライン保存','Save this page offline')}}</button>
  <div role="status">{{note}}</div>
 </details>
</Teleport>
</template>
<style>
.conditions{font-size:14px;line-height:1.65;margin:12px 0 0}
.conditions summary{cursor:pointer;font-weight:600}
.conditions button{font:inherit;color:inherit;padding:5px 9px;border:1px solid currentColor;border-radius:7px;margin:5px 8px 6px 0}
.conditions p{margin:8px 0;max-width:55em}
</style>
