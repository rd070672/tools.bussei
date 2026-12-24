<script setup>
import {computed,onMounted,ref,shallowRef} from 'vue'
import {loadGST} from '../gst/analysis.mjs'
import {groups} from '../gst/render.mjs'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile} from '../simulation-files.mjs'
import {readProfile} from './path.mjs'
import PathPlot from '../PathPlot.vue'

const pair=shallowRef(),issue=ref(false),t=ref(180),ids=ref(groups[2])
onMounted(async()=>{
 try{
  const params=new URLSearchParams(location.search)
  if(params.get('from')==='gst225'){
   const k=Number(params.get('frame')),v=(params.get('ids')||'').split(',').map(x=>Number(x)-1)
   if(!Number.isInteger(k)||k<1||k>240||v.length!==6||new Set(v).size!==6||v.some(i=>!Number.isInteger(i)||i<0||i>=315))throw Error('link')
   ids.value=v;t.value=k
  }
  pair.value=(await loadGST()).slice(t.value-1,t.value+1)
 }catch{issue.value=true}
})
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const name=i=>pair.value[0].atoms[i].el+' #'+(i+1)
const separations=computed(()=>pair.value.map(f=>dist(f.atoms[ids.value[0]].r,f.atoms[ids.value[3]].r)))
const moves=computed(()=>pair.value[0].atoms.map((a,i)=>dist(a.r,pair.value[1].atoms[i].r)))
function xyz(){
 return pair.value.map((f,j)=>[
  f.atoms.length,'Properties=species:S:1:pos:R:3:id:I:1 pbc="F F F" Frame='+(t.value-1+j)+' source=CAM.26412 license=CC-BY-SA-4.0 status=unrelaxed',
  ...f.atoms.map((a,i)=>[a.el,...a.r,i+1].join(' '))
 ].join('\n')).join('\n')+'\n'
}
const profile=shallowRef(null),error=ref(false),fileName=ref('')
const peak=computed(()=>Math.max(...profile.value.map(r=>r[1])))
let request=0
async function read(file){
 if(!file)return
 const id=++request
 profile.value=null;error.value=false
 try{
  if(file.size>500000)throw Error('size')
  const rows=readProfile(await file.text())
  if(id===request){profile.value=rows;fileName.value=file.name}
 }catch{if(id===request)error.value=true}
}
const chart=ref(null)
const files=computed(()=>{
 const items=[jsonFile('conditions.json','条件 JSON',()=>({frame:t.value,atom_ids:ids.value.map(i=>i+1),external_profile:profile.value?fileName.value:undefined}))]
 if(pair.value)items.push(file('GST225-F'+t.value+'-unrelaxed.xyz','XYZ · 2 × 315 ↓',xyz),
  file('displacements.csv','全原子の変位 CSV',()=>[['atom_id','element','distance_A'],...moves.value.map((d,i)=>[i+1,pair.value[0].atoms[i].el,d])]))
 if(profile.value)items.push(file('profile.csv','外部経路 CSV',()=>[['s_A','energy_eV'],...profile.value]),
  plotFile('profile.png','外部経路 PNG',()=>chart.value.querySelector('svg'),'外部計算の経路'))
 return items
})
</script>
<template>
 <section class="editor">
  <h2>GST225 · 観察した変化</h2>
  <template v-if="pair">
   <div class="read">F{{t-1}} → F{{t}}</div>
   <div class="strip">{{name(ids[0])}} – {{name(ids[3])}}<br>{{separations.map(x=>x.toFixed(3)).join(' → ')}} Å<br>
    全原子の最大変位　{{Math.max(...moves).toFixed(2)}} Å</div>
   <p>{{ids.map(name).join(' · ')}}</p>
   <p>収録座標は熱揺らぎを含み、周期セルは未確認です。境界通過が見かけの大変位を生む場合があります。XYZ は観察用です。</p>
   <div class="row">
   <a :href="'/tools/gst225?frame='+t+'&atom='+(ids[0]+1)">近傍を確認 ↗</a></div>
  </template>
  <p v-else-if="issue" class="problem">フレームと原子番号を確認してください。</p>
  <p v-else>軌跡を読み込み中</p>
  <h2 class="sub">外部で実行 · ASE + Quantum ESPRESSO</h2>
  <p>周期セルと原子 ID を検証した二つの構造を用意し、下の手順で緩和してください。計算機と擬ポテンシャルは別途必要です。</p>
  <a href="/tools/neb-ase.py" download>neb-ase.py ↓</a>
 </section>
 <section class="answers" ref="chart">
  <h2>外部計算の経路を表示</h2>
  <label>profile.csv · s_A,energy_eV<input type="file" accept=".csv,.txt" @change="read($event.target.files[0]);$event.target.value=''"></label>
  <p v-if="error" class="problem">距離の昇順で、距離とエネルギーの2列を3点以上指定してください。</p>
  <template v-if="profile">
   <div class="strip">{{fileName}} · {{profile.length}} images</div>
   <PathPlot :series="[{data:profile,color:'#149699',dots:profile.length<100}]" xlabel="s (Å)" ylabel="ΔE (eV)"/>
   <div class="read">{{peak.toFixed(5)}} / {{(peak-profile.at(-1)[1]).toFixed(5)}} eV</div>
   <p>始点・終点から最高点までの差です。収束と鞍点の確認は計算ログで行ってください。</p>
  </template>
  <p v-else>エネルギー未入力です。座標だけから障壁を推定することはできません。</p>
  <SimulationFiles v-if="pair||profile" name="neb-external" :items="files"/>
  <p>動作確認には Cu の空孔移動を使えます。出力された profile.csv をここで開きます。</p>
  <code>python neb-ase.py --demo --out cu</code>
  <p class="minor">Cu のデモは EMT ポテンシャルによる計算です。</p>
 </section>
</template>
<style scoped src="../tools.css"></style>
<style scoped src="../path-lab.css"></style>
<style scoped>
.lab .editor .sub{margin-top:28px}
.answers input[type=file]{
 margin-top:6px;height:auto;padding:5px 8px;line-height:32px;font-size:14px;cursor:pointer
}
.answers input::file-selector-button{
 margin:0 10px 0 0;padding:0 10px;border:0;border-radius:5px;vertical-align:middle;
 font:inherit;line-height:32px;background:var(--accent);color:var(--vp-c-bg);cursor:pointer
}
code{overflow-wrap:anywhere}
</style>
