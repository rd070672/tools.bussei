<script setup>
import {computed,ref} from 'vue'
import {controls,label,range,opts,wave,setMaterial} from './controls.mjs'
import {isMag} from './field-models.mjs'
const props=defineProps({p:Object})
const p=props.p
const sets=computed(()=>controls(p))
function change(k){
 if(k==='mat'||k==='material')setMaterial(p,k)
 if(['mu','sigma','eps'].includes(k)){
  if(wave(p))p.mat='free'
  else p.material='free'
 }
}
const layer=()=>({thick:3,eps:3,mu:1,sigma:0})
const piece=()=>({shape:'rect',kind:'medium',x:50,y:50,w:20,h:20,value:p.mode==='current'?1e6:4,angle:90})
function resize(list,n,create){
 while(list.length<n)list.push(create())
 list.splice(n)
}
const problem=ref('')
let request=0
async function upload(e,key,size){
 const file=e.target.files[0];if(!file)return
 const id=++request
 e.target.value=''
 p[key]=[]
 try{
  if(file.size>200000)throw Error()
  const text=await file.text()
  if(id!==request)return
  const rows=text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')).map(s=>
   (/[,;]/.test(s)?s.split(/[,;]/):s.split(/\s+/)).map(x=>x.trim()?Number(x):NaN))
  if(rows.length&&rows[0].every(Number.isNaN))rows.shift()
  if(rows.length<2||rows.some(a=>a.length!==size||!a.every(Number.isFinite)))throw Error()
  p[key]=rows;problem.value=''
 }catch{if(id===request)problem.value='CSV の列数・空欄・容量（200 kB 以下）を確認してください。'}
}
</script>
<template>
 <template v-for="(keys,i) in sets" :key="i">
  <component :class="{'condition-fold':i}" v-if="keys.length" :is="i?'details':'div'">
   <summary v-if="i">波源・観測点と周波数範囲</summary>
   <div class="fields">
    <label v-for="k in keys" :key="k"><span>{{label(p,k)}}</span>
     <select v-if="opts[k]" v-model="p[k]" :name="k" @change="change(k)">
      <option v-for="(s,v) in opts[k]" :key="v" :value="v">{{s}}</option>
     </select>
     <input v-else type="number" v-model.number="p[k]" :name="k" :min="range(p,k)[0]" :max="range(p,k)[1]" :step="range(p,k)[2]||'any'" @input="$event.isTrusted && change(k)">
    </label>
   </div>
  </component>
 </template>
 <template v-if="p.muModel==='bh'">
  <label>磁化曲線 CSV（H, B）<input type="file" accept=".csv,.txt" @change="upload($event,'bh',2)"></label>
  <small>{{p.bh.length}} <span>点・原点から昇順、A/m と T。共有リンクには含まれません。</span></small>
  <p role="alert">{{problem}}</p>
 </template>
 <template v-if="p.disp==='measured'">
  <label>CSV · f ({{p.band}}), ε′, ε″, μ′, μ″<input type="file" accept=".csv,.txt" @change="upload($event,'measured',5)"></label>
  <small>{{p.measured.length}} <span>点・損失は正値。第1層のスペクトルに使用し、共有リンクには含めません。</span></small>
  <p role="alert">{{problem}}</p>
 </template>
 <div v-if="p.mode==='layers'">
  <label>層数（入射側から順に設定）<select name="layerCount" :value="p.layers.length+1" @change="resize(p.layers,+$event.target.value-1,layer)"><option v-for="n in 10" :key="n" :value="n">{{n}}</option></select></label>
  <fieldset v-for="(q,i) in p.layers" :key="i"><legend>#{{i+2}}</legend>
   <div class="fields"><label v-for="k in ['thick','eps','mu','sigma']" :key="k">
    <span>{{k==='thick'?'d ('+(p.band==='GHz'?'mm':'µm')+')':label(p,k)}}</span><input type="number" step="any" v-model.number="q[k]">
   </label></div>
  </fieldset>
 </div>
 <div v-if="p.model==='custom'">
  <label>配置する図形の数<select name="pieceCount" :value="p.pieces.length" @change="resize(p.pieces,+$event.target.value,piece)"><option v-for="n in 13" :key="n" :value="n-1">{{n-1}}</option></select></label>
  <p class="hint">図の左上を原点とします。図形の中心を % で設定し、幅と高さは実寸で指定します。</p>
  <fieldset v-for="(q,i) in p.pieces" :key="i"><legend>#{{i+1}}</legend>
   <div class="fields">
    <label>形状<select v-model="q.shape"><option value="rect">長方形</option><option value="ellipse">楕円</option></select></label>
    <label>種類<select v-model="q.kind"><option value="medium">{{isMag(p)?'μᵣ':p.mode==='current'?'σ (S/m)':'εᵣ'}}</option><option v-if="wave(p)" value="pec">PEC</option><template v-if="isMag(p)"><option value="wire">J (A/mm²)</option><option value="magnet">磁石</option></template></select></label>
    <label v-for="k in ['x','y','w','h',...(q.kind==='pec'?[]:q.kind==='magnet'?['angle']:['value'])]" :key="k"><span>{{label(p,k)}}</span><input type="number" step="any" v-model.number="q[k]"></label>
   </div>
   <button @click="p.pieces.splice(i,1)">削除</button>
   <button v-if="p.pieces.length<12" @click="p.pieces.push({...q,x:Math.min(100,q.x+10)})">複製</button>
  </fieldset>
 </div>
</template>
<style scoped>
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 14px;align-items:end;margin-bottom:12px}
fieldset{padding:12px;border:1px solid var(--line);border-radius:12px;margin:8px 0;min-width:0}
label span{font-size:14px;font-weight:500;color:var(--vp-c-text-1)}
fieldset button{margin-right:12px;color:var(--accent)}
summary{color:var(--accent);font-size:14px;cursor:pointer;margin:12px 0}
</style>
<style scoped src="../tools.css"></style>
