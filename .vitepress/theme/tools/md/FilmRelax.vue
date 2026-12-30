<script setup>
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {ref,shallowRef,computed,watch,onBeforeUnmount,toRaw} from 'vue'
import {download,xyz} from './outputs.mjs'
import {filmTolerance} from './relax.mjs'
import Atoms from './Atoms.vue'

const props=defineProps({p:Object,meta:Object,frame:Object})
const result=shallowRef(null),error=ref(''),busy=ref(false)
defineExpose({result})
const first=computed(()=>result.value.trace[0]),last=computed(()=>result.value.trace.at(-1))
let worker
function stop(){meter.end();
 worker?.terminate()
 worker=null;busy.value=false
}
watch(()=>props.frame,()=>{stop();result.value=null;error.value=''})
onBeforeUnmount(stop)
function run(){
 error.value='';result.value=null
 const w=new Worker(new URL('./relax.worker.mjs',import.meta.url),{type:'module'})
 worker=w;busy.value=true
 w.onmessage=({data})=>{
  if(w!==worker)return
  meter.end(data.error?'error':'complete');if(data.error)error.value=data.error
  else result.value=data
  stop()
 }
 w.onerror=()=>{if(w===worker){meter.end('error');error.value='計算できません。ページを再読み込みしてください。';stop()}}
 meter.start();w.postMessage({p:toRaw(props.p),meta:toRaw(props.meta),frame:toRaw(props.frame)})
}
function saveTrace(){
 download('film-relax-'+props.frame.step+'.csv',['iteration,potential_eV,max_force_eV_per_A',...result.value.trace.map(r=>r.join(','))].join('\n'))
}
</script>
<template>
 <section class="relax">
  <h3>薄膜の構造緩和</h3>
  <p>表示中の構造を複製し、基板の固定層を保ったまま同じ原子間ポテンシャルでエネルギーを最小化します。入射・反射原子も含む系全体の値です。</p>
  <p><span>共役勾配法（上限 2000 回）</span> · <span>最大残留力</span> ≤ {{filmTolerance(p)}} eV/Å</p>
  <button v-if="busy" @click="stop">停止</button>
  <button data-bs-run v-else-if="!result" @click="run">表示中の構造を緩和</button>
  <p v-if="error" role="alert">{{error}}</p>
  <div v-if="result" class="pair">
   <div><Atoms relaxed :p="p" :meta="meta" :frame="result.after" :history="[result.after]"/></div>
   <div>
    <strong>{{result.converged?'力の基準を満たしました':'未収束'}} · <span>反復回数</span> {{last[0]}}</strong>
    <p>位置エネルギー（緩和前 → 緩和後）<br>{{first[1].toFixed(6)}} → {{last[1].toFixed(6)}} eV</p>
    <p>ΔU = {{(last[1]-first[1]).toFixed(6)}} eV<br>U/N = {{(last[1]/meta.types.length).toFixed(6)}} eV/atom</p>
    <p>最大残留力<br>{{first[2].toPrecision(4)}} → {{last[2].toPrecision(4)}} eV/Å</p>
    <p>変位は緩和前からの移動量です。力の収束は局所的なつり合いを示し、最安定構造を保証しません。表面エネルギーや DFT の全エネルギーとは異なります。</p>
    <button data-bs-export @click="download('film-relax-'+frame.step+'.xyz',xyz(p,meta,[result.after]))">緩和後の構造 XYZ</button>
    <button data-bs-export @click="saveTrace">緩和履歴 CSV</button>
   </div>
  </div>
 </section>
</template>
<style scoped>
.relax{margin:18px 0;padding:18px;border:1px solid var(--line);border-radius:12px;font-size:14px;line-height:1.7}
h3{font-size:16px;font-weight:650}
p{margin:8px 0}
button{color:var(--accent);background:var(--vp-c-brand-soft);font-weight:600;padding:8px 12px;border-radius:8px;margin:5px 6px 0 0}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,315px),1fr));gap:16px;margin-top:16px}
strong{color:var(--accent)}
</style>
