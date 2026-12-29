<script setup>
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import {elapsed} from './progress.mjs'

const props=defineProps({step:String,current:Object,info:Object,element:String,edge:String})
const started=Date.now(),now=ref(started),changed=ref(started),history=ref([])
let timer
onMounted(()=>{timer=setInterval(()=>{now.value=Date.now()},1000)})
onBeforeUnmount(()=>clearInterval(timer))
watch(()=>props.current,(value,previous)=>{
 if(!value||previous&&value.site===previous.site&&value.mode===previous.mode&&value.name===previous.name)return
 changed.value=now.value=Date.now()
 history.value=[{...value,time:elapsed((now.value-started)/1000)},...history.value.slice(0,3)]
},{immediate:true})
const charge=computed(()=>(props.info?.charges||[]).map(Number).filter(Number.isFinite))
const curve=computed(()=>{
 const points=charge.value,max=Math.max(1e-9,...points)
 return points.map((v,i)=>[4+i*212/Math.max(1,points.length-1),52-46*v/max].join(',')).join(' ')
})
</script>

<template>
 <section class="progress" aria-label="FEFF10 計算の進捗">
  <header><h2><i></i>FEFF10 計算中</h2><span>経過 <b>{{elapsed((now-started)/1000)}}</b></span></header>
  <template v-if="current">
   <div class="site">{{element}} {{edge}} 端 · 吸収原子 #{{current.atom}}　サイト {{current.site}} / {{current.total}}</div>
   <div class="phases">
    <div v-for="p in current.phases" :key="p.label" :class="{active:p.active}">
     <div class="row"><strong>{{p.label}}</strong><span>{{p.active?'実行中':p.done?'完了':'待機中'}}</span></div>
     <div class="steps" role="progressbar" :aria-label="p.label+' 完了モジュール数'" :aria-valuenow="p.done" :aria-valuemax="current.size">
      <span v-for="n in current.size" :key="n" :class="{done:n<=p.done,live:p.active&&n===p.done+1}"></span>
     </div>
     {{p.done}} / {{current.size}} モジュール完了
    </div>
   </div>
   <div class="row task" role="status"><strong>{{current.title}} <code>{{current.name}}</code></strong><span>この工程 {{elapsed((now-changed)/1000)}}</span></div>
   <div v-if="info?.iteration||info?.energy" class="diagnostics">
    <div>
     <div v-if="info.iteration">SCF 第 <b>{{info.iteration}}</b> 回 · {{info.converged?'収束':'反復中'}}</div>
     <div v-if="charge.length">電荷差（Charge distance） <b>{{charge.at(-1)}}</b></div>
     <div v-if="info.energy">FMS エネルギー点 <b>{{info.energy.join(' / ')}}</b></div>
    </div>
    <figure v-if="charge.length>1">
     <svg viewBox="0 0 220 56" role="img" aria-label="各 SCF 反復後の電荷差の推移">
      <path d="M4 4V52H216" fill="none" stroke="var(--line)"/>
      <polyline :points="curve" fill="none" stroke="currentColor" stroke-width="2.5"/>
     </svg>
     <figcaption>電荷差の推移 · 反復 1～{{charge.length}} 回</figcaption>
    </figure>
   </div>
   <div class="recent">
    <div v-for="(entry,i) in history" :key="i">
     <time>{{entry.time}}</time><span>#{{entry.atom}} · {{entry.mode}}</span><span>{{entry.name}}</span>
    </div>
   </div>
   <p>バーは現在のサイトの処理順を示します。各工程の所要時間は異なります。<span v-if="!info">最新版の起動用ファイルでは SCF の反復状況も表示できます。</span></p>
  </template>
  <p v-else role="status">{{step}}</p>
 </section>
</template>

<style scoped>
.progress{padding:20px;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:14px;font-size:14px;line-height:1.65;color:var(--muted);font-variant-numeric:tabular-nums}
header,.row,.diagnostics{display:flex;align-items:center;justify-content:space-between;gap:6px 14px;flex-wrap:wrap}
h2,b,strong{color:var(--vp-c-text-1)}h2{font-size:18px;font-weight:650;margin:0}header b{font-size:18px;margin-left:4px}
i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#11988a;margin:0 10px 2px 2px;box-shadow:0 0 0 4px #11988a20}
.site{margin:5px 0 14px}
.phases{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));font-size:12px}
.phases>div{padding:10px 13px;border-radius:10px;background:var(--vp-c-bg-soft)}
.phases .active{background:var(--vp-c-brand-soft)}.active strong,.active .row{color:var(--accent)}
.phases strong{font-size:15px}
.steps{display:flex;gap:2px;margin:7px 0}.steps span{flex:1;height:7px;border-radius:2px;background:var(--vp-c-divider)}
.steps .done{background:#11988a}.active .steps .done,.steps .live{background:var(--accent)}
@media(prefers-reduced-motion:no-preference){.steps .live{animation:pulse 1.6s ease-in-out infinite alternate}}
@keyframes pulse{to{opacity:.22}}
.task{margin:16px 0 10px;font-size:13px}.task strong{font-size:15px}.task code{color:var(--accent);font-size:14px}
.diagnostics{font-size:13px;padding:11px 14px;background:var(--vp-c-bg-soft);border-radius:10px;margin-bottom:14px}
figure{margin:0;max-width:100%;text-align:center;font-size:11px}svg{width:185px;max-width:100%;display:block;color:var(--accent)}
.recent{border-top:1px solid var(--line);padding-top:10px;min-height:96px}
.recent>div{display:grid;grid-template-columns:5em 8em 1fr;font-size:13px}
.recent>div:first-child{color:var(--accent);font-weight:600}
p{font-size:12px;margin:10px 0 0}
@media(max-width:520px){.progress{padding:14px}.recent>div{font-size:12px}}
</style>
