<script setup>
import { computed, ref } from 'vue'
import DatabasePage from './DatabasePage.vue'
import { csv, evaluate } from './analysis.mjs'
import { range, quantum, coupling, xmcd } from './clebsch.mjs'

const examples=[
  {name:'一重項',j1:0.5,m1:0.5,j2:0.5,m2:-0.5,J:0,M:0},
  {name:'三重項',j1:0.5,m1:0.5,j2:0.5,m2:-0.5,J:1,M:0},
  {name:'2p₁/₂',j1:1,m1:0,j2:0.5,m2:0.5,J:0.5,M:0.5},
  {name:'2p₃/₂',j1:1,m1:0,j2:0.5,m2:0.5,J:1.5,M:0.5}
]
const general=ref(false)
const state=ref({...examples[0]})
const initial=()=>({j:1.5,q:1,up:1,down:1})
const beam=ref(initial())
const data=computed(()=>general.value?coupling(state.value):evaluate(()=>xmcd(beam.value)))
const result=computed(()=>data.value.selected)
const total=computed(()=>range(Math.abs(state.value.j1-state.value.j2),state.value.j1+state.value.j2))
const numbers=range(0,20).map(i=>i/2)
const pairs=[['j1','m1','j₁','m₁'],['j2','m2','j₂','m₂'],['J','M','J','M']]
function adapt(j,m) {
  const s=state.value
  if (j!=='J' && !range(-s[j],s[j]).includes(s[m])) s[m]=s[j]
  if (!total.value.includes(s.J)) s.J=total.value.at(-1)
  const sum=s.m1+s.m2
  s.M=Math.max(-s.J,Math.min(s.J,sum))
}
const fmt=(x,places=5)=>Number(x.toPrecision(places))
const edge=j=>j===1.5?'L₃':'L₂'
const sign=n=>n>0?'+'+n:String(n)
function save() {
  const lines=general.value
    ? [['j1','m1','j2','m2','J','M','CG','CG_squared'],...data.value.rows.map(r=>
        [state.value.j1,state.value.m1,state.value.j2,state.value.m2,r.j,r.m,r.value,r.square])]
    : [['j','q','up_holes','down_holes','mj','ml','ms','md','C_p','C_d','angular_weight','intensity'],
        ...result.value.rows.map(r=>[beam.value.j,beam.value.q,beam.value.up,beam.value.down,
          r.mj,r.ml,r.ms,r.md,r.core,r.dipole,r.weight,r.intensity])]
  csv(general.value?'cg-coefficients':'xmcd-transitions',lines)
}
</script>

