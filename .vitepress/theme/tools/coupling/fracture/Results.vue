<script setup>
import {ref,computed} from 'vue'
import {metrics} from './fields.mjs'
import {fmt} from '../front/labels.mjs'
import {output} from './output.mjs'
import Plot from '../front/Plot.vue'
import LoadCurve from './LoadCurve.vue'
import Field from './Field.vue'
import Particles from './Particles.vue'
import Electronic from './Electronic.vue'
const props=defineProps({p:Object,grid:Object,bank:Object,row:Object,rows:Array,direct:Object,busy:Boolean})
const emit=defineEmits(['pick','sample'])
const p=props.p,d=p.kind==='dft',ml=p.method==='nep'
const s=computed(()=>props.row.stats),f=computed(()=>props.row.fields)
const locked=ref(-1),probe=computed(()=>locked.value<0?s.value.tip:locked.value)
const wide=ref(0),flip=i=>wide.value=wide.value===i?0:i
const branch=ref('d')
const table=computed(()=>Object.values(props.bank).slice(0,d?s.value.points:s.value.calls))
const curve=computed(()=>{
 const path=branch.value,v=table.value.filter(t=>t.key==='h0'||t.key.startsWith(path)).sort((a,b)=>Number(a.key.slice(1))-Number(b.key.slice(1)))
 const x=v.map(t=>Number(t.key.slice(1))*p.h*100),y=v.map(t=>1000*(t.energy-props.bank.h0.energy))
 return {x,y,points:x.map((a,i)=>[a,y[i]]),selected:Math.max(0,Math.min(x.length-1,(x.length-1)/2+Math.round(f.value[path==='h'?'b':path][probe.value]/(100*p.h))))}
})
const groups=d?[
 ['結晶弾性',['K','c11','c12','c44','young','anisotropy']],
 ['試験片の応答',['nominal','peak','maxSlip','concentration','energy','work']],
 ['収束とエネルギー収支',['points','calls','iter','res','defect']]
]:[
 ['き裂進展',['reaction','crack','advance','active','maxGap','maxT','first']],
 ['単位幅のエネルギー収支',['work','bulk','stored','diss','defect']],
 ['結合力と収束',['strength','separation','calls','iter','res','forceError']]
]
const options=groups.flatMap(v=>v[1]),selected=ref(d?['nominal','peak']:['reaction','crack'])
const axis=computed(()=>props.rows.map(r=>d?r.stats.load:r.stats.step))
const metric=(s,k)=>k==='concentration'&&!s.nominal?NaN:s[k]
const data=k=>props.rows.map(r=>metric(r.stats,k))
const files={history:'全ステップ履歴 CSV',field:'要素場 CSV',cells:'微視計算 CSV',...d?{}:{joint:'界面履歴分布 CSV'},archive:'再生用データ一式'}
const kind=ref('history'),saving=ref(false),error=ref(false)
async function download(){
 saving.value=true;error.value=false
 try{await output(kind.value,props)}catch{error.value=true}finally{saving.value=false}
}
const last=computed(()=>table.value.at(-1))
const local=computed(()=>d?null:props.row.joint)
const part=computed(()=>['hydro','ortho','shear'].map(k=>f.value[k][probe.value]))
const slip=computed(()=>{const v=f.value.rss;return v.indexOf(Math.max(...v))})
</script>
<template>
<div class="pairing">
 <Field v-show="wide!==2" :class="{wide:wide===1}" v-bind="{p,grid,row,rows,probe}" :auto="locked<0" @select="locked=$event" @expand="flip(1)" @pick="emit('pick',$event)"/>
 <Electronic v-if="d&&!ml" v-show="wide!==1" :class="{wide:wide===2}" v-bind="{p,bank,row,direct,probe,busy}" @sample="emit('sample',$event)" @expand="flip(2)"/>
 <Particles v-else-if="!d" v-show="wide!==1" :class="{wide:wide===2}" v-bind="{p,bank,row,probe}" @expand="flip(2)"/>
 <section class="panel" v-else v-show="wide!==1" :class="{wide:wide===2}">
   <header><strong>NEP89</strong><h2>結晶の変形エネルギー</h2><button @click="flip(2)">⤢</button></header>
   <p>機械学習ポテンシャルで周期結晶のエネルギーを評価します。電子密度の解析には DFT を選択してください。</p>
   <div class="tools"><select v-model="branch"><option value="h">η</option><option value="d">d</option><option value="s">t</option></select></div>
   <Plot v-bind="curve" title="ΔU" axis="ε (%)" unit="meV/cell"/>
   <Plot :x="curve.x" :y="curve.x.map(x=>bank[x?branch+Math.round(x/(p.h*100)):'h0'].pressure)" :selected="curve.selected" :title="'ビリアル圧力'" axis="ε (%)" unit="GPa" color="#0f9996"/>
 </section>
