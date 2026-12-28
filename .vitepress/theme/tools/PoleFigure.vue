<script setup>
import { computed, ref, watch } from 'vue'
import DatabasePage from './DatabasePage.vue'
import { csv, evaluate } from './analysis.mjs'
import { standard, systems, systemOf, independent, parameters, presets, example, indices, poleFigure, radius } from './poles.mjs'

const form=ref(example())
const sys=computed({get:()=>systemOf(form.value.group),set:changeSystem})
const groups=computed(()=>standard.filter(g=>systemOf(g.n)===sys.value))
const cell=computed(()=>parameters(form.value.group,form.value.cell))
const axes=['a','b','c','α','β','γ']
const result=computed(()=>evaluate(()=>poleFigure(form.value)))
const hover=ref(null)
watch(result,()=>{ hover.value=null })

function changeSystem(next) {
  const state=form.value
  const wasHex=[4,5].includes(sys.value)
  state.cell=cell.value.slice()
  state.group=[2,14,62,136,166,194,225][next]
  if (wasHex && ![4,5].includes(next)) {
    const three=(text,kind)=>{
      try { return indices(text,kind,true).join(' ') } catch { return text }
    }
    state.normal=three(state.normal,'plane')
    state.axis=three(state.axis,'direction')
    state.targets.forEach(t=>{ t.text=three(t.text,t.kind) })
  }
}
const degrees=value=>value==null?'—':Number(value.toFixed(2))+'°'
const describe=p=>p.id+' '+p.label+(p.flipped?'（反転）':'')+'　χ '+degrees(p.chi)+'　φ '+degrees(p.phi)
function exportPoles() {
  csv('pole-figure',[
    ['set','type','index1','index2','index3','selected','antipode','chi_deg','phi_deg','x','y','d_A','projection'],
    ...result.value.sets.flatMap(s=>s.points.map(p=>[s.id,s.kind,...p.index,Number(p===s.selected),
      Number(p.flipped),p.chi,p.phi,p.x,p.y,s.d,form.value.equalArea?'equal-area':'stereographic']))
  ])
}
</script>

<template>
  <DatabasePage @reset="form=example(); hover=null">
    <div class="workbench poles">
      <section class="editor">
        <div class="bar">
          <h2>結晶と試料の向き</h2>
        </div>
        <div class="group">
          <button v-for="(item,i) in presets" :key="item.name" class="chip" @click="form=example(i)">{{ item.name }}</button>
        </div>
        <div class="fields">
          <label>結晶系
            <select v-model="sys">
              <option v-for="(s,i) in systems" :key="s" :value="i">{{ s }}</option>
            </select>
          </label>
          <label>空間群
            <select v-model="form.group">
              <option v-for="g in groups" :key="g.n" :value="g.n">{{ g.n }}　{{ g.hm }}</option>
            </select>
          </label>
        </div>
        <div class="lengths">
          <label v-for="i in independent[sys]" :key="i">{{ axes[i] }} {{ i<3?'(Å)':'(°)' }}
            <input v-model="form.cell[i]" type="number" step="any" min="0">
          </label>
        </div>
        <p class="hint">{{ sys===6?'a = b = c、α = β = γ = 90°':sys>=4?'六方軸　a = b、α = β = 90°、γ = 120°':sys===3?'a = b、α = β = γ = 90°':sys===2?'α = β = γ = 90°':sys===1?'b 軸を独立軸とし、α = γ = 90°':'格子長と格子角をすべて指定します。' }}</p>
        <div class="fields">
          <label>試料面 (h k l)<input v-model="form.normal" data-share-text spellcheck="false"></label>
          <label>基準方向 [u v w]<input v-model="form.axis" data-share-text spellcheck="false"></label>
        </div>
        <p class="hint">各指数を空白で区切ります。{{ sys===4||sys===5?'4指数も入力できます。':'' }}回転前の図では基準方向の面内成分が右を向きます。</p>
<details class="tool-fold settings" data-fold-settings><summary>試料の面内回転<small>{{form.rotation}}°</small></summary>
        <label class="turn">面内回転 (°)
          <input v-model.number="form.rotation" type="range" min="-360" max="360" aria-label="面内回転スライダー">
          <input v-model="form.rotation" type="number" min="-360" max="360" step="any" aria-label="面内回転角">
        </label>
