<script setup>
import {ref,computed,watch,shallowRef} from 'vue'
import {transport,kuboDC} from './response.mjs'
import Plot from './Plot.vue'
import Mesh from './Mesh.vue'
const props=defineProps({r:Object,kind:String})
const refined=shallowRef(null)
const source=computed(()=>refined.value||props.r)
const kg=ref(false)
const figure=ref(),column=ref(0),temperature=ref(300),tau=ref(10),width=ref(.05)
const pick=ref(0),warp=ref(.0107)
const ratio=computed(()=>1/(warp.value*17.743/3)**2)
watch(kg,()=>{column.value=0;pick.value=0})
const labels=computed(()=>[...(kg.value?['σ DC (S/m)','σ intra + deg (S/m)','σ inter (S/m)']:['σ (S/m)','S (μV/K)','κₑ (W/m K)','PF (mW/m K²)']),'σxx (S/m)','σyy (S/m)','σzz (S/m)','σ∥ / σzz'])
const ready=computed(()=>source.value.p.mesh>=3&&(kg.value?source.value.transitions.length>0:source.value.levels.some(x=>x.v2>1)))
const rows=computed(()=>{
  if(!ready.value)return []
  const kernels=[-1,0,1,2].map(axis=>kg.value?kuboDC(source.value,temperature.value,width.value,axis)
    :mu=>transport(source.value,temperature.value,tau.value,mu,axis))
  return Array.from({length:201},(_,i)=>{
    const mu=(i-100)/100
    const [mean,x,y,z]=kernels.map(f=>f(mu))
    return [mu,...mean,x[0],y[0],z[0],z[0]>1e-12?(x[0]+y[0])/(2*z[0]):NaN]
  })
})
const selected=computed(()=>rows.value[pick.value+100])
const graph=computed(()=>({
  tracks:[{color:kg.value?'#167f9f':'#8863d9',points:rows.value.map(a=>[a[0],a[1+column.value]]).filter(a=>Number.isFinite(a[1]))}],
  xlabel:'Δμ (eV)',ylabel:labels.value[column.value],reference:0,vertical:true
}))
const title=computed(()=>props.r.p.material+' · '+props.r.p.xc+' · '+source.value.p.mesh+'³ · '+(kg.value?'KG · '+temperature.value+' K · η = '+width.value+' eV':temperature.value+' K · τ = '+tau.value+' fs'))
function download(){
  const header=kg.value?'delta_mu_eV,sigma_DC_S_m,sigma_intra_and_degenerate_S_m,sigma_inter_S_m,T_K,eta_eV':'delta_mu_eV,sigma_S_m,S_uV_K,kappa_e_W_mK,PF_mW_mK2,T_K,tau_fs'
  const mesh=source.value.p.mesh
  const lines=rows.value.map(row=>[...row.slice(0,-4),temperature.value,kg.value?width.value:tau.value,mesh,...row.slice(-4).map(v=>Number.isFinite(v)?v:"")].join(','))
  const a=document.createElement('a')
  a.download=props.r.p.material+'-'+(kg.value?'kubo-greenwood':props.kind)+'.csv'
  a.href=URL.createObjectURL(new Blob([[header+',mesh,sigma_xx_S_m,sigma_yy_S_m,sigma_zz_S_m,sigma_plane_over_z',...lines].join('\n')],{type:'text/csv'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
defineExpose({save:()=>figure.value.save(),download,ready})
</script>
<template>
  <div class="response">
    <Mesh :r="r" response @change="refined=$event"/>
    <p class="hint" v-if="!ready">速度を評価できるよう、k点分割を3以上にして再計算してください。</p>
    <template v-else>
      <div class="settings">
        <label>輸送モデル<select v-model="kg"><option :value="false">Boltzmann · τ</option><option :value="true">Kubo–Greenwood · DC</option></select></label>
        <label>表示量<select v-model="column"><option v-for="(name,i) in labels" :key="name" :value="i">{{name}}</option></select></label>
        <label>T = {{temperature}} K<input type="range" min="50" max="1200" step="10" v-model.number="temperature"></label>
        <label v-if="kg">η (eV)<select v-model="width"><option v-for="v in [.005,.01,.02,.05,.1,.2,.5]" :value="v" :key="v">{{v}}</option></select></label>
        <label v-else>τ = {{tau}} fs<input type="range" min="1" max="100" v-model.number="tau"></label>
      </div>
      <Plot v-if="graph.tracks[0].points.length" ref="figure" :r="r" :kind="kind" :graph="graph" :title="title"/>
      <label>{{graph.xlabel}} = {{selected[0].toFixed(2)}}<input type="range" min="-100" max="100" v-model.number="pick"></label>
      <div class="values">
        <div v-for="(name,i) in labels" :key="name">{{name}}<b>{{Number.isFinite(selected[i+1])?Number(selected[i+1].toPrecision(4)):'—'}}</b></div>
      </div>
      <p class="hint">異方性は (σxx + σyy) / (2σzz) です。立方晶では対称性から 1 になります。PdCoO₂ は層の法線が z 軸です。各方向で同じ散乱条件を仮定します。</p>
      <p class="hint" v-if="kg">σ DC は縦伝導率の3方向平均です。η はローレンツ関数の半値半幅です。バンド内・縮退項とバンド間項の和を示します。有限の幅によってギャップ内にも伝導が現れます。</p>
      <p class="hint" v-else>一定緩和時間と剛体バンドを仮定します。σ は3方向の平均です。緩和時間は仮定値です。化学ポテンシャルは SCF の値を基準に動かします。</p>
      <div class="estimate" v-if="r.p.material==='PdCoO2'">
        <b>近似円筒モデルによる比較</b>
        <label>k₀₁ = {{warp.toFixed(4)}} Å⁻¹<input type="range" min=".001" max=".03" step=".0001" v-model.number="warp"></label>
        <strong>σ∥ / σzz ≈ 1 / (d k₀₁)² = {{ratio.toFixed(1)}}</strong>
        <p class="hint">DFT とは独立した目安です。層間隔を 17.743 / 3 Å とし、一定の動径速度と緩和時間を仮定して円筒半径の変調の第一調波だけを残します。初期値は <a href="https://arxiv.org/abs/1207.5402" target="_blank" rel="noopener">Hicks et al. (Fig. 2)</a></p>
      </div>
      <p class="hint">粗いk点格子ではピークや係数が大きく変わります。分割数を増やして比較してください。</p>
    </template>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.estimate{background:var(--vp-c-bg-soft);padding:14px;border-radius:10px}
.estimate a{color:var(--accent)}
.settings,.values{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px;margin:15px 0}
input{display:block;width:100%;padding:0;accent-color:var(--accent)}
.values div{overflow-wrap:anywhere;padding:10px;background:var(--vp-c-bg-soft);border-radius:10px;font-size:13px}
b{display:block;color:var(--accent);font-size:18px}
@media(max-width:520px){.settings label:nth-child(-n+2){grid-column:1/-1}}
</style>
