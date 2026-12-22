<script setup>
import {computed,ref,onMounted,onBeforeUnmount} from 'vue'
import {cell,mesh,symmetry,reciprocalOps} from './crystal.mjs'
import {loadEstimate} from './session.mjs'
const props=defineProps({r:Object,device:Object})
const state=props.r.analysis
const ops=reciprocalOps(symmetry(cell(props.r.p)))
const menus=[2,3,4,6,8,10,12,16].map(n=>[n,mesh(n,ops).length])
  .filter(([,count])=>count<=512&&count*props.r.nb**2*(props.r.p.spin?2:1)<800000)
const resolution=ref(state.mesh?.n||menus.find(([n])=>n>props.r.p.mesh)?.[0]||menus.at(-1)?.[0])
const route=computed(()=>mesh(resolution.value,ops))
const estimate=computed(()=>loadEstimate(props.r.p,props.device,route.value.length))
const progress=ref(''),failed=ref(false),busy=ref(false)
let worker
function stop(){worker?.terminate();worker=null;busy.value=false;progress.value=''}
function refine(){
  stop()
  const r=props.r,n=resolution.value
  failed.value=false
  if(state.mesh?.n===n){state.active=true;return}
  busy.value=true
  const fail=()=>{failed.value=true;stop()}
  try{
    const w=worker=new Worker(new URL('./dft.worker.mjs',import.meta.url),{type:'module'})
    w.onerror=()=>{if(w===worker)fail()}
    w.onmessage=({data:d})=>{
      if(worker!==w)return
      if(d.stage==='band'){progress.value=d.index+' / '+d.count;return}
      if(d.stage!=='plane')return fail()
      const {levels,transitions,pathError}=d.result
      state.mesh={n,count:route.value.length,levels,transitions,error:pathError}
      state.view.surface.band=-1
      state.active=true
      stop()
    }
    w.postMessage({p:r.p,fixed:{density:r.density,route:route.value,response:true,mu:r.step.mu}})
  }catch{fail()}
}
function toggle(){
  state.active=!state.active
  if(state.active)resolution.value=state.mesh.n
  state.view.surface.band=-1
  failed.value=false
}
onMounted(()=>window.addEventListener('pagehide',stop))
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
defineExpose({busy})
</script>
<template>
  <div v-if="menus.length" class="mesh">
    <div class="options">
      <select v-model="resolution" :disabled="busy" aria-label="NSCF mesh"><option v-for="[v,count] in menus" :key="v" :value="v">{{v}}³ · {{count}} k</option></select>
      <button class="action" :disabled="busy||state.mesh?.n===resolution" @click="refine">指定k点で電子状態を計算</button>
      <button v-if="busy" class="action" @click="stop">停止</button>
      <button v-else-if="state.mesh" class="action" @click="toggle">{{state.active?'SCFのk点に戻す':'追加計算のk点に戻す'}}</button>
      <span role="status">{{progress}}</span>
    </div>
    <p class="hint"><strong>{{state.active?'NSCF':'SCF'}} · {{state.active?state.mesh.n:r.p.mesh}}³ · {{state.active?state.mesh.count:r.kCount}} k</strong> · 電子密度と化学ポテンシャルはSCF値に固定</p>
    <p v-if="state.active" class="hint">このk点をDOS・PDOS、フェルミ面、電子輸送に使います。</p>
    <p v-if="estimate.highMemory||estimate.highWork" class="hint">指定k点での計算負荷が高い可能性があります。 ≈ {{estimate.mb}} MB</p>
    <p v-if="failed" class="problem">計算できませんでした。カットオフと空バンド数を確認してください。</p>
    <p v-if="state.active&&state.mesh.error>.001" class="hint">一部の固有値に大きな残差があります。</p>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.options{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0}
.options select{width:auto}
.options button{white-space:normal}
</style>
