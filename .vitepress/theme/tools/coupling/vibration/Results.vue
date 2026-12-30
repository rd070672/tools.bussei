<script setup>
import {computed,ref} from 'vue'
import {section,oscillation} from './analysis.mjs'
import {save} from '../front/io.mjs'
import {pack} from './archive.mjs'
import {fmt} from '../front/labels.mjs'
import MapView from '../alloy/MapView.vue'
import Plot from '../front/Plot.vue'
import Atoms from './Atoms.vue'
const props=defineProps({p:Object,rows:Array,bank:Object,row:Object})
defineEmits(['pick'])
const {p}=props,s=computed(()=>props.row.stats),expanded=ref(0),probe=ref(10512),kind=ref(1)
const maps=['励起重み付き電子密度','電子励起による密度変化','変位による基準密度の変化']
const data=computed(()=>section(props.bank,p,s.value,kind.value))
const fields={
 q:['光学モードの相対変位','Å'],speed:['相対速度','km/s'],
 w:['電子励起の重み',''],population:['第 5 バンド以上の電子数','e/cell'],
 applied:['多原子系の射影力','eV/Å'],correction:['基準面の力補正','eV/Å'],
 excitation:['電子励起の力成分','eV/Å'],environment:['一様変位からのずれによる力','eV/Å'],
 dft:['DFT の復元力','eV/Å'],force:['合成した射影力','eV/Å'],
 stiff:['局所曲率','eV/Å²'],frequency:['符号付き曲率振動数','THz'],
 thermal:['集団運動を除く温度','K'],
 bond:['平均対距離','Å'],sigma:['対距離の標準偏差','Å'],
 energy:['有効全エネルギー','eV/cell'],coherent:['集団運動の運動エネルギー','meV/cell'],
 mode:['光学モードのエネルギー','meV/cell'],work:['励起による外部仕事','meV/cell'],
 drift:['仕事を除いた収支誤差','meV/cell'],calls:['新規 SCF 計算数',''],knots:['変位の標本数','']
}
const groups=[['電子状態と力',['population','w','applied','correction','excitation','dft','environment','force']],
 ['振動と結合',['q','speed','bond','sigma','stiff','frequency','thermal']],
 ['エネルギー収支と計算量',['energy','mode','coherent','work','drift','calls','knots']]]
const choices=ref(['q','population','excitation','mode'])
const time=computed(()=>props.rows.map(r=>r.stats.time))
const y=k=>props.rows.map(r=>r.stats[k])
const spectrum=computed(()=>oscillation(props.rows,p.dt))
const knots=computed(()=>Object.keys(props.bank).map(Number).sort((a,b)=>a-b))
const unit=ref(1)
const nearest=computed(()=>props.bank[Math.round(s.value.q/p.spacing)][unit.value])
const file=ref('history'),saving=ref(false),error=ref(false)
const files={history:'全ステップ履歴 CSV',cells:'電子状態一覧 CSV',levels:'選択セルの固有値 CSV',atoms:'原子配置と力 CSV',archive:'再生用データ一式'}
async function download(){
 saving.value=true;error.value=false
 try{
   const name='DFT-MD-'+p.material+'-'+s.value.step+'-'+file.value
   if(file.value==='archive'){
     const stream=new Blob([pack(p,props.bank,props.rows)]).stream().pipeThrough(new CompressionStream('gzip'))
     return save(name+'.dmd',await new Response(stream).blob())
   }
   let out
   if(file.value==='history'){
     const keys=Object.keys(props.rows[0].stats)
     out=[keys,...props.rows.map(r=>keys.map(k=>r.stats[k]))]
   }else if(file.value==='cells'){
     const keys=['q','smear','energy','force','excited','ne','ef','residual','it','tail']
     out=[keys,...knots.value.flatMap(k=>props.bank[k].map(c=>keys.map(v=>c[v])))]
   }else if(file.value==='levels')out=[['E_minus_mu_eV','occ','weight','band','kx','ky','kz'],...nearest.value.levels]
   else{
     const {r,v,f}=props.row.frame
     out=[['id','x_A','y_A','z_A','vx_A_fs','vy_A_fs','vz_A_fs','fx_eV_A','fy_eV_A','fz_eV_A'],...Array.from({length:r.length/3},(_,i)=>[i+1,...[r,v,f].flatMap(a=>Array.from(a.subarray(3*i,3*i+3)))])]
   }
   save(name+'.csv',out.map(a=>a.join(',')).join('\r\n'),'text/csv;charset=utf-8')
 }catch{error.value=true}finally{saving.value=false}
}
</script>
<template>
<div class="pairing">
 <MapView v-show="expanded!==2" :class="{wide:expanded===1}" electronic :values="data" :channel="kind?'delta':'rich'" :scale="1" caption="[110] →   [001] ↓   ·   (1 −1 0)" unit="e/Å³" :title="maps[kind]" :probe="probe" :step="s.step" @pick="probe=$event" @expand="expanded=expanded===1?0:1">
   <div class="tools"><select v-model="kind" id="density"><option v-for="(t,i) in maps" :key="i" :value="i">{{t}}</option></select></div>
   <div class="summary">Q = {{fmt(s.q)}} Å · w = {{fmt(s.w)}} · n₅₊ = {{fmt(s.population)}} e</div>
   <template #probe><div class="line"><span>結合中心</span> {{fmt(data[10512])}} e/Å³ <button @click="probe=10512">中心に戻る</button></div></template>
 </MapView>
 <Atoms v-show="expanded!==1" :class="{wide:expanded===2}" :p="p" :rows="rows" :row="row" @pick="$emit('pick',$event)" @expand="expanded=expanded===2?0:2"/>
