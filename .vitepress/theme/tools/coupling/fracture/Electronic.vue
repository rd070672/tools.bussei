<script setup>
import {computed,ref,onUnmounted,toRaw} from 'vue'
import {map} from './density.mjs'
import {strainAt} from './fields.mjs'
import {fmt} from '../front/labels.mjs'
import {errors} from './settings.mjs'
import MapView from '../alloy/MapView.vue'
const props=defineProps({p:Object,bank:Object,direct:Object,row:Object,probe:Number,busy:Boolean})
const emit=defineEmits(['sample','expand'])
const p=props.p,point=ref(9384),absolute=ref(false),running=ref(false),error=ref(''),status=ref(0)
const strain=computed(()=>strainAt(props.row.fields,props.probe))
const chosen=computed(()=>props.row.stats.step?props.direct[strain.value.join(',')]:props.bank.h0)
const values=computed(()=>map(props.bank,p,strain.value,chosen.value,absolute.value))
const lengths=computed(()=>{
 const [x,y,z,t]=strain.value
 return [1,-1].map(v=>p.a/4*Math.hypot(1+x+v*t,1+y+v*t,1+z))
})
let worker
function stop(){worker?.terminate();running.value=false}
function solve(){
 if(running.value)return stop()
 running.value=true;status.value=0;error.value=''
 worker=new Worker(new URL('./mechanics.worker.mjs',import.meta.url),{type:'module'})
 worker.onerror=()=>{stop();error.value=errors.numeric}
 worker.onmessage=({data})=>{
   if(data.progress){status.value=data.progress.it;return}
   stop()
   if(data.sample)emit('sample',data.sample)
   else error.value=errors[data.error]||errors.numeric
 }
 worker.postMessage({p:toRaw(p),strain:strain.value})
}
onUnmounted(stop)
</script>
<template>
<MapView electronic auto-scale :prefix="p.material" :values="values" :channel="absolute?'rich':'change'" :scale="1" caption="[110] →   [001] ↓   ·   (1 −1 0)" :title="absolute?'ρ':'Jρ − ρ₀'" unit="e/Å³" :probe="point" :step="row.stats.step" @pick="point=$event" @expand="emit('expand')">
 <div class="tools">
 <select id="density" v-model="absolute"><option :value="false">基準体積あたりの密度差</option><option :value="true">変形後の価電子密度</option></select>
 <button :disabled="busy||!!chosen&&!running" id="local-scf" @click="solve">{{running?'停止':chosen?'SCF 計算済み':'選択要素で DFT'}}</button>
 </div>
 <p>△ {{probe+1}} · <b>{{chosen?'変形セルの直接計算':'密度の一次応答近似'}}</b>
  <span v-if="running"> · SCF {{status}}</span><span v-if="error" role="alert">{{error}}</span>
 </p>
 <template #probe>
  <p v-if="p.material!=='Al'">d[111] {{fmt(lengths[0])}} Å · d[1−11] {{fmt(lengths[1])}} Å</p>
  <p v-if="chosen">F = {{chosen.energy.toFixed(6)}} eV · ∫ρ = {{fmt(chosen.charge)}} e <span v-if="chosen.gap!=null">· E₅,min − E₄,max = {{fmt(chosen.gap)}} eV</span></p>
  <p v-else>選択要素の全ひずみ成分を使う追加計算で、準位と密度を確認できます。</p>
 </template>
</MapView>
</template>
<style scoped src="./panel.css"></style>