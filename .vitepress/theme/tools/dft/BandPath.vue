<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {onBeforeUnmount,onMounted,ref} from 'vue'
const props=defineProps({r:Object})
const emit=defineEmits(['ready'])
const segments=ref(props.r.p.segments),progress=ref(''),error=ref(false)
let worker
function stop(){meter.end();
  worker?.terminate()
  worker=null
  progress.value=''
}
function run(){
  stop()
  error.value=false
  const r=props.r,p={...r.p,segments:segments.value}
  const fail=()=>{meter.end('error');stop();error.value=true}
  progress.value='…'
  try{
    const w=worker=new Worker(new URL('./dft.worker.mjs',import.meta.url),{type:'module'})
    w.onmessage=({data:d})=>{
      if(w!==worker)return
      if(d.stage==='error')return fail()
      if(d.stage==='band')progress.value=d.index+' / '+d.count
      if(d.stage==='plane'){meter.end('complete');
        stop()
        if(r===props.r)emit('ready',{...r,p,...d.result})
      }
    }
    w.onerror=()=>{if(w===worker)fail()}
    meter.start();w.postMessage({p,fixed:{density:r.density,band:true}})
  }catch{fail()}
}
onMounted(()=>{
  window.addEventListener('pagehide',stop)
  if(!props.r.dispersion.length)run()
})
onBeforeUnmount(()=>{stop();window.removeEventListener('pagehide',stop)})
</script>
<template>
  <div class="path-controls">
    <label>対称点間の分割数<select v-model="segments" :disabled="!!progress">
      <option v-for="n in 15" :key="n" :value="n+1">{{n+1}}</option>
    </select></label>
    <template v-if="progress">
      <span role="status">バンド経路を計算中 {{progress}}</span>
      <button class="action" @click="stop">停止</button>
    </template>
    <button data-bs-run v-else class="action" @click="run">固定密度でバンドを計算</button>
    <span v-if="r.dispersion.length">{{r.dispersion.filter(x=>x.label).map(x=>x.label).join('–')}} · {{r.p.segments}} × {{r.dispersion.filter(x=>x.label).length-1}}</span>
  </div>
  <p v-if="error" role="alert">バンド経路を計算できませんでした。平面波数とメモリ使用量を確認してください。</p>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.path-controls,.path-controls label{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px;font-size:14px}
.path-controls label{margin:0}
select{width:auto}
</style>
