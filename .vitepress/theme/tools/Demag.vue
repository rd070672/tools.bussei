<script setup>
import {computed,ref} from 'vue'
import ShapeModel from './ShapeModel.vue'
import LabPanel from './LabPanel.vue'
import {factors,mu0} from './magnetics.mjs'
import {evaluate,csv,positive} from './analysis.mjs'
const defaults=()=>({shape:'box',d:[100,50,5],ms:800})
const p=ref(defaults()),axes=['x','y','z']
const rev=ref(0)
const held=ref(0)
const longest=computed(()=>held.value||Math.max(...p.value.d))
const result=computed(()=>evaluate(()=>{
 const N=factors(p.value.shape,p.value.d),ms=positive(p.value.ms,'飽和磁化')
 const data=N.map((v,i)=>[axes[i],v,-v*ms,-mu0*1e6*v*ms,mu0*500*v*ms**2])
 return {N,data,rows:[...N.map((x,i)=>['N'+axes[i],x,'']),['合計',N.reduce((a,b)=>a+b),'']]}
}))
function download(){
 csv('demag',[['shape','x_nm','y_nm','z_nm','Ms_kA_m','axis','N','Hd_kA_m','mu0Hd_mT','energy_kJ_m3'],...result.value.data.map(r=>[p.value.shape,...p.value.d,p.value.ms,...r])])
}
</script>
<template>
<LabPanel label="試料形状と寸法" :result="result" @reset="p=defaults();rev++">
 <template #input>
  <label>形状<select v-model="p.shape"><option value="box">直方体</option><option value="ellipsoid">楕円体</option></select></label>
  <div class="fields">
   <label v-for="(axis,i) in axes" :key="axis">{{axis}} 方向の全長 (nm)<input v-model.number="p.d[i]" type="number" min="0" step="any"></label>
   <label>飽和磁化 (kA/m)<input v-model.number="p.ms" type="number" step="any"></label>
  </div>
  <div v-if="!result.error" class="sliders">
   <label v-for="(axis,i) in axes" :key="axis">{{axis}}　{{p.d[i]}} nm
    <input type="range" :min="longest/1000" :max="longest" step="any" @pointerdown="held=longest" @pointerup="held=0" @pointercancel="held=0" @blur="held=0" :value="p.d[i]" @input="p.d[i]=Math.max(longest/1000,Number(Number($event.target.value).toPrecision(4)))">
   </label>
  </div>
  <p class="hint">スライダーの上限は現在の最長辺です。さらに長くする場合は数値を入力してください。</p>
  <p class="hint">係数は寸法比で決まります。楕円体は半径の2倍を入力します。</p>
  <p class="sub">形状の例を適用</p>
  <div class="switch"><button @click="p={...p,shape:'ellipsoid',d:[50,50,50]}">球</button><button @click="p=defaults()">薄膜</button><button @click="p={...p,shape:'box',d:[500,20,20]}">細線</button></div>
 </template>
 <template #actions><button data-bs-export @click="download">CSV保存</button></template>
 <template #output>
  <ShapeModel :key="rev" :sample="p" :result="result"/>
  <div v-for="(v,i) in result.N" :key="i" class="barN"><b>{{axes[i]}}</b><span><i :style="{width:100*v+'%'}"/></span>{{v.toFixed(5)}}</div>
  <h3>各軸の正方向に飽和させた場合</h3>
  <table><thead><tr><th>軸</th><th>Hᴅ (kA/m)</th><th>μ₀Hᴅ (mT)</th><th>エネルギー<br>(kJ/m³)</th></tr></thead>
   <tbody><tr v-for="r in result.data" :key="r[0]"><td>{{r[0]}}</td><td v-for="i in [2,3,4]" :key="i">{{Number(r[i].toPrecision(5))}}</td></tr></tbody>
  </table>
  <p class="hint">係数の小さい方向ほど反磁場によるエネルギーは低くなります。</p>
 </template>
 <slot/>
</LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.sliders label{display:grid;grid-template-columns:1fr 55%;align-items:center;overflow-wrap:anywhere}.sliders input{padding:0;height:30px;accent-color:var(--vp-c-brand-1)}
.fields label{min-width:0}.fields input,select{width:100%}
.barN{display:grid;grid-template-columns:14px 1fr 72px;align-items:center;gap:12px;margin:12px 0;font-variant-numeric:tabular-nums}
.barN span{background:var(--vp-c-default-soft)}i{display:block;background:var(--accent);height:12px}.fields{margin-top:15px}button{color:var(--accent)}
</style>
