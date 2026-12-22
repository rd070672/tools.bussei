<script setup>
import {ref,computed,watch,shallowRef} from 'vue'
import {transport,optics} from './response.mjs'
import Plot from './Plot.vue'
import Mesh from './Mesh.vue'
const props=defineProps({r:Object,kind:String})
const refined=shallowRef(null)
const source=computed(()=>refined.value||props.r)
const optical=computed(()=>props.kind==='optics')
const figure=ref(),column=ref(0),temperature=ref(300),tau=ref(10),width=ref(.15),span=ref(8)
const pick=ref(0)
watch(()=>props.kind,()=>{column.value=0;pick.value=0})
const labels=computed(()=>optical.value?['ε₁','ε₂','n','κ','α (cm⁻¹)','R']:['σ (S/m)','S (μV/K)','κₑ (W/m K)','PF (mW/m K²)'])
const ready=computed(()=>optical.value?source.value.transitions.length>0:source.value.p.mesh>=3&&source.value.levels.some(x=>x.v2>1))
const rows=computed(()=>{
  if(!ready.value)return []
  if(optical.value)return Array.from({length:401},(_,i)=>{
    const e=span.value*i/400
    return [e,...optics(source.value,e,width.value)]
  })
  return Array.from({length:201},(_,i)=>{
    const mu=(i-100)/100
    return [mu,...transport(source.value,temperature.value,tau.value,mu)]
  })
})
const selected=computed(()=>rows.value[optical.value?pick.value:pick.value+100])
const graph=computed(()=>({
  tracks:[{color:optical.value?'#167f9f':'#8863d9',points:rows.value.map(a=>[a[0],a[1+column.value]]).filter(a=>Number.isFinite(a[1]))}],
  xlabel:optical.value?'ℏω (eV)':'Δμ (eV)',ylabel:labels.value[column.value],reference:optical.value?null:0,vertical:true
}))
const title=computed(()=>props.r.p.material+' · '+props.r.p.xc+' · '+source.value.p.mesh+'³ · '+(optical.value?'η = '+width.value+' eV':temperature.value+' K · τ = '+tau.value+' fs'))
function download(){
  const header=optical.value?'energy_eV,epsilon1,epsilon2,n,k,alpha_cm-1,R,eta_eV':'delta_mu_eV,sigma_S_m,S_uV_K,kappa_e_W_mK,PF_mW_mK2,T_K,tau_fs'
  const mesh=source.value.p.mesh
  const lines=rows.value.map(row=>[...row,...(optical.value?[width.value]:[temperature.value,tau.value]),mesh].join(','))
  const a=document.createElement('a')
  a.download=props.r.p.material+'-'+props.kind+'.csv'
  a.href=URL.createObjectURL(new Blob([[header+',mesh',...lines].join('\n')],{type:'text/csv'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
defineExpose({save:()=>figure.value.save(),download,ready})
</script>
<template>
  <div class="response">
    <Mesh :r="r" response @change="refined=$event"/>
    <p class="hint" v-if="!ready">{{optical?'対象となるバンド間遷移がありません。空バンドとk点を増やしてください。':'速度を評価できるよう、k点分割を3以上にして再計算してください。'}}</p>
    <template v-else>
      <div class="settings">
        <label>表示量<select v-model="column"><option v-for="(name,i) in labels" :key="name" :value="i">{{name}}</option></select></label>
        <template v-if="optical">
          <label>幅 η (eV)<select v-model="width"><option v-for="v in [.05,.1,.15,.2,.3,.5]" :value="v" :key="v">{{v}}</option></select></label>
          <label>ℏω max (eV)<select v-model="span"><option v-for="v in [2,4,8,12,20]" :value="v" :key="v">{{v}}</option></select></label>
        </template>
        <template v-else>
          <label>T = {{temperature}} K<input type="range" min="50" max="1200" step="10" v-model.number="temperature"></label>
          <label>τ = {{tau}} fs<input type="range" min="1" max="100" v-model.number="tau"></label>
        </template>
      </div>
      <Plot v-if="graph.tracks[0].points.length" ref="figure" :r="r" :kind="kind" :graph="graph" :title="title"/>
      <label>{{graph.xlabel}} = {{selected[0].toFixed(2)}}<input type="range" :min="optical?0:-100" :max="optical?400:100" v-model.number="pick"></label>
      <div class="values">
        <div v-for="(name,i) in labels" :key="name">{{name}}<b>{{Number.isFinite(selected[i+1])?Number(selected[i+1].toPrecision(4)):'—'}}</b></div>
      </div>
      <p class="hint" v-if="optical">独立粒子近似のバンド間応答です。金属の自由キャリア応答、励起子、局所場効果は含みません。高エネルギー側は空バンド数への依存が大きくなります。</p>
      <p class="hint" v-else>一定緩和時間と剛体バンドを仮定した等方近似です。緩和時間は仮定値です。化学ポテンシャルは SCF の値を基準に動かします。</p>
      <p class="hint">粗いk点格子ではピークや係数が大きく変わります。分割数を増やして比較してください。</p>
    </template>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.settings,.values{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px;margin:15px 0}
input{display:block;width:100%;padding:0;accent-color:var(--accent)}
.values div{padding:10px;background:var(--vp-c-bg-soft);border-radius:10px;font-size:13px}
b{display:block;color:var(--accent);font-size:18px}
</style>
