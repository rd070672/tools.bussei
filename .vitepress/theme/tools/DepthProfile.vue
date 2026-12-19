<script setup>
import {computed,ref} from 'vue'
const props=defineProps({width:Number,wall:Boolean})
const probe=ref(1),span=ref(0)
const domain=computed(()=>span.value||props.width*(props.wall?3:5))
const fmt=x=>Number(x.toPrecision(4))
const decay=x=>Math.exp(-x/props.width)
const curve=computed(()=>Array.from({length:181},(_,i)=>[46+1.8*i,150-116*decay(domain.value*i/180)].join(',')).join(' '))
const marker=computed(()=>46+324*props.width/domain.value)
const arrows=computed(()=>Array.from({length:15},(_,i)=>{
 const x=domain.value*(i-7)/14
 return {x:40+22*i,angle:Math.acos(Math.tanh(Math.PI*x/props.width))*180/Math.PI}
}))
const wallSize=computed(()=>Math.min(308,308*props.width/domain.value))
</script>
<template>
 <figure>
  <h3>{{wall?'180°磁壁での磁化の回転':'導体内部の電流密度振幅'}}</h3>
  <svg v-if="wall" viewBox="0 0 388 154" role="img" aria-label="180度磁壁の磁化方向の模式図">
   <rect x="25" y="45" width="338" height="66" rx="8" fill="var(--vp-c-bg)"/>
   <rect :x="194-wallSize/2" y="45" :width="wallSize" height="66" fill="var(--vp-c-brand-soft)"/>
   <path v-for="a in arrows" :key="a.x" d="M0 15V-15M-5 -8L0 -15L5 -8" :transform="'translate('+a.x+' 78) rotate('+a.angle+')'" stroke="var(--vp-c-brand-1)" fill="none" stroke-linecap="round" stroke-width="2.3"/>
   <path :d="'M'+(194-wallSize/2)+' 41v-8h'+wallSize+'v8'" stroke="currentColor" fill="none"/>
   <text x="194" y="22">{{width>domain?'表示範囲より広い磁壁':'δ = '+fmt(width)+' nm'}}</text>
   <text x="194" y="138">中心からの距離　±{{fmt(domain/2)}} nm</text>
  </svg>
  <template v-else>
   <svg viewBox="0 0 398 219" role="img" aria-label="表面からの深さに対する電流密度の振幅比">
    <text x="46" y="18" text-anchor="start">表面に対する振幅比</text>
    <path d="M46 34V150H370M46 107.33H370" fill="none" stroke="currentColor" opacity=".45"/>
    <text x="22" y="39">1</text><text x="22" y="112">1/e</text><text x="22" y="155">0</text>
    <rect v-for="i in 108" :key="i" :x="46+3*(i-1)" y="154" width="3.2" height="15" fill="var(--vp-c-brand-1)" :opacity="decay((i-1)*domain/108)"/>
    <polyline :points="curve" fill="none" stroke="var(--vp-c-brand-1)" stroke-width="2.5"/>
    <path v-if="marker<=370" :d="'M'+marker+' 34V169'" stroke="currentColor" stroke-dasharray="4 4"/>
    <circle v-if="probe*width<=domain" :cx="46+324*probe*width/domain" :cy="150-116*Math.exp(-probe)" r="5" fill="#dc7829"/>
    <text x="46" y="185">0</text><text x="369" y="185" text-anchor="end">{{fmt(domain)}}</text>
    <text x="205" y="209">表面からの深さ (µm)</text>
   </svg>
   <label>深さ {{fmt(probe*width)}} µm（{{probe}} δ）
    <input type="range" min="0" max="5" step=".05" v-model.number="probe">
   </label>
   <p>表面の <b>{{(100*Math.exp(-probe)).toFixed(2)}}%</b>　<span v-if="probe*width>domain">表示範囲外</span></p>
  </template>
  <button class="action" @click="span=span?0:domain">{{span?'自動倍率に戻す':'横軸を固定して比較'}}</button>
  <figcaption>{{wall?'磁壁の中心で磁化が横を向く一次元モデルです。横軸を固定して異方性を増やすと、回転する領域が狭くなります。':'振幅比は exp(−x/δ) です。破線は表皮深さ δ、濃淡は振幅比を示します。横軸を固定すると周波数による変化を比較できます。'}}</figcaption>
 </figure>
</template>
<style scoped>
figure{margin-top:18px;text-align:center}
h3{font-weight:600;text-align:left}
svg{display:block;width:100%;margin:10px auto}
text{font-size:14px;fill:currentColor}
text:not([text-anchor]){text-anchor:middle}
input{display:block;width:100%;height:30px;accent-color:var(--vp-c-brand-1)}
label,p{font-size:14px}
b{color:var(--vp-c-brand-1);font-size:18px}
button{background:var(--vp-c-brand-soft);border-radius:16px;color:var(--vp-c-brand-1);padding:5px 14px;font-size:14px;margin:10px}
figcaption{color:var(--vp-c-text-2);font-size:13px;line-height:1.75;text-align:left}
</style>
