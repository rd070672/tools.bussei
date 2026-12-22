<script setup>
import {computed,ref,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import {cell,mesh,symmetry,reciprocalOps} from './crystal.mjs'
const props=defineProps({r:Object,response:Boolean,surface:Boolean})
const emit=defineEmits(['change'])
const ops=computed(()=>reciprocalOps(symmetry(cell(props.r.p))))
const meshes=computed(()=>[2,3,4,6,8,10,12,16].filter(n=>props.response?n>=3:n<=12)
  .map(v=>[v,mesh(v,ops.value).length]).filter(([,count])=>count<=512&&(!(props.response||props.surface)||count*props.r.nb**2*(props.r.p.spin?2:1)<800000)))
const resolution=ref(4),route=computed(()=>mesh(resolution.value,ops.value))
const refined=shallowRef(null),progress=ref(''),failed=ref(false),busy=ref(false)
let worker
function stop(){worker?.terminate();worker=null;busy.value=false;progress.value=''}
function refine(){
  stop()
  const r=props.r,n=resolution.value
  const w=worker=new Worker(new URL('./dft.worker.mjs',import.meta.url),{type:'module'})
  failed.value=false;busy.value=true
  w.onerror=()=>{if(w===worker){failed.value=true;stop()}}
  w.onmessage=({data:d})=>{
    if(worker!==w)return
    if(d.stage==='band'){progress.value=d.index+' / '+d.count;return}
    if(d.stage==='plane'){
      const result=d.result
      if(!props.response&&!props.surface){
        result.levels=[]
        for(const {k,energies} of result.dispersion)energies.forEach((es,s)=>es.forEach((e,i)=>result.levels.push({k,s,band:i+1,e})))
      }
      refined.value={...result,p:{...r.p,mesh:n,shift:false},step:r.step,nb:r.nb,error:result.pathError}
      emit('change',refined.value)
    }else failed.value=true
    stop()
  }
  w.postMessage({p:r.p,fixed:{density:r.density,route:route.value,response:props.response||props.surface,mu:r.step.mu}})
}
function reset(){stop();refined.value=null;emit('change',null);failed.value=false}

watch(()=>props.r,()=>{reset();resolution.value=meshes.value.find(([n])=>n>props.r.p.mesh)?.[0]||meshes.value.at(-1)?.[0]},{immediate:true})
onMounted(()=>window.addEventListener('pagehide',stop))
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
</script>
<template>
  <div v-if="meshes.length" class="mesh">
    <div class="options">
      <select v-model="resolution" :disabled="busy" aria-label="NSCF mesh"><option v-for="[v,count] in meshes" :key="v" :value="v">{{v}}³ · {{count}} k</option></select>
      <button class="action" :disabled="busy" @click="refine">固定密度で3D格子を再計算</button>
      <button v-if="busy" class="action" @click="stop">停止</button>
      <button v-else-if="refined" class="action" @click="reset">SCF 格子に戻す</button>
      <span>{{progress}}</span>
    </div>
    <p v-if="busy||route.length>50" class="hint">多くの波数点を再計算すると数分以上かかることがあります。</p>
    <p v-if="failed" class="problem">計算できませんでした。カットオフと空バンド数を確認してください。</p>
    <p v-if="refined?.error>.001" class="hint">経路上の一部の固有値に大きな残差があります。</p>

  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.options{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0}
.options select{width:auto}
</style>