</div>
<section class="analysis">
 <div class="bar"><h2>{{d?'局所変形とエネルギー分解':'界面の損傷と力の伝達'}}</h2>
  <div class="row"><select v-model="kind" aria-label="CSV"><option v-for="(label,k) in files" :key="k" :value="k">{{label}}</option></select>
   <button class="save" @click="download" :disabled="saving">保存 ↓</button></div>
 </div>
 <p v-if="error" role="alert">保存に失敗しました。</p>
 <template v-if="d">
  <div class="row">
   <button @click="locked=-1">最大応力点 · △ {{s.tip+1}}</button>
   <button @click="locked=slip">最大分解せん断応力 · △ {{slip+1}}</button>
   <span>△ {{probe+1}} · σᵥ {{fmt(f.vm[probe])}} GPa · τᵣ {{fmt(f.rss[probe])}} GPa</span>
  </div>
  <div class="stack"><i v-for="(v,i) in part" :key="i" :style="{flex:v,background:['#6756d9','#079587','#df812b'][i]}"></i></div>
  <div class="row"><span v-for="(v,i) in part" :key="i"><b :style="{color:['#6756d9','#079587','#df812b'][i]}">{{['体積変形','偏差垂直ひずみ','結晶軸せん断'][i]}}</b> {{fmt(v)}}</span> · {{fmt(f.energy[probe])}} MJ/m³</div>
  <p><span>{111}⟨110⟩</span> · <span>12 すべり系で分解せん断応力の絶対値を求め、最大値を表示します。すべりの候補位置を示す指標で、転位の発生や降伏は計算していません。</span></p>
 </template>
 <template v-else>
  <p>x = {{fmt((p.columns+1-local.opening.length+probe)*p.length/p.columns)}} nm · δ = {{fmt(local.opening[probe])}} Å · δₘₐₓ = {{fmt(local.maximum[probe])}} Å · T = {{fmt(local.traction[probe])}} GPa · D = {{fmt(local.damage[probe])}} · Γ = {{fmt(local.loss[probe])}} J/m²</p>
  <p>MD は全界面で共有する単調開口経路です。各節点は最大開口履歴を保持し、除荷時には割線に沿って戻ります。選択点で実時間の原子軌道を再現するものではありません。</p>
  <p v-if="s.step"><b>直前の増分</b> · Δa = {{fmt(s.crack-rows[s.step-1].stats.crack)}} nm · ΔF/B = {{fmt(s.reaction-rows[s.step-1].stats.reaction)}} N/m · ΔΓ/B = {{fmt(s.diss-rows[s.step-1].stats.diss)}} nJ/m</p>
  <p v-if="last.traction===0&&last.connected" class="problem">結合力がゼロでも原子の近接経路が残っています。反力の揺らぎと接続判定距離を確認してください。</p>
 </template>
 <div class="pairing">
  <div v-for="(k,i) in selected" :key="i"><select v-model="selected[i]" :aria-label="metrics[k][0]"><option v-for="v in options" :value="v" :key="v">{{metrics[v][0]}}</option></select>
  <Plot :x="axis" :y="data(k)" :axis="d?'ε (%)':'Step'" :title="metrics[k][0]" :unit="metrics[k][1]" :selected="s.step" :color="i?'#0f9996':''" @pick="emit('pick',$event)"/></div>
 </div>
 <div v-if="d&&!ml" class="pairing">
   <div><select v-model="branch" id="path"><option value="h">等方伸縮 η</option><option value="d">直交伸縮 d</option><option value="s">せん断成分 t</option></select>
   <Plot v-bind="curve" title="ΔF" unit="meV/cell" axis="ε (%)"/></div>
   <div><Plot :x="axis" :y="rows.map(r=>r.fields.rss[probe])" :selected="s.step" axis="ε (%)" :title="'選択要素の分解せん断応力'" unit="GPa" color="#0f9996" @pick="emit('pick',$event)"/></div>
 </div>
 <div v-if="!d" class="pairing">
  <LoadCurve :rows="rows" :index="s.step" @pick="emit('pick',$event)"/>
  <Plot :x="table.map(r=>r.delta)" :y="table.map(r=>r.bridges)" :selected="Math.min(table.length-1,Math.round(local.maximum[probe]/p.bin))" axis="δ (Å)" :title="'上下由来の近接対数'" unit="pairs" color="#0f9996"/>
 </div>
 <div class="metrics"><section v-for="[title,items] in groups" :key="title"><h3>{{title}}</h3>
  <dl><div v-for="k in items" :key="k"><dt>{{metrics[k][0]}}</dt><dd>{{fmt(metric(s,k))}} <small>{{metrics[k][1]}}</small></dd></div></dl>
 </section></div>
 <p v-if="!d">収支差は外部仕事から梁・界面の蓄積と界面散逸を引いた値です。不安定なき裂進展で解放されたエネルギーや離散化誤差を含みます。</p>
 <details class="trace"><summary>微視計算の標本と収束</summary>
  <div style="overflow:auto"><table v-if="d"><thead><tr><th>変形経路</th><th>ε (%)</th><th>{{ml?'U':'F'}} (eV)</th><th>V (Å³)</th><th>{{ml?'N':'SCF'}}</th><th>{{ml?'P (GPa)':'Δρ'}}</th></tr></thead>
   <tbody><tr v-for="a in table" :key="a.key"><td>{{a.key[0]}}</td><td>{{fmt(Number(a.key.slice(1))*p.h*100)}}</td><td>{{a.energy.toFixed(7)}}</td><td>{{fmt(a.volume)}}</td><td>{{a.it??a.atoms}}</td><td>{{fmt(a.res??a.pressure)}}</td></tr></tbody></table>
   <table v-else><thead><tr><th>δ (Å)</th><th>MD (GPa)</th><th>SD (GPa)</th><th>FEM (GPa)</th><th>W (J/m²)</th><th>ΔU/A (J/m²)</th><th>接続</th></tr></thead>
    <tbody><tr v-for="a in table" :key="a.k"><td v-for="k in ['delta','net','scatter','traction','work','surface','connected']" :key="k">{{fmt(a[k])}}</td></tr></tbody></table>
  </div>
 </details>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped src="./panel.css"></style>
<style scoped>
.wide{grid-column:1/-1;width:100%;max-width:900px;margin:auto}
.stack{margin:16px 0 8px;height:11px;border-radius:8px;overflow:hidden;display:flex;background:var(--vp-c-bg-soft)}
.pairing>div{min-width:0}
.analysis .row{font-size:14px}
</style>