</div>
<section class="analysis">
 <div class="bar"><h2>電子励起と振動応答</h2><div class="row">
  <select v-model="file" aria-label="CSV"><option v-for="(t,k) in files" :key="k" :value="k">{{t}}</option></select>
  <button class="save" @click="download" :disabled="saving">保存 ↓</button>
 </div></div>
 <p v-if="error" role="alert">保存に失敗しました。</p>
 <p class="caption">合力の内訳は、DFT 基準面の復元力、電子励起の寄与、熱振動などによる一様変位からのずれです。</p>
 <p class="balance">F = {{fmt(s.dft-s.excitation)}} + ({{fmt(s.excitation)}}) + ({{fmt(s.environment)}}) = <b>{{fmt(s.force)}} eV/Å</b></p>
 <div class="pairing">
  <div v-for="(k,i) in choices" :key="i">
   <select v-model="choices[i]" :aria-label="fields[k][0]"><option v-for="([t],v) in fields" :value="v" :key="v">{{t}}</option></select>
   <Plot :x="time" :y="y(k)" :axis="'MD (fs)'" :title="fields[k][0]" :unit="fields[k][1]" :selected="s.step" :color="i%2?'#0f9996':''" @pick="$emit('pick',$event)"/>
  </div>
 </div>
 <div class="pairing">
   <div v-if="rows.length>=10">
    <Plot v-if="spectrum.x.length" :x="spectrum.x" :y="spectrum.y" :selected="spectrum.selected" title="光学モード Q の振幅スペクトル" axis="THz" unit="Å"/>
    <p v-else>観測時間が短く、80 THz 以下に周波数点がありません。計算ステップ数を増やしてください。</p>
    <p>Δf = {{fmt(spectrum.df)}} THz · <span>上向きゼロ交差の周期列 (fs)</span></p>
    <p>{{spectrum.periods.map(v=>v.toFixed(2)).join(' · ')||'—'}}</p>
   </div>
   <div>
    <div class="tools"><select v-model="unit"><option :value="0">基準電子温度</option><option :value="1">励起電子温度</option></select></div>
    <Plot :x="nearest.history.map((_,i)=>i+1)" :y="nearest.history.map(a=>Math.log10(Math.max(a[1],1e-16)))" :selected="nearest.it-1" title="log₁₀ |Δρ|" axis="SCF" unit="" color="#0f9996"/>
    <p><span>最寄りの計算セル</span> · Q = {{fmt(nearest.q)}} Å · {{nearest.smear}} eV · ∫ρ = {{fmt(nearest.ne)}} e · F = {{fmt(nearest.force)}} eV/Å</p>
   </div>
 </div>
 <div class="metrics">
  <section v-for="[title,items] in groups" :key="title"><h3>{{title}}</h3>
   <dl><div v-for="k in items" :key="k"><dt>{{fields[k][0]}}</dt><dd>{{fmt(s[k])}} <small>{{fields[k][1]}}</small></dd></div></dl>
  </section>
 </div>
</section>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.balance{font-size:17px;padding:10px 0;color:var(--accent)}
.analysis p{line-height:1.65;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.wide{grid-column:1/-1;width:100%;max-width:900px;margin:auto}
.tools,.line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;min-height:38px;margin:0}
.tools select{flex:1;min-width:90px;max-width:100%;margin:0;appearance:auto}
.tools label{margin:0}
.tools label select{width:86px}
.tools button,.line button,.trace button{font-weight:600;color:var(--accent);background:var(--vp-c-bg-soft);padding:5px 9px;border-radius:6px}
.summary{font-size:14px;margin:9px 0;font-variant-numeric:tabular-nums}
.summary b{color:var(--accent)}
.summary b.orange{color:#c5731a}
.caption,.extra{margin-top:14px}
.line input{flex:1;min-width:50px}
.line span{color:var(--muted)}
.extra .tools{margin-bottom:12px}
.pairing>div{min-width:0}
@media(max-width:740px){.summary{font-size:13px}.tools select{font-size:13px;padding:5px}}
</style>