<template>
  <DatabasePage @reset="general=false; state={...examples[0]}; beam=initial()">
    <section class="panel cg">
      <div class="switch" role="group" aria-label="計算の種類" data-share-switch>
        <button :aria-pressed="!general" @click="general=false">XMCD と偏光</button>
        <button :aria-pressed="general" @click="general=true">角運動量の合成</button>
      </div>
      <div class="layout">
        <div>
          <div class="bar">
            <h2>{{ general?'量子数の設定':'2p → 3d の遷移' }}</h2>
          </div>
          <template v-if="general">
            <div class="group">
              <button v-for="s in examples" :key="s.name" class="chip" @click="state={...s}">{{ s.name }}</button>
            </div>
            <div v-for="[j,m,label,projection] in pairs" :key="j" class="fields">
              <label>{{ label }}
                <select v-model="state[j]" @change="adapt(j,m)">
                  <option v-for="v in j==='J'?total:numbers" :key="v" :value="v">{{ quantum(v) }}</option>
                </select>
              </label>
              <label>{{ projection }}
                <select v-model="state[m]" @change="m!=='M' && adapt(j,m)">
                  <option v-for="v in range(-state[j],state[j])" :key="v" :value="v">{{ quantum(v) }}</option>
                </select>
              </label>
            </div>
            <p class="hint">j₁ と j₂ は 0～10 の半整数または整数です。M を変えると、選択則から外れた場合も確認できます。</p>
          </template>
          <template v-else>
            <h3>吸収端</h3>
            <div class="group" role="group" aria-label="吸収端" data-share-switch>
              <button v-for="j in [1.5,0.5]" :key="j" class="chip" :aria-pressed="beam.j===j" @click="beam.j=j">{{ edge(j) }} 端　j = {{ quantum(j) }}</button>
            </div>
            <h3>偏光成分</h3>
            <div class="group" role="group" aria-label="偏光成分" data-share-switch>
              <button v-for="q in [1,-1,0]" :key="q" class="chip" :aria-pressed="beam.q===q" @click="beam.q=q">q = {{ sign(q) }}</button>
            </div>
            <p class="hint">±1 は量子化軸に沿って入射する円偏光、0 は電場が量子化軸に平行な直線偏光です。</p>
            <h3>3d の空き割合（0～1）</h3>
            <div class="fields">
              <label>↑ mₛ = +1/2<input v-model="beam.up" type="number" min="0" max="1" step="0.1"></label>
              <label>↓ mₛ = −1/2<input v-model="beam.down" type="number" min="0" max="1" step="0.1"></label>
            </div>
            <div class="group">
              <button class="action" @click="beam.up=1;beam.down=1">すべて空き</button>
              <button class="action" @click="beam.up=0.2;beam.down=0.8">スピンに偏りがある例</button>
            </div>
          </template>
        </div>
        <div class="output">
          <p v-if="data.error" role="alert" class="problem">{{ data.error }}</p>
          <template v-else-if="general">
            <h2>Clebsch–Gordan 係数</h2>
            <p class="notation">⟨{{ quantum(state.j1) }}, {{ quantum(state.m1) }} ; {{ quantum(state.j2) }}, {{ quantum(state.m2) }} | {{ quantum(state.J) }}, {{ quantum(state.M) }}⟩</p>
            <strong aria-live="polite">C = {{ fmt(result.value,9) }}</strong>
            <div class="square">|C|² = {{ result.fraction }} <small v-if="result.square>0 && result.square<1"> ≈ {{ fmt(result.square,8) }}</small></div>
            <p v-if="result.reason" class="hint">{{ result.reason }}</p>
            <p v-else class="hint">符号は Condon–Shortley の位相規約に従います。</p>
            <h3>選択則の確認</h3>
            <p>合成可能な J は {{ quantum(total[0]) }} から {{ quantum(total.at(-1)) }} まで 1 刻みです。<br>係数が 0 以外になるには M = m₁ + m₂ = {{ quantum(state.m1+state.m2) }} が必要です。</p>
          </template>
          <template v-else>
            <h2>{{ edge(beam.j) }} 端のスピン別寄与　q = {{ sign(beam.q) }}</h2>
            <strong aria-live="polite">I = {{ fmt(result.total) }}</strong>
            <div v-for="(v,i) in result.spin" :key="i" class="spin">
              <b>{{ i?'↓':'↑' }}</b>
              <div class="track"><div :style="{width:(result.total?100*v/result.total:0)+'%'}"></div></div>
              <span>{{ result.total?fmt(100*v/result.total,4)+' %':'—' }}</span>
            </div>
            <p class="hint">I は相対強度です。バーは選んだ偏光での合計に対する割合を示します。</p>
            <h3>両円偏光の比較</h3>
            <table class="comparison">
              <thead><tr><th>吸収端</th><th>I(+1)</th><th>I(−1)</th><th>差 ΔI</th></tr></thead>
              <tbody><tr v-for="row in data.edges" :key="row.edge" :class="{active:beam.j===row.edge}">
                <td>{{ edge(row.edge) }}</td><td>{{ fmt(row.plus) }}</td><td>{{ fmt(row.minus) }}</td><td>{{ sign(fmt(row.difference)) }}</td>
              </tr></tbody>
            </table>
            <p class="hint">ΔI = I(+1) − I(−1)。{{ beam.up===beam.down?'↑ と ↓ の空き割合が等しいため、両端で差がゼロになります。':'このモデルでは、L₃ 端と L₂ 端で差の符号が逆になります。' }}</p>
          </template>
        </div>
      </div>
    </section>

    <section v-if="!data.error" class="panel cg">
      <div class="bar">
        <h2>{{ general?'同じ直積状態からの合成':edge(beam.j)+' 端の遷移別内訳' }}</h2>
        <button data-bs-export class="action" @click="save">CSV 保存</button>
      </div>
      <template v-if="general">
        <p>M = m₁ + m₂ を満たす各 J の係数を示します。|C|² の合計は {{ fmt(data.rows.reduce((s,r)=>s+r.square,0)) }} です。</p>
        <table>
          <thead><tr><th>J</th><th>M</th><th>C</th><th>|C|²</th></tr></thead>
          <tbody><tr v-for="row in data.rows" :key="row.j" :class="{active:state.J===row.j && state.M===row.m}">
            <td>{{ quantum(row.j) }}</td><td>{{ quantum(row.m) }}</td><td>{{ fmt(row.value,7) }}</td><td>{{ row.fraction }}</td>
          </tr></tbody>
        </table>
      </template>
      <template v-else>
        <p>各行で mₗ が q だけ変化し、スピン mₛ は保存されます。C<sub>p</sub> は 2p の合成係数、C<sub>d</sub> は双極子遷移の係数です。</p>
        <div class="scroll" tabindex="0" role="region" aria-label="遷移別の係数と相対強度">
          <table>
            <thead><tr><th>2p mⱼ</th><th>mₛ</th><th>mₗ → m<sub>d</sub></th><th>C<sub>p</sub></th><th>C<sub>d</sub></th><th>重み</th><th>相対強度</th></tr></thead>
            <tbody><tr v-for="(r,i) in result.rows" :key="i">
              <td>{{ quantum(r.mj) }}</td><td>{{ r.ms>0?'↑':'↓' }}</td><td>{{ r.ml }} → {{ r.md }}</td>
              <td>{{ fmt(r.core) }}</td><td>{{ fmt(r.dipole) }}</td><td>{{ fmt(r.weight) }}</td><td>{{ fmt(r.intensity) }}</td>
            </tr></tbody>
          </table>
        </div>
        <p class="hint">重みは |C<sub>p</sub> C<sub>d</sub>|²、相対強度は重みに終状態の空き割合を掛けた値です。</p>
      </template>
    </section>
    <template #notes><slot /></template>
  </DatabasePage>
