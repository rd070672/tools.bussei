<script setup>
import {downloadResult} from '../measure.mjs'
import {ref,computed,shallowRef} from 'vue'
import {norm} from './polytope.mjs'
import {poscar} from './sqs.mjs'
import XYZCell from './XYZCell.vue'
const pendingXYZ=shallowRef(null)
const props=defineProps({g:Object,atoms:Uint8Array,label:String})
const format=ref('Direct'),repeat=ref([1,1,1]),other=ref(false),file=shallowRef(null),filename=ref(''),error=ref(''),busy=ref(false)
const source=computed(()=>{
 if(other.value)return file.value
 const {g,atoms}=props
 const list=[]
 g.names.forEach((s,j)=>g.pos.forEach((p,i)=>{if(atoms[i]===j)list.push({s,p})}))
 return {base:g.cell,atoms:list}
})
const count=computed(()=>source.value&&repeat.value.reduce((a,n)=>a*n,source.value.atoms.length))
const valid=computed(()=>source.value&&repeat.value.every(x=>Number.isInteger(x)&&x>=1&&x<=20)&&count.value<=12000)
const lengths=computed(()=>source.value?.base.map((v,i)=>Number((norm(v)*repeat.value[i]).toPrecision(6))))
const load=name=>import(/* @vite-ignore */ '/tools/crystal/'+name+'.mjs')
function read(e){
 const input=e.target.files[0]
 e.target.value=''
 if(input)readFile(input)
}
async function readFile(input,parameters){
 if(parameters===undefined)pendingXYZ.value=null
 file.value=null;filename.value='';error.value='';busy.value=true
 try{
  if(input.size>2000000)throw Error('2 MB 以下の構造ファイルを指定してください。')
  const {parse}=await load('parse')
  const model=parse(await input.text(),parameters)
  if(!model.atoms.length)throw Error('原子座標がありません。')
  file.value=model;filename.value=input.name;pendingXYZ.value=null
 }catch(e){
  if(e.code==='xyz-cell')pendingXYZ.value=input
  error.value=e.message
 }finally{busy.value=false}
}
async function save(){
 if(!valid.value||busy.value)return
 busy.value=true;error.value=''
 try{
  const raw=source.value,ns=repeat.value.slice(),mode=format.value
  const original=!other.value&&mode==='Direct'&&ns.every(n=>n===1)?poscar(props.g,props.atoms):null
  let body=original
  if(!body){
   const [{supercell},{exportCIF,exportPOSCAR}]=await Promise.all([load('cell'),load('export')])
   const expanded=supercell(raw,ns)
   body=mode==='cif'?exportCIF(expanded):exportPOSCAR(expanded,mode)
  }
  const a=document.createElement('a')
  a.download=mode==='cif'?'Bussei-supercell.cif':'POSCAR'
  a.href=URL.createObjectURL(new Blob([body],{type:'text/plain'}))
  downloadResult(a);setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }catch(e){error.value=e.message}finally{busy.value=false}
}
</script>
<template>
 <section class="save-cell">
  <h3>スーパーセルの作成と保存</h3>
  <label>繰り返す構造<select v-model="other" :disabled="busy" @change="error=''">
   <option :value="false">表示中の{{label}}（{{g.n}}原子）</option>
   <option :value="true">別の単位胞を読み込む（CIF・POSCAR・XYZ）</option>
  </select></label>
  <template v-if="other">
   <input type="file" aria-label="単位胞ファイル" @change="read" :disabled="busy">
   <XYZCell v-if="pendingXYZ" :file="pendingXYZ" @apply="readFile"/>
   <p v-if="file">{{filename}}　{{file.atoms.length}} 原子</p>
   <p class="hint">ファイル内の配置をそのまま繰り返します。画面の配置と短範囲規則度は変わりません。</p>
  </template>
  <p v-else class="hint">そのまま保存するときは 1 × 1 × 1。倍率を上げると同じ原子配置が周期的に並びます。</p>
  <div class="sizes"><label v-for="(v,i) in repeat" :key="i">{{'abc'[i]}} 方向の倍率<input v-model.number="repeat[i]" type="number" min="1" max="20" @input="error=''"></label></div>
  <p v-if="valid" class="summary" role="status">{{count.toLocaleString('ja-JP')}} 原子　{{lengths.join(' × ')}} Å</p>
  <p v-else-if="source" class="problem">各軸 1～20 倍、合計12,000原子以内で指定してください。</p>
  <label>出力形式<select v-model="format" @change="error=''">
   <option value="Direct">POSCAR（Direct・分率座標）</option>
   <option value="Cartesian">POSCAR（Cartesian・直交座標）</option>
   <option value="cif">CIF（P1・全原子座標）</option>
  </select></label>
  <button data-bs-export :disabled="!valid||busy" class="action" @click="save">{{format==='cif'?'CIF':'POSCAR'}}を保存</button>
  <p v-if="error" class="problem" role="alert">{{error}}</p>
 </section>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.save-cell{border-top:1px solid var(--line);margin-top:20px;padding-top:16px;overflow-wrap:anywhere}
.sizes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.sizes label{font-size:13px}
label,h3,.summary{margin-bottom:10px}
h3{font-weight:650}
.hint{margin:8px 0 12px}
.summary{font-size:14px;color:var(--accent);font-weight:600}
input[type=file]{padding:6px 0;border:0;font-size:14px}
</style>
