<script setup>
import { computed,ref } from 'vue'
import LabPanel from './LabPanel.vue'
import { evaluate,csv } from './analysis.mjs'
import { examples,parameters,equilibrium,diagram,labels,eutectic } from './phase.mjs'

const id=ref('agcu')
const v=ref({...examples.agcu})
function select(key){id.value=key;v.value={...examples[key]}}
const p=computed(()=>evaluate(()=>parameters(id.value,v.value)))
const r=computed(()=>evaluate(()=>{
  if(p.value.error)throw Error(p.value.error)
  const state=equilibrium(p.value,v.value.t,v.value.x)
  const label=state.type==='SLS'?'共晶（三相）':labels[state.type]
  return {...state,label,rows:[['平衡相',label,Number(v.value.t.toFixed(2))+' K']]}
}))
const X=x=>44+3.1*x
const Y=t=>242-224*(t-p.value.low)/(p.value.high-p.value.low)
const yTicks=computed(()=>Array.from({length:7},(_,i)=>p.value.low+i*(p.value.high-p.value.low)/6))
const blocks=computed(()=>p.value.error?[]:diagram(p.value))
const shapes=computed(()=>blocks.value.flatMap(({bottom,rows})=>rows[0].map(({type},i)=>{
  const edge=side=>{
    const point=(t,x)=>X(x).toFixed(2)+','+Y(t).toFixed(2)
    const series=rows.map((row,k)=>point(bottom+5*k+2.5,row[i][side].x))
    return [point(bottom,rows[0][i][side].x),...series,point(bottom+5*rows.length,rows.at(-1)[i][side].x)]
  }
  const left=edge('left'),right=edge('right')
  return {type,points:[...left,...right.slice().reverse()].join(' '),boundary:right.join(' '),last:i===rows[0].length-1}
})))
function pick(e){
  const svg=e.currentTarget
  const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
  if(x<43||x>355||y<17||y>243)return
  const q=p.value
  v.value.x=Math.min(100,Math.max(0,Math.round((x-44)/3.1*10)/10))
  v.value.t=Math.max(q.low,Math.min(q.high,Math.round(q.low+(242-y)/224*(q.high-q.low))))
}
function download(){
  const b=v.value.b
  const data=[['T (K)','left phase',b+' left (at.%)','right phase',b+' right (at.%)']]
  for(const {bottom,rows} of blocks.value)rows.forEach((row,i)=>{
    for(const {left,right} of row)data.push([bottom+5*i+2.5,left.phase,left.x,right.phase,right.x])
  })
  csv('phase-'+id.value,data)
}
const fields=[['ta','A の融点（K）'],['tb','B の融点（K）'],['ha','A の融解熱'],['hb','B の融解熱'],['solid','固相 Ω（0～80）'],['liquid','液相 Ω（−80～0）']]
</script>

