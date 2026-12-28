<script setup>
import {computed,ref,watch} from 'vue'
import LabPanel from './LabPanel.vue'
import {csv,evaluate} from './analysis.mjs'
import {zone,lattices,sample} from './brillouin.mjs'
import {rotate,norm} from './polytope.mjs'
const init=()=>({type:'cF',a:3.6,b:4.6,c:5.2,az:32,el:24,cloud:false,axes:true,n:20})
const p=ref(init()),pick=ref(0)
watch(()=>p.value.type,()=>pick.value=0)
const r=computed(()=>evaluate(()=>{
 const {type,a,b,c}=p.value,z=zone(type,a,b,c)
 return {...z,rows:[['第一ゾーンの体積',z.volume,'Å⁻³'],['面数 / 頂点数',z.faces.length+' / '+z.vertices.length,'']]}
}))
const S=computed(()=>r.value.segments?.[pick.value])
const view=computed(()=>{
 const z=r.value
 const extent=[...z.vertices,...(p.value.axes?z.basis:[]),...(p.value.cloud?z.neighbors:[])]
 const scale=194/Math.max(...extent.map(norm))
 const point=v=>{const [x,y,d]=rotate(v,p.value.az,p.value.el);return [255+x*scale,227+y*scale,d]}
 const line=v=>point(v).slice(0,2).join(',')
 const faces=z.faces.map(f=>({d:f.reduce((s,v)=>s+point(v)[2],0)/f.length,xy:f.map(line).join(' ')})).sort((a,b)=>a.d-b.d)
 return {point,line,faces}
})
let drag
function move(e){
 if(!drag)return
 p.value.az=(drag.az+(e.clientX-drag.x)*.55+720)%360
 p.value.el=Math.max(-90,Math.min(90,drag.el-(e.clientY-drag.y)*.55))
}
function grab(e){drag={x:e.clientX,y:e.clientY,az:p.value.az,el:p.value.el};e.currentTarget.setPointerCapture(e.pointerId)}
const num=a=>a.map(x=>Number(x.toFixed(5))).join('  ')
function download(){
 csv('k-path-'+p.value.type,[['segment','distance_invA','q1','q2','q3','kx_invA','ky_invA','kz_invA'],...sample(r.value,p.value.n)])
}
</script>
<template>
 <LabPanel :result="r" label="結晶格子と高対称点" @reset="p=init();pick=0">
  <template #input>
   <label>ブラベー格子<select v-model="p.type"><option v-for="([name],k) in lattices" :key="k" :value="k">{{name}}</option></select></label>
   <div class="fields">
    <label>a (Å)<input type="number" step=".01" v-model.number="p.a"></label>
    <label v-if="p.type==='oP'">b (Å)<input type="number" step=".01" v-model.number="p.b"></label>
    <label v-if="!p.type.startsWith('c')">c (Å)<input type="number" step=".01" v-model.number="p.c"></label>
    <label>区間の等分数<select v-model="p.n"><option v-for="n in [5,10,20,40,100]" :key="n" :value="n">{{n}}</option></select></label>
   </div>
   <template v-if="!r.error">
    <p class="sub">k 経路を選択</p>
    <div class="paths"><button v-for="(s,i) in r.segments" :aria-pressed="i===pick" :key="i" @click="pick=i">{{s.from}} → {{s.to}}</button></div>
    <p class="hint">強調中の区間　{{S.from}} → {{S.to}}　{{S.size.toFixed(4)}} Å⁻¹</p>
<details class="tool-fold section" ><summary>高対称点の分率座標</summary>
    <table><thead><tr><th>点</th><th>逆格子基底での分率座標</th></tr></thead>
     <tbody><tr v-for="(q,k) in r.points" :key="k" :class="{chosen:k===S.from||k===S.to}"><td>{{k}}</td><td>{{num(q)}}</td></tr></tbody>
    </table>
