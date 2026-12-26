<script setup>
import {computed,ref} from 'vue'
import {rotate} from './polytope.mjs'
const props=defineProps({sample:Object,result:Object})
const axis=ref(2),angle=ref(30),elevation=ref(24)
const labels=['x','y','z'],colors=['#de7545','#079789','#8870ec']
const dims=computed(()=>props.sample.d)
const scene=computed(()=>{
 const project=p=>rotate(p,angle.value,elevation.value)
 const basis=labels.map((_,i)=>project(labels.map((_,j)=>i===j?1:0)))
 const scale=113/Math.hypot(...dims.value)
 const corners=Array.from({length:8},(_,i)=>project(dims.value.map((d,j)=>d*scale*(i&(1<<j)?1:-1))))
 const faces=[]
 for(const [k,ids] of [[0,[0,2,6,4]],[1,[0,4,5,1]],[2,[0,1,3,2]]]){
  for(const offset of [0,1<<k]){
   const pts=ids.map(id=>corners[id+offset])
   faces.push({k,z:pts.reduce((sum,p)=>sum+p[2],0),xy:pts.map(p=>p.slice(0,2).join(',')).join(' ')})
  }
 }
 // Orthographic projection of an ellipsoid. Eigenvalues of BBᵀ give the squared semi-axes.
 const cov=(u,v)=>basis.reduce((sum,b,i)=>sum+b[u]*b[v]*(dims.value[i]*scale)**2,0)
 const a=cov(0,0),b=cov(1,1),c=cov(0,1),gap=Math.hypot(a-b,2*c)
 const ellipse={rx:Math.sqrt((a+b+gap)/2),ry:Math.sqrt(Math.max(0,(a+b-gap)/2)),angle:Math.atan2(2*c,a-b)*90/Math.PI}
 return {basis,faces:faces.sort((a,b)=>a.z-b.z),ellipse}
})
const fmt=x=>Number(x.toPrecision(4))
</script>
<template>
 <figure>
  <div class="selector">
   <button v-for="(l,i) in labels" :key="l" :aria-pressed="axis===i" @click="axis=i">{{l}} 軸に磁化</button>
  </div>
  <svg viewBox="0 0 380 262" role="img" aria-label="試料の寸法比と磁化方向の投影図">
   <g transform="translate(190 132)">
    <template v-if="sample.shape==='box'">
     <polygon v-for="(f,i) in scene.faces" :key="i" :points="f.xy" :fill="colors[f.k]" :fill-opacity="f.z>0 ? .43 : .08" stroke="currentColor" stroke-opacity=".54" :stroke-dasharray="f.z<0?'3 3':null"/>
    </template>
    <ellipse v-else :rx="scene.ellipse.rx" :ry="scene.ellipse.ry" :transform="'rotate('+scene.ellipse.angle+')'" :fill="colors[axis]" fill-opacity=".23" :stroke="colors[axis]" stroke-width="1.6"/>
    <g v-for="([x,y,z],i) in scene.basis" :key="i" :color="colors[i]">
     <line :x2="x*110" :y2="y*110" stroke="currentColor" :stroke-width="i===axis?3.5:1.4" :stroke-dasharray="i===axis?null:'4 3'"/>
     <path v-if="i===axis" d="M 0 0 L -11 -5 L -11 5 Z" :transform="'translate('+x*110+' '+y*110+') rotate('+Math.atan2(y,x)*180/Math.PI+')'" fill="currentColor"/>
     <text :x="x*121" :y="y*121+4" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">{{labels[i]}}</text>
    </g>
    <circle r="3" fill="currentColor"/>
   </g>
  </svg>
  <p>{{sample.shape==='box'?'直方体':'楕円体'}}　{{dims.join(' × ')}} nm</p>
  <label>視点の回転　{{angle}}°<input type="range" min="-175" max="175" v-model.number="angle"></label>
  <label>見下ろす角度　{{elevation}}°<input type="range" min="5" max="85" v-model.number="elevation"></label>
  <figcaption>矢印は磁化の向きです。寸法比を保ち、図に収まる倍率で表示します。</figcaption>
  <p><strong>N{{labels[axis]}} = {{fmt(result.N[axis])}}</strong>　Hᴅ = {{fmt(result.data[axis][2])}} kA/m</p>
 </figure>
</template>
<style scoped>
figure{margin:12px 0 20px;font-size:14px;text-align:center}
svg{display:block;width:100%;max-height:262px}
.selector{display:flex;gap:6px}
button{flex:1;border-bottom:3px solid transparent;padding:6px 0}
button[aria-pressed=true]{border-color:var(--vp-c-brand-1);color:var(--vp-c-brand-1);font-weight:650}
label{display:flex;gap:12px;justify-content:space-between;margin-top:6px}
input{width:48%;accent-color:var(--vp-c-brand-1)}
figcaption{color:var(--vp-c-text-2);font-size:13px;margin:8px 0}
strong{color:var(--vp-c-brand-1)}
</style>
