<script setup>
import {computed,ref} from 'vue'
const props=defineProps({stages:Array,sample:Object})
const step=ref(1)
const current=computed(()=>props.stages[step.value])
const before=computed(()=>Number(props.sample.before))
const range=computed(()=>Math.max(1,Math.abs(before.value),...props.stages.map(t=>Math.abs(before.value+t.change))))
const after=computed(()=>before.value+current.value.change)
const path=y=>'M24 84 Q194 '+(84+104*y/range.value)+' 364 84'
const fmt=n=>Number(n.toPrecision(4))
</script>
<template>
 <figure>
  <label>反りを比較する段階<select v-model.number="step"><option v-for="(s,i) in stages" :key="s.name" :value="i">{{s.name}}（{{s.t}} °C）</option></select></label>
  <svg viewBox="0 0 388 200" role="img" aria-label="成膜前と指定した段階の基板断面">
   <text x="194" y="18">膜面 ↑　{{current.s>0?'引張':current.s<0?'圧縮':'応力なし'}}　{{fmt(current.s)}} MPa</text>
   <path d="M24 84H364" stroke="currentColor" opacity=".35"/>
   <path :d="path(after)" transform="translate(0 6)" stroke="#8394ac" stroke-width="10"/>
   <path :d="path(after)" stroke="var(--vp-c-brand-1)" stroke-width="4"/>
   <path :d="path(before)" stroke="#d87c26" stroke-dasharray="6 5" stroke-width="2.5"/>
   <path d="M24 162v10m0 -5h340m0 -5v10" stroke="currentColor"/>
   <text x="194" y="190">{{sample.shape==='disk'?'直径':'長辺'}} {{sample.width}} mm</text>
  </svg>
  <p>成膜前（破線）{{fmt(before)}} µm → {{current.name}} {{fmt(after)}} µm</p>
  <p>反りの変化　<b>{{current.change>0?'+':''}}{{fmt(current.change)}} µm</b></p>
  <figcaption>上側の実線が薄膜、灰色が基板です。縦方向と厚さを強調した模式図です。全段階で共通の縦倍率を使い、成膜前の反りに各段階の変化量を加えています。</figcaption>
 </figure>
</template>
<style scoped>
figure{margin-block:14px 24px;font-size:14px}
svg{display:block;width:100%;margin:10px 0}
text{font-size:14px;fill:currentColor;text-anchor:middle}
path{fill:none}
p{text-align:center}
b{color:var(--vp-c-brand-1);font-size:17px}
select{display:block;width:100%;padding:10px;border-radius:8px;background:var(--vp-c-bg);appearance:auto;border:1px solid var(--vp-c-divider)}
figcaption{font-size:13px;margin-top:8px;line-height:1.75;color:var(--vp-c-text-2)}
</style>