</details>


    <details><summary>実格子・逆格子の基本ベクトル</summary><p v-for="(a,i) in r.cell" :key="i">a{{i+1}} = ({{num(a)}}) Å<br>b{{i+1}} = ({{num(r.basis[i])}}) Å⁻¹</p></details>
   </template>
  </template>
  <template #actions><button data-bs-export class="action" @click="download">k 点をCSVで保存</button></template>
  <template #output>
   <svg class="zone" viewBox="0 0 510 455" aria-label="第一ブリルアンゾーンとk経路" @pointerdown="grab" @pointermove="move" @lostpointercapture="drag=null">
    <g v-if="p.cloud"><circle v-for="v in r.neighbors" :key="String(v)" :cx="view.point(v)[0]" :cy="view.point(v)[1]" r="4" fill="#7396aa"/></g>
    <polygon v-for="f in view.faces" :key="f.xy" :points="f.xy" fill="#7395cb" :fill-opacity="f.d > 0 ? .14 : .04" stroke="#8195ac" :stroke-width="f.d>0?1.9:1" :stroke-dasharray="f.d>0?'':'5 3'"/>
    <g v-if="p.axes" v-for="(v,i) in r.basis" :key="i"><polyline :points="'255,227 '+view.line(v)" stroke="#148c88" stroke-width="2.5" stroke-dasharray="7 4"/><text :x="view.point(v)[0]" :y="view.point(v)[1]-8" fill="#148c88">b{{i+1}}</text></g>
    <polyline v-for="(s,i) in r.segments" :key="i" :points="view.line(r.K[s.from])+' '+view.line(r.K[s.to])" :stroke="i===pick?'#ec7333':'var(--accent)'" :stroke-width="i===pick?7:3" @click="pick=i"/>
    <g v-for="(v,k) in r.K" :key="k" :transform="'translate('+view.line(v)+')'"><circle r="5" fill="currentColor"/><text x="7" y="-8" fill="currentColor">{{k}}</text></g>
   </svg>
   <div class="paths"><button :aria-pressed="p.axes" @click="p.axes=!p.axes">逆格子基底</button><button :aria-pressed="p.cloud" @click="p.cloud=!p.cloud">周囲の逆格子点</button><button @click="p.az=0;p.el=90">上面</button><button @click="p.az=32;p.el=24">斜め</button></div>
   <p class="hint">ドラッグで回転。橙は選択区間、紫は他の経路です。下の目盛りは経路に沿った距離で、縦線の組は不連続な区間の境目です。</p>
   <svg viewBox="0 0 520 85" aria-label="バンド図の横軸">
    <g v-for="(s,i) in r.segments" :key="i" @click="pick=i" :transform="'translate('+(22+476*s.start/r.length)+',0)'">
     <rect y="34" :width="476*s.size/r.length" height="12" :fill="i===pick?'#ec7333':'var(--accent)'"/>
     <path d="M0 29V52" stroke="currentColor"/>
     <text y="23" text-anchor="middle" fill="currentColor">{{i&&!s.join?r.segments[i-1].to+'|'+s.from:s.from}}</text>
    </g>
    <text x="498" y="23" text-anchor="middle" fill="currentColor">{{r.segments.at(-1).to}}</text>
    <text x="260" y="76" text-anchor="middle" fill="currentColor">全長 {{r.length.toFixed(4)}} Å⁻¹</text>
   </svg>
  </template>
  <slot/>
 </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
svg{width:100%;font-size:17px}.zone{cursor:grab;touch-action:none;user-select:none;font-size:20px;font-weight:650}
.zone text{paint-order:stroke;stroke:var(--vp-c-bg);stroke-width:4px}
.paths{display:flex;gap:7px;flex-wrap:wrap;margin:14px 0}
.paths button{padding:7px 12px;border-radius:8px;font-size:14px;background:var(--vp-c-bg-soft);border:1px solid var(--line)}
.paths [aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
.fields,details{margin-top:14px}summary{cursor:pointer}.chosen{color:var(--accent);font-weight:bold}
.editor table{width:100%;font-size:14px;font-variant-numeric:tabular-nums}.editor td,.editor th{border-bottom:1px solid var(--line);text-align:right;padding:7px;white-space:pre}
.editor :is(th,td):first-child{text-align:left}
</style>
