<script setup>
import {computed,ref,shallowRef,onMounted,watchPostEffect} from 'vue'
import {avrami} from './avrami.mjs'
import PathPlot from '../PathPlot.vue'
import {csv} from '../path-export.mjs'
const data=shallowRef(),issue=ref(false),key=ref('600K'),t=ref(0),start=ref(0),lo=ref(.1),hi=ref(.8),map=ref()
const current=computed(()=>data.value?.[key.value])
const fraction=computed(()=>current.value.rows.map(r=>r[0]/current.value.n))
const fit=computed(()=>avrami(fraction.value,start.value,lo.value,hi.value))
const series=computed(()=>[{data:fraction.value.map((v,i)=>[i,100*v]),color:'#138f90'},...(fit.value?[{data:fit.value.line,color:'#db772d'}]:[])])
function select(k){
 key.value=k;start.value=0;lo.value=.1;hi.value=.8
 const half=fraction.value.findIndex(v=>v>=.5)
 t.value=half<0?Math.floor(fraction.value.length/2):half
}
onMounted(async()=>{
 try{
  const r=await fetch('/tools/gst/temperature.json')
  if(!r.ok)throw Error()
  data.value=await r.json()
  select(key.value)
 }catch{issue.value=true}
})
watchPostEffect(()=>{
 if(!map.value||!current.value)return
 const rows=current.value.rows,ctx=map.value.getContext('2d')
 ctx.clearRect(0,0,1200,300)
 const dx=1020/rows.length
 rows.forEach(([,total,hits],i)=>{
  total.forEach((n,j)=>{
   const v=hits[j]/n
   ctx.fillStyle=n?'rgb('+Math.round(18+234*v)+' '+Math.round(38+170*v)+' '+Math.round(81-5*v)+')':'#999'
   ctx.fillRect(128+i*dx,16+(31-j)*7,dx+1,7)
  })
 })
 ctx.fillStyle='#537489';ctx.font='25px system-ui'
 ctx.fillText('z (Å)',8,132)
 ctx.fillText((current.value.zmin+current.value.length).toFixed(1),8,36)
 ctx.fillText(current.value.zmin.toFixed(1),8,239)
 ctx.fillText('0',125,275);ctx.fillText('Frame',580,275);ctx.fillText(rows.length-1,1090,275)
})
function pick(i){t.value=Math.max(0,Math.min(fraction.value.length-1,i))}
function download(){
 csv('GST225-'+key.value,[['frame','atoms','crystalline','fraction','fit_start','lo','hi','fit_fraction',...Array.from({length:32},(_,i)=>'slab_'+i+'_fraction')],
 ...current.value.rows.map(([n,all,hits],i)=>[i,current.value.n,n,fraction.value[i],start.value,lo.value,hi.value,fit.value&&i>=start.value?fit.value.line[i-start.value][1]/100:'',...hits.map((a,j)=>all[j]?a/all[j]:'')])])
}
</script>
<template>
 <div class="workbench" id="temperature">
  <section class="editor">
   <h2>結晶化はどこから進むか</h2>
   <p v-if="issue" class="problem">比較データを読み込めませんでした。</p>
   <template v-if="current">
    <div class="choices">
     <button :aria-pressed="key==='600K'" @click="select('600K')">600 K・均一結晶化</button>
     <button :aria-pressed="key==='610K'" @click="select('610K')">610 K・不均一結晶化</button>
    </div>
    <div class="read">F{{t}} · {{(fraction[t]*100).toFixed(2)}}%</div>
    <p>{{current.rows[t][0]}} / {{current.n}} atoms · {{fraction.length}} frames</p>
    <p>著者の crys_label が 1 の原子の割合です。初期状態・原子数も異なるため、2系列から温度効果だけを抽出することはできません。</p>
    <h2>Avrami 型の近似</h2>
    <label>基準フレーム<input type="number" v-model.number="start" min="0" :max="fraction.length-3"></label>
    <div class="controls">
     <label>変化率の下限<select v-model="lo"><option v-for="x in [.05,.1,.2,.3]" :key="x" :value="x">{{x}}</option></select></label>
     <label>変化率の上限<select v-model="hi"><option v-for="x in [.5,.6,.7,.8,.9]" :key="x" :value="x">{{x}}</option></select></label>
    </div>
    <div class="strip" v-if="fit">n = {{fit.exponent.toFixed(3)}} · R² = {{fit.r2.toFixed(3)}} · {{fit.n}} frames</div>
    <p v-else>回帰に必要な点が不足するか、正の傾きが得られません。</p>
    <p>基準の割合を f₀ とし、X = (f − f₀)/(1 − f₀) とします。指定範囲で ln[−ln(1 − X)] を経過フレーム数の対数に回帰します。n は見かけの傾きで、成長次元の断定には使えません。</p>
    <div class="row"><button data-bs-export class="action" @click="download">CSV ↓</button><a href="https://archive.materialscloud.org/records/razpa-n7327">Materials Cloud · 2024.37</a></div>
   </template>
  </section>
  <section v-if="current" class="answers">
   <div class="row"><b style="color:#138f90">━ crys_label</b><b style="color:#db772d">━ Avrami</b></div>
   <PathPlot :series="series" xlabel="Frame" ylabel="f (%)" :cursor="t" selectable @pick="pick"/>
   <div class="row">F{{t}}<input type="range" min="0" :max="fraction.length-1" v-model.number="t" aria-label="Frame"></div>
   <h2>高さごとの結晶性原子の割合</h2>
   <div class="heat">
    <canvas width="1200" height="300" ref="map" aria-label="f(z, Frame)" @click="pick(Math.floor(($event.offsetX/map.clientWidth*1200-128)/1020*fraction.length))"></canvas>
    <i :style="{left:(128+1020*(t+.5)/fraction.length)/12+'%'}"></i>
   </div>
   <div class="row">0% <b class="scale"></b> 100%</div>
   <p>各縦列は1フレームです。明るい帯が初めから存在するか、途中から現れるかを比べます。各層は x・y 方向全体を平均しているため、小さな核は薄く見えます。</p>
  </section>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>
#temperature{scroll-margin-top:110px;margin:22px 0}
.heat{position:relative;cursor:crosshair}
.heat i{position:absolute;top:5.3%;bottom:20%;width:2px;background:#fff;box-shadow:0 0 3px #102235;pointer-events:none}
.scale{width:130px;height:12px;background:linear-gradient(90deg,#122651,#fcd04c);border-radius:4px}
</style>
