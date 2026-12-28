<script setup>
import ElementField from './ElementField.vue'
import {transfer,receive} from './composition-transfer.mjs'
import { ref,computed,onMounted } from 'vue'
import LabPanel from './LabPanel.vue'
import { evaluate,csv } from './analysis.mjs'
import { mixing,elements } from './mixing.mjs'
const choices=['Fe','Ni','Cu','Co','Cr','Al','Ti','Mn']
const list=ref([])
const boundsVisible=ref(false)
const row=s=>({s,amount:1,low:5,high:100})
const notice=ref('')
onMounted(()=>{
  try{
    const values=receive('mixing')
    if(values){
      list.value=values.map(([s,x])=>({...row(s),amount:+x.toPrecision(12)}))
      notice.value='組成換算から at.% で読み込みました。'
    }
  }catch(e){notice.value=e.message}
})
function toComposition(){
  try{
    transfer('composition',list.value.map(({s},i)=>[s,r.value.x[i]]))
    notice.value=''
  }catch(e){notice.value=e.message}
}
function reset(){
  boundsVisible.value=false
  notice.value=''
  list.value=choices.slice(0,3).map(row)
  list.value.forEach((a,i)=>a.amount=[40,30,30][i])
}
reset()
function resize(n) {
  list.value=list.value.slice(0,n)
  while(list.value.length<n)list.value.push(row(choices.find(s=>list.value.every(a=>a.s!==s))))
  equal()
}
function equal(){ list.value.forEach(a=>a.amount=1) }
// Element symbols for shared links; the amounts are ordinary inputs.
const symbols=computed({get:()=>list.value.map(a=>a.s).join(' '),set:s=>{
  const next=s.split(' ')
  if(next.length>1&&next.length<9&&new Set(next).size===next.length&&next.every(x=>elements.includes(x)))list.value=next.map(row)
}})
const count=computed({get:()=>list.value.length,set:resize})
const r=computed(()=>evaluate(()=>mixing(list.value)))
const percent=x=>Number((x*100).toFixed(4))
function use(fractions){list.value.forEach((a,i)=>a.amount=Number((fractions[i]*100).toPrecision(10)))}
function save(){
  const {min,max,x,h}=r.value
  csv('mixing',[['element','input_at%','min_at%','max_at%','lower_at%','upper_at%'],
    ...list.value.map(({s,low,high},i)=>[s,x[i]*100,min.x[i]*100,max.x[i]*100,low,high]),
    ['H_kJ/mol',h,min.h,max.h]])
}
</script>
<template>
  <LabPanel label="合金の組成" :result="r" @reset="reset">
    <template #input>
      <div class="bar">
        <label>元素数<select v-model="count">
          <option v-for="n in 7" :key="n" :value="n+1">{{ n+1 }} 元系</option>
        </select></label>
        <button class="action" @click="equal">等原子比</button>
      </div>
      <p class="hint">元素記号を入力するか、各欄の右側から周期表を開きます。</p>
      <div class="bar">
        <button type="button" class="action" :aria-expanded="boundsVisible" @click="boundsVisible=!boundsVisible">{{boundsVisible?'上下限を閉じる':'探索範囲を設定'}}</button>
        <span class="hint" v-if="!boundsVisible">{{list.every(row=>Number(row.low)===5&&Number(row.high)===100)?'各元素 5〜100 at.%':'元素別の上下限を使用中'}}</span>
      </div>
      <input type="hidden" data-share-text aria-label="元素" v-model="symbols">
      <div class="grid" data-fold-settings :class="{compact:!boundsVisible}">
        <b v-show="i<2||boundsVisible" v-for="(t,i) in ['元素','原子比','下限 %','上限 %']" :key="t">{{ t }}</b>
        <template v-for="(row,i) in list" :key="i">
          <ElementField compact v-model="row.s" :allowed="elements" :exclude="list.filter((_,j)=>i!==j).map(r=>r.s)" :label="'元素 '+(i+1)"/>
          <input v-show="k==='amount'||boundsVisible" v-for="(name,k) in {amount:'原子比',low:'下限',high:'上限'}" :key="k" v-model="row[k]"
            type="number" :aria-label="row.s+' '+name" step="any" min="0" :max="k==='amount' ? undefined : 100">
        </template>
      </div>
      <p class="hint">原子比は合計が 100 at.% になるように換算します。元素数を変更すると等原子比に戻ります。</p>
      <p class="hint" v-if="notice" role="status">{{notice}}</p>
      <details><summary>探索範囲を指定するには</summary><p class="hint">上下限は組成の探索にだけ使います。各元素を必ず残すには下限を正にし、組成を固定するには上下限を同じ値にします。</p></details>
    </template>
    <template #actions><button data-bs-export class="action" @click="save">CSV 保存</button></template>
    <template #output>
      <p v-if="r.outside" class="hint">入力組成は探索範囲外です。最小値と最大値は指定した上下限を満たす組成だけで求めています。</p>
      <h3>組成の比較（at.%）</h3>
      <table>
        <thead><tr><th>元素</th><th>入力</th><th>最小時</th><th>最大時</th></tr></thead>
        <tbody><tr v-for="(a,i) in list" :key="a.s"><td>{{ a.s }}</td>
          <td v-for="(x,j) in [r.x,r.min.x,r.max.x]" :key="j">{{ percent(x[i]) }}</td></tr></tbody>
      </table>
      <button class="action" @click="toComposition">入力組成を wt.% に換算 ↗</button>
      <div class="bar apply">
        <button class="action" @click="use(r.min.x)">最小時の組成を適用</button>
        <button class="action" @click="use(r.max.x)">最大時の組成を適用</button>
      </div>
      <p class="hint">等原子比の二元液相データに基づく推定です。同じ値を取る組成が複数ある場合は一例を表示します。</p>
      <details>
        <summary>元素ペアの寄与（kJ/mol）</summary>
        <table>
          <thead><tr><th>ペア</th><th>等原子比</th><th>入力への寄与</th></tr></thead>
          <tbody><tr v-for="[pair,h,c] in r.contributions" :key="pair"><td>{{ pair }}</td><td>{{ h }}</td><td>{{ Number(c.toPrecision(5)) }}</td></tr></tbody>
        </table>
      </details>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.grid {display:grid;grid-template-columns:minmax(74px,1.25fr) repeat(3,minmax(0,1fr));gap:10px 7px;align-items:center;font-size:13px}
.grid.compact{grid-template-columns:1fr 1fr}
.grid input,.grid select {padding:0 5px}
.grid input {appearance:textfield}
.grid input::-webkit-inner-spin-button {appearance:none}
.apply,details {margin-top:16px}
summary {cursor:pointer;color:var(--accent);font-weight:600}
@media(max-width:480px){.grid {font-size:12px;gap:6px 4px}.grid select{padding:0}.grid input{padding:0 2px}}
</style>
