<script setup>
import {computed,ref,shallowRef} from 'vue'
import {datasets,phonons,units} from './phonons.mjs'
import Plot from './Plot.vue'
import Structure from './Structure.vue'

const props=defineProps({initial:String,en:Boolean})
const material=ref(datasets[props.initial]?props.initial:'Si')
const data=computed(()=>datasets[material.value])
const steps=ref(32),unit=ref('THz'),nac=ref(true),mass=ref([...data.value.mass])
const result=shallowRef(null),figure=ref(),kind=ref('phonon')
const valid=computed(()=>Number.isInteger(steps.value)&&steps.value>=2&&steps.value<=100&&mass.value.every(x=>x>=1&&x<=300))
const spectrum=computed(()=>({...result.value,unit:unit.value,scale:units[unit.value]}))
const special=computed(()=>result.value.dispersion.filter(x=>x.label))
function clear(){result.value=null}
function restore(){
  mass.value=[...data.value.mass];nac.value=true;clear()
}
function reset(){material.value='Si';steps.value=32;unit.value='THz';restore()}
function calculate(){
  if(!valid.value)return
  const dispersion=phonons(material.value,mass.value,nac.value,steps.value)
  result.value={p:{material:material.value,a:data.value.a,xc:'PBEsol'},dispersion}
  kind.value='phonon'
}
function csv(){
  const {p,dispersion}=result.value
  const header=['material','a_A','m1_u','m2_u','NAC','distance_2pi_a','label','q1','q2','q3',...Array.from({length:6},(_,i)=>'nu'+(i+1)+'_'+unit.value)]
  const text=[header,...dispersion.map(x=>[p.material,p.a,...mass.value,material.value!=='Si'&&nac.value,x.distance,x.label,...x.k,...x.frequencies.map(f=>f*units[unit.value])])].map(row=>row.join(',')).join('\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}))
  a.download=material.value+'-phonon.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
defineExpose({reset})
</script>
<template>
  <div class="workbench">
    <section class="editor">
      <div class="bar"><h2>フォノン分散</h2><button class="action" @click="restore">質量と補正を戻す</button></div>
      <div class="grid">
        <label>材料・結晶構造<select v-model="material" @change="restore">
          <option value="Si">Si · diamond</option><option value="MgO">MgO · NaCl</option><option value="NaCl">NaCl · NaCl</option>
        </select></label>
        <label>対称点間の分割数<input type="number" v-model.number="steps" min="2" max="100" @input="clear"></label>
        <label v-for="(el,i) in data.symbols" :key="material+i">{{el}} ({{i+1}}) · u<input type="number" min="1" max="300" step="any" v-model.number="mass[i]" @input="clear"></label>
        <label v-if="material!=='Si'">LO–TO 分裂<select v-model="nac" @change="clear"><option :value="true">ON · Wang</option><option :value="false">OFF</option></select></label>
        <label>周波数の単位<select v-model="unit"><option v-for="(_,u) in units" :key="u">{{u}}</option></select></label>
      </div>
      <p class="hint">基本胞の各原子の質量を u 単位で指定します。Si の同位体を比較するときは両方の値を変更してください。</p>
      <p v-if="!valid" class="problem">分割数は 2〜100 の整数、質量は 1〜300 u で指定してください。</p>
      <button class="action run" :disabled="!valid" @click="calculate">計算開始</button>
    </section>
    <section class="answers">
      <div class="bar"><h2>力定数と参照構造</h2></div>
      <dl><div><dt>PhononDB · PBEsol</dt><dd>{{material}}</dd></div>
        <div><dt>格子定数 a (Å)</dt><dd>{{data.a.toFixed(5)}}</dd></div>
        <div><dt>スーパーセル</dt><dd>2 × 2 × 2 · 64</dd></div>
        <div><dt>q</dt><dd>Γ–X–W–K–Γ–L</dd></div>
      </dl>
      <p class="hint">Si・MgO・NaCl の公開された変位と各原子に働く力のデータから求めた力定数を使用します。このモードでは参照構造を固定し、各波数で動力学行列を対角化します。電子状態モードの格子定数や汎関数は引き継ぎません。</p>
      <a :href="data.source" target="_blank" rel="noopener">PhononDB · {{material}} ↗</a>
    </section>
  </div>
  <section v-if="result" class="results">
    <div class="bar"><h2>計算結果</h2><span>{{material}} · {{5*steps+1}} q</span></div>
    <div class="choices">
      <button class="action" :aria-pressed="kind==='phonon'" @click="kind='phonon'">フォノン分散</button>
      <button class="action" :aria-pressed="kind==='structure'" @click="kind='structure'">原子構造</button>
    </div>
    <Plot v-if="kind==='phonon'" ref="figure" kind="phonon" :r="spectrum" :title="material+' · '+(en?'Phonons':'フォノン分散')"/>
    <Structure v-else ref="figure" :p="result.p"/>
    <p v-if="kind==='phonon'" class="hint">各波数で低い順に6本を表示します。青は下位3本、橙は上位3本です。負の値は虚振動数を示します。</p>
    <div class="scroll"><table>
      <caption>ν ({{unit}})</caption>
      <thead><tr><th>q</th><th v-for="i in 6" :key="i">ν{{i}}</th></tr></thead>
      <tbody><tr v-for="x in special" :key="x.distance"><th>{{x.label}}</th><td v-for="(f,i) in x.frequencies" :key="i">{{(f*units[unit]).toFixed(3)}}</td></tr></tbody>
    </table></div>
    <div class="choices">
      <button class="action" @click="figure.save()">表示図 PNG</button>
      <button class="action" @click="csv">フォノン CSV</button>
    </div>
  </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
label select,label input{margin-top:4px}
.run,.choices{margin:16px 0}
.run{width:100%;padding:10px;font-size:15px}
.run,.action[aria-pressed=true]{background:var(--accent);color:var(--vp-c-bg)}
a{display:inline-block;margin-top:10px;color:var(--accent)}
.results{margin-top:20px;border:1px solid var(--line);border-radius:14px;padding:clamp(10px,2vw,24px)}
.choices{display:flex;gap:8px;flex-wrap:wrap}
.scroll{overflow:auto}
table{width:100%;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:14px}
caption{text-align:left;font-weight:600}
td,th{padding:8px;border-bottom:1px solid var(--line)}
@media(max-width:560px){
 table{font-size:clamp(10px,3.05vw,13px);letter-spacing:-.02em}
 td,th{padding:6px 2px}
}
</style>