</details>



        <h3>比較する面・方向</h3>
        <div v-for="(t,i) in form.targets" :key="i" class="target">
          <b :class="i?'B':'A'">{{ i?'◆ B':'● A' }}</b>
          <select v-model="t.kind" :aria-label="(i?'B':'A')+' の種類'">
            <option value="plane">面 (h k l)</option><option value="direction">方向 [u v w]</option>
          </select>
          <input v-model="t.text" data-share-text :aria-label="(i?'B':'A')+' の指数'" spellcheck="false">
        </div>
        <label class="check"><input v-model="form.family" type="checkbox">対称操作で等価な極も表示する</label>
      </section>

      <section class="answers">
        <div class="bar">
          <h2>極点図</h2>
          <button data-bs-export class="action" :disabled="!!result.error" @click="exportPoles">CSV 保存</button>
        </div>
        <div class="switch" role="group" aria-label="投影法" data-share-switch>
          <button v-for="(label,i) in ['ステレオ投影','等積投影']" :key="label"
            :aria-pressed="form.equalArea===!!i" @click="form.equalArea=!!i">{{ label }}</button>
        </div>
        <p v-if="result.error" class="problem" role="alert">{{ result.error }}</p>
        <template v-else>
          <figure>
            <svg viewBox="-170 -164 340 328" role="img" aria-label="試料面の法線を中心とした上半球の極点図。丸印が A、ひし形が B">
              <circle r="132" fill="var(--vp-c-bg)" stroke="var(--muted)" />
              <g fill="none" stroke="var(--vp-c-border)" stroke-dasharray="3 3">
                <path v-for="i in 6" :key="i" d="M -132 0 H 132" :transform="'rotate('+i*30+')'" />
                <circle v-for="a in [30,60]" :key="a" :r="132*radius(a,form.equalArea)" />
              </g>
              <g text-anchor="middle" fill="currentColor">
                <text x="156" y="5">+X</text><text x="-156" y="5">−X</text>
                <text y="-148">+Y</text><text y="158">−Y</text>
              </g>
              <g v-for="s in result.sets" :key="s.id" :class="s.id" @mouseleave="hover=null">
                <g v-for="p in s.points" :key="p.label" :transform="'translate('+132*p.x+' '+(-132*p.y)+')'"
                  @mouseenter="hover=p" @click="hover=p">
                  <title>{{ describe(p) }}</title>
                  <circle v-if="s.id==='A'" r="6" fill="none" stroke="currentColor" stroke-width="2.5" />
                  <path v-else d="M0 -5 5 0 0 5 -5 0Z" fill="currentColor" />
                  <circle r="10" fill="transparent" :stroke="p===s.selected?'currentColor':'none'" stroke-width="1.4" />
                </g>
              </g>
            </svg>
            <figcaption>{{ hover?describe(hover):'中心は試料面の法線。内側から χ = 30°、60°、90°。' }}</figcaption>
          </figure>
          <div class="angle" aria-live="polite">{{ result.name }} <strong>{{ degrees(result.angle) }}</strong></div>
          <div v-for="s in result.sets" :key="s.id" class="readout">
            <b :class="s.id">{{ s.id==='A'?'○ A':'◆ B' }} {{ s.selected.label }}</b>
            <span>χ {{ degrees(s.selected.chi) }}　φ {{ degrees(s.selected.phi) }}</span>
            <small>{{ s.points.length }} 点{{ s.selected.flipped?'　反転表示':'' }}</small>
            <small v-if="s.d!==null">d = {{ Number(s.d.toPrecision(5)) }} Å</small>
          </div>
          <p v-if="result.projected" class="hint">基準方向を試料面に正射影して X 軸を決めました。</p>
          <p class="hint">外輪を付けた2点が入力した指数です。各点にカーソルを合わせるかタップすると角度を確認できます。</p>
        </template>
      </section>
    </div>
    <template #notes><slot /></template>
  </DatabasePage>
</template>

<style scoped src="./tools.css"></style>
<style scoped src="./database.css"></style>
<style scoped>
.A {color:var(--accent)}
.B {color:#a34605}
:global(.dark .poles .B) {color:#ffb266}
.group {margin-bottom:16px}
.fields,.lengths,.target,.turn {display:grid;gap:10px;align-items:center;margin-top:10px}
.fields {grid-template-columns:repeat(2,minmax(0,1fr))}
.lengths {grid-template-columns:repeat(3,minmax(0,1fr))}
.target {grid-template-columns:auto minmax(112px,38%) minmax(0,1fr); font-size:14px}
.turn {grid-template-columns:auto 1fr 82px}
input[type=range] {padding:0;accent-color:var(--accent)}
.check {display:flex;align-items:center;gap:8px;margin-top:14px}
input[type=checkbox] {height:18px;width:18px;accent-color:var(--accent)}
h3 {font-weight:600;margin-top:14px}
.hint {margin-top:5px}
figure {margin:0;text-align:center}
svg {display:block;width:100%;max-width:382px;margin:auto;font-size:14px;font-weight:600}
figcaption {color:var(--muted);font-size:13px;min-height:2em;overflow-wrap:anywhere}
.switch {margin-bottom:6px}
.angle,.readout {display:flex;align-items:center;justify-content:space-between;gap:4px 10px;flex-wrap:wrap;padding:9px 0}
.angle strong {font-size:26px;color:var(--accent)}
.readout {border-top:1px solid var(--line);font-variant-numeric:tabular-nums;font-size:14px}
.readout small {color:var(--muted);font-size:13px}
.readout small:first-of-type {margin-right:auto}
@media(max-width:920px) {
  .workbench {grid-template-columns:1fr}
  .answers {border-left:none;border-top:1px solid var(--line)}
  .fields,.lengths,.target {gap:6px}
  input {padding:0 6px}
}
</style>
