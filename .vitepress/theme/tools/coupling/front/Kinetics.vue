<script setup>
import {computed,ref} from 'vue'
import {events} from './events.mjs'
import {fmt} from './labels.mjs'
import Plot from './Plot.vue'
const props=defineProps({frames:Array,p:Object,index:Number,rows:Array})
defineEmits(['pick','atom'])
const hold=ref(2),data=computed(()=>events(props.p,props.frames,hold.value)),a=computed(()=>data.value[props.index])
const s=computed(()=>props.frames[props.index].stats)
const contributions=computed(()=>{
 const end=s.value.index,start=props.frames[props.index-1]?.stats.index??0
 let adv=0,relax=0
 if(!end)return null
 for(let j=start+1;j<=end;j++){
   const b=props.rows[j].stats,prev=props.rows[j-1].stats
   if(!Number.isFinite(b.transport)||!Number.isFinite(b.relaxation))return null
   const factor=2/Math.max(1e-10,b.length+prev.length)
   adv+=b.transport*factor
   relax+=b.relaxation*factor
 }
 return {adv,relax,residual:a.value.pf-adv-relax}
})
const peak=computed(()=>data.value.reduce((j,t,i,b)=>t.gain+t.loss>b[j].gain+b[j].loss?i:j,0))
const y=k=>data.value.map(t=>t[k])
const x=k=>props.frames.map(r=>r.stats[k])
</script>
<template>
<section class="analysis">
 <div class="bar"><h2>結晶への取り込みと潜熱</h2>
 <div class="row"><label>確定に必要な連続観測数 <select id="hold" v-model="hold"><option v-for="i in 4" :key="i" :value="i">{{i}}</option></select></label>
 <button @click="$emit('pick',peak)">遷移が最多の区間</button></div></div>
 <div class="pairing">
 <div><Plot title="結晶化と再融解" axis="MD (ps)" unit="atoms" :x="x('mdTime')" :y="y('gain')" :other="y('loss')" :selected="index" @pick="$emit('pick',$event)"/>
 <p><span>結晶化（実線）</span> {{a.gain}} · <span>再融解（破線）</span> {{a.loss}} · v ≈ {{index?fmt(a.speed):'—'}} m/s</p>
 <p>取り込み原子の平均変化 · ΔU {{a.gain?fmt(a.U):'—'}} eV · ΔCN {{a.gain?fmt(a.cn):'—'}}</p></div>
 <div><Plot title="潜熱と外部熱交換" axis="PF (ps)" unit="K" color="#0f9996" :x="x('pfTime')" :y="y('latent')" :other="y('external')" :selected="index" @pick="$emit('pick',$event)"/>
 <p>ΔT = {{fmt(a.latent)}} + ({{fmt(a.external)}}) ≈ {{fmt(a.change)}} K · Δs = {{fmt(a.pf)}} nm</p>
 <p>PF 界面温度 {{fmt(s.interfaceT)}} K · MD 設定温度 {{fmt(s.target)}} K</p></div>
 </div>
 <div v-if="contributions" class="motion">
  <b>PF 界面移動の内訳</b> · <span>MD 速度による移流</span> {{fmt(contributions.adv)}} nm
  + <span>界面緩和</span> ({{fmt(contributions.relax)}}) nm
  + <span>制限処理と丸め</span> ({{fmt(contributions.residual)}}) nm
  <p>上の原子数は遷移確定時の集計です。PF は連続量 Q の回帰速度を使うため、正味の結晶化数と界面移動量の符号が異なる場合があります。</p>
 </div>
 <details class="trace" open><summary>遷移原子の追跡 · Step {{s.index}}</summary>
 <p v-if="!a.list.length">この区間で確定した遷移はありません。観測数を下げるか、異なる時点を選択してください。</p>
 <div v-else class="row"><button v-for="t in a.list.slice(0,12)" :key="t.j" @click="$emit('atom',t.j)">#{{t.j+1}} {{t.next>0?'L → S':'S → L'}} · {{fmt(t.U)}} eV</button></div>
 <p>先頭 12 件までを表示します。原子を選び、上の MD 図で時刻を動かすと同じ原子の秩序と配位数を追跡できます。</p>
 </details>
 <details class="trace"><summary>原子の秩序変化と界面後退の解釈</summary>
 <p>保存した各時点で同一原子の規格化秩序 Q を追跡します。Q ≤ 0.25 を液相側、Q ≥ 0.75 を固相側とし、反対側で指定回数連続した時点に遷移を記録します。ΔU と ΔCN は元の側で最後に観測した時点との差です。</p>
 <p>正味の結晶化数に原子体積を掛け、平面界面 2 枚の面積と MD 観測間隔で割った速度は診断値です。熱揺らぎや内部での秩序変化を含みます。PF が使うのは全原子の平均秩序の回帰速度です。</p>
 <p>PF の法線移動量 Δs と同じ保存区間で、平均温度変化を潜熱（実線）と外周からの受熱（破線）に分解します。ΔU は局所結合の指標で、PF の潜熱係数とは独立です。両系は界面速度と温度を交換し、空間座標は対応付けません。</p>
 </details>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>p{font-size:13px;line-height:1.75;margin:8px 0}.row button{font-variant-numeric:tabular-nums}</style>