<template>
  <LabPanel label="合金系と観察点" :result="r" @reset="select('agcu')">
    <template #input>
      <label>熱力学モデル<select :value="id" @change="select($event.target.value)">
        <option v-for="(item,key) in examples" :key="key" :value="key">{{ item.name }}</option>
      </select></label>
      <div class="fields">
        <label>{{ v.b }} 組成（at.%）<input type="number" min="0" max="100" step="any" v-model="v.x"></label>
        <label>温度（K）<input type="number" step="any" :min="v.low" :max="v.high" v-model="v.t"></label>
        <input aria-label="組成を調整" type="range" min="0" max="100" step="0.1" v-model.number="v.x">
        <input aria-label="温度を調整" type="range" :min="v.low" :max="v.high" v-model.number="v.t">
      </div>
      <template v-if="id==='agcu'">
        <h3 class="sub">共晶温度の前後を比べる</h3>
        <div class="bar">
          <button class="action" @click="v.t=+eutectic.t.toFixed(6);v.x=eutectic.liquid">共晶点</button>
          <button v-for="t in [1050,1060,1150]" :key="t" class="action" @click="v.t=t">{{ t }} K</button>
        </div>
        <p class="hint">Ag が左端、Cu が右端です。Cu 25 at.% のまま 1050 K から 1060 K に上げると、Cu に富む固相が消え、液相が現れます。</p>
        <p class="hint">対象は面心立方の固溶体と液相です。文献の評価式から共晶温度は約 1056 K、共晶液相は Cu 約 41.5 at.% となります。</p>
      </template>
      <template v-else>
        <h3 class="sub">仮想 A–B 系のパラメーター</h3>
        <div class="fields">
          <label v-for="[key,text] in fields" :key="key">{{ text }}<input type="number" v-model="v[key]" step="any"></label>
        </div>
        <p class="hint">融点は 400～2000 K、融解熱は 1～100 kJ/mol、相互作用 Ω の単位は kJ/mol です。初期の型名は変更後の相図を保証しません。</p>
      </template>
      <p class="hint">状態図を押して組成と温度を指定できます。二相域では水平線の両端が各相の組成、丸印が合金全体の組成です。</p>
    </template>
    <template #actions><button data-bs-export class="action" @click="download">状態図 CSV</button></template>
    <template #output>
      <figure class="diagram">
        <svg viewBox="0 -15 372 312" @click="pick" role="img" :aria-label="v.name+'の温度・組成状態図。'+v.t+' K、'+v.b+' '+v.x+' at.%で'+r.label">
          <text x="4" y="0">温度（K）</text>
          <g v-for="(s,i) in shapes" :key="i">
            <polygon :points="s.points" :class="s.type" shape-rendering="crispEdges"/>
            <polyline v-if="!s.last" :points="s.boundary" fill="none" stroke="currentColor" stroke-width="0.9"/>
          </g>
          <line v-if="id==='agcu'" :x1="X(eutectic.left)" :x2="X(eutectic.right)" :y1="Y(eutectic.t)" :y2="Y(eutectic.t)" stroke="currentColor"/>
          <g v-for="t in yTicks" :key="t">
            <path :d="'M44 '+Y(t)+'h310'" stroke="currentColor" stroke-opacity=".23"/>
            <text x="37" :y="Y(t)+4" text-anchor="end">{{ t }}</text>
          </g>
          <g v-for="x in [0,20,40,60,80,100]" :key="x">
            <path :d="'M'+X(x)+' 18v224'" stroke="currentColor" stroke-opacity=".17"/>
            <text :x="X(x)" y="261" text-anchor="middle">{{ x }}</text>
          </g>
          <rect x="44" y="18" width="310" height="224" fill="none" stroke="currentColor"/>
          <text x="199" y="285" text-anchor="middle">{{ v.b }} 組成（at.%）</text>
          <path :d="'M44 '+Y(v.t)+'H354M'+X(v.x)+' 18V242'" stroke="currentColor" stroke-dasharray="4 4"/>
          <g v-if="r.phases.length>1" stroke="currentColor" stroke-width="2" fill="var(--vp-c-bg)">
            <line :x1="X(r.phases[0].x)" :x2="X(r.phases.at(-1).x)" :y1="Y(v.t)" :y2="Y(v.t)"/>
            <rect v-for="(s,i) in r.phases" :key="i" :x="X(s.x)-3" :y="Y(v.t)-3" width="6" height="6"/>
          </g>
          <circle :cx="X(v.x)" :cy="Y(v.t)" r="5" fill="currentColor" stroke="var(--vp-c-bg)" stroke-width="2"/>
        </svg>
        <figcaption><span v-for="(label,key) in labels" :key="key"><i :class="key"></i>{{ label }}</span></figcaption>
      </figure>
      <table><thead><tr><th>相</th><th>{{ v.b }}（at.%）</th><th>モル分率（%）</th></tr></thead>
        <tbody><tr v-for="(s,i) in r.phases" :key="i">
          <td>{{ labels[s.phase] }}{{ s.phase==='S'&&(r.type==='SS'||r.type==='SLS')?(i?' 2':' 1'):'' }}</td>
          <td>{{ s.x }}</td><td>{{ s.f===null?'不定':Number((100*s.f).toFixed(2)) }}</td>
        </tr></tbody>
      </table>
      <p v-if="r.phases[0].f===null" class="hint">この温度・組成だけでは各相の量は決まりません。温度を少し上下させて比較してください。</p>
      <p class="hint">図は 5 K 刻み、表は指定温度で再計算します。相境界の組成刻みは 0.05 at.% です。</p>
    </template>
    <slot/>
  </LabPanel>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.fields {margin-top:12px}
.fields input[type=range] {padding:0;height:24px;accent-color:var(--accent);cursor:pointer;margin:0}
.diagram {margin:0 0 16px}
svg {width:100%;cursor:crosshair;display:block}
text {fill:currentColor;font-size:14px;font-variant-numeric:tabular-nums}
.L {--ink:#ea963c}
.S {--ink:#557bda}
.SS {--ink:#2aa997}
.SL {--ink:#ad77d6}
polygon,i {fill:color-mix(in srgb,var(--ink) 54%,var(--vp-c-bg));background:color-mix(in srgb,var(--ink) 54%,var(--vp-c-bg))}
figcaption {display:flex;gap:5px 13px;flex-wrap:wrap;justify-content:center;font-size:13px}
figcaption span {display:flex;align-items:center;gap:5px}
@media(max-width:420px){
  text {font-size:15px}
  figcaption {display:grid;grid-template-columns:repeat(2,max-content);column-gap:24px}
}
i {width:12px;height:12px;border-radius:2px;border:1px solid var(--ink)}
</style>