</template>

<style scoped src="./tools.css"></style>
<style scoped src="./database.css"></style>
<style scoped>
.layout {display:grid;grid-template-columns:minmax(300px,2fr) minmax(0,3fr);gap:20px}
.fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:8px 0}
.output {background:var(--vp-c-bg-soft);border-radius:12px;padding:20px;min-width:0;overflow-wrap:anywhere}
.output strong {display:block;margin:14px 0;color:var(--accent);font-size:clamp(22px,3vw,30px);line-height:1.4}
.output .notation,.square {font-size:18px;margin-top:22px;color:var(--vp-c-text-1)}
.spin {display:flex;align-items:center;gap:10px;font-size:15px}
.spin span {width:78px;text-align:right}
.track {flex:1;background:var(--line);border-radius:4px;overflow:hidden}
.track div {height:12px;background:var(--accent)}
.spin + .spin .track div {background:#b45715}
:global(.dark .cg .spin + .spin .track div) {background:#ffb266}
.active {background:var(--vp-c-brand-soft);font-weight:600}
.scroll {overflow-x:auto}
.scroll table {white-space:nowrap;min-width:530px}
table {margin-top:10px}
@media(max-width:860px) {
  .layout {grid-template-columns:minmax(0,1fr)}
  .output {padding:14px 10px}
  .comparison :is(td,th) {font-size:12px;padding-inline:2px}
}
</style>
