<script setup>
import {watch,onMounted,ref} from 'vue'
import {crystal} from './molecular.mjs'
import {initialField} from './phase.mjs'
import {drawAtoms,drawField,palette} from './draw.mjs'
const props=defineProps({p:Object})
const md=ref(),pf=ref()
function paint(){
  const p=props.p
  const {r,hot}=crystal(p)
  drawAtoms(md.value,p,{r},hot.map(x=>1-x),[0,1],palette('q'),{yaw:.24,pitch:-.32,zoom:1,radius:26,slice:100,cut:50},-1)
  const {phi}=initialField(p)
  drawField(pf.value,p,phi,phi,[0,1],palette('phi'),true,Math.floor((p.n*p.n+p.n)/2),0)
}
onMounted(paint)
watch(()=>props.p,paint)
</script>
<template>
  <section class="preview">
    <figure><figcaption>MD · 加熱前の FCC 配置</figcaption>
      <canvas ref="md" width="1000" height="760"></canvas>
      <p>橙色は加熱する原子層、青色は加熱中に固定する原子層です。</p>
    </figure>
    <figure><figcaption>PF · 初期固相率</figcaption>
      <canvas ref="pf" width="1000" height="760"></canvas>
      <p>黄色が固相、紺色が液相です。白線が初期の固液界面です。</p>
    </figure>
  </section>
</template>
<style scoped>
.preview{display:grid;grid-template-columns:1fr 1fr;gap:18px}
figure{margin:0;padding:16px;border:1px solid var(--line);border-radius:13px;background:var(--vp-c-bg)}
figcaption{font-weight:650;margin-bottom:12px}
canvas{width:100%;display:block;border-radius:9px}
p{font-size:13px;color:var(--muted);margin-top:8px}
@media(max-width:740px){.preview{grid-template-columns:1fr}}
</style>
