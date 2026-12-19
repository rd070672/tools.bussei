<script setup>
import {computed,ref} from 'vue'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import jarvis from './layered.json'
import mc2d from './mc2d.json'
const mc=ref(false)
const data=computed(()=>mc.value?mc2d:jarvis)
function switchSource(next){
 if(mc.value===next)return
 const {q,elements}=f.value
 mc.value=next
 f.value={...init(),q,elements,y:next?4:6}
}
const init=()=>({q:'',elements:'',formation:'',exfoliation:'',min:'',max:'',sort:5,asc:true,x:5,y:6,select:'',limit:40})
const f=ref(init())
const fields=computed(()=>mc.value?['MC2D UUID','化学式','空間群番号','空間群','結合 rVV10 (meV/Å²)','結合 DF2-C09 (meV/Å²)','ギャップ (eV)','元素数','原子数']:['JARVIS ID','化学式','空間群番号','空間群','形成 (eV/atom)','剥離 (meV/atom)','ギャップ (eV)','磁気モーメント (μB/cell)','原子数'])
const axes=[4,5,6,7]
const display=(v,empty='—')=>v==null?empty:typeof v==='number'?Number(v.toPrecision(6)):v
const ok=(v,k,s)=>s===''||v!=null&&(v-s)*k>=0
const rows=computed(()=>{
 const {q,elements,formation,exfoliation,min,max,asc,sort}=f.value
 const terms=elements.trim().split(/[,、\s]+/).filter(Boolean)
 return data.value.filter(d=>d.slice(0,4).join(' ').toLowerCase().includes(q.trim().toLowerCase())&&
  terms.every(el=>d[1].match(/[A-Z][a-z]?/g)?.includes(el))&&
  ok(d[4],-1,formation)&&ok(d[5],-1,exfoliation)&&ok(d[6],1,min)&&ok(d[6],-1,max))
 .sort((a,b)=>a[sort]==null?+(b[sort]!=null):b[sort]==null?-1:(asc?1:-1)*(sort>=4||sort===2?a[sort]-b[sort]:String(a[sort]).localeCompare(String(b[sort]),'en',{numeric:true})))
})
const plotted=computed(()=>rows.value.filter(r=>r[f.value.x]!=null&&r[f.value.y]!=null))
const current=computed(()=>rows.value.find(r=>r[0]===f.value.select)||plotted.value[0]||rows.value[0])
function axis(k,a,b){
 const v=plotted.value.map(r=>r[k]),lo=Math.min(...v),hi=Math.max(...v)
 return {at:r=>lo===hi?(a+b)/2:a+(r[k]-lo)*(b-a)/(hi-lo),tick:i=>lo===hi&&i!==2?'':Number((lo+i*(hi-lo)/4).toPrecision(4))}
}
const X=computed(()=>axis(f.value.x,64,574)),Y=computed(()=>axis(f.value.y,288,21))
function order(i){
 f.value.asc=f.value.sort!==i||!f.value.asc;f.value.sort=i
}
function save(){
 const headers=mc.value?['optimized_2D_structure_uuid','formula','space_group_number','space_group','binding_rVV10_meV_A2','binding_DF2_C09_meV_A2','PBE_gap_eV','species','atoms','source','license','processing']:['jid','formula','space_group_number','space_group','formation_eV_atom','exfoliation_meV_atom','gap_eV','magmom_uB_cell','atoms','source','license','processing']
 const text=[headers,...rows.value.map(r=>[...r,mc.value?'D. Campi et al. / MC2D 10.24435/materialscloud:36-nd':'K. Choudhary / JARVIS-DFT 10.6084/m9.figshare.6815705.v8','https://creativecommons.org/licenses/by/4.0/',mc.value?'Bussei.jp optimized structures, eV/A2 to meV/A2, filtered':'Bussei.jp column selection and filtering'])]
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+text.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.download=mc.value?'mc2d-layered.csv':'jarvis-layered.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script>
<template>
 <div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap"><p class="tool-label">Tools</p><h1>層状物質の探索</h1><p class="tool-desc">二次元材料の組成と構造を調べ、同じ出典の中でエネルギーや物性を比較します。</p></div></header>
  <main class="tool-wrap tool-body">
   <ToolGuide @reset="mc=false;f=init()"/>
   <div class="pick" aria-label="データの出典">
    <button :aria-pressed="!mc" @click="switchSource(false)">JARVIS-DFT　1,103 件</button>
    <button :aria-pressed="mc" @click="switchSource(true)">MC2D　2,742 件</button>
   </div>
   <p class="scope">{{mc?'Materials Cloud の構造最適化済み単層。面積当たりの結合エネルギーを2種類の汎関数で比較できます。':'JARVIS-DFT の二次元材料。原子当たりの形成・剥離エネルギーと磁気モーメントを確認できます。'}} 出典を切り替えると、検索語と元素だけを引き継ぎます。異なる出典の数値は合算しません。</p>
   <div class="workbench">
    <section class="editor">
     <h2>候補を絞り込む</h2>
     <div class="fields">
      <label>化学式・ID・空間群<input v-model="f.q" type="search" :placeholder="mc?'例　MoS2、UUID':'例　MoS2'"></label>
      <label>含む元素（すべて）<input type="search" v-model="f.elements" placeholder="例　Mo S"></label>
      <label>{{mc?'rVV10 上限 (meV/Å²)':'形成の上限 (eV/atom)'}}<input type="number" v-model.number="f.formation" step=".05" placeholder="指定なし"></label>
      <label>{{mc?'DF2-C09 上限 (meV/Å²)':'剥離の上限 (meV/atom)'}}<input type="number" v-model.number="f.exfoliation" placeholder="指定なし"></label>
      <label>ギャップ下限 (eV)<input type="number" step=".1" min="0" v-model.number="f.min"></label>
      <label>ギャップ上限 (eV)<input type="number" step=".1" min="0" v-model.number="f.max"></label>
     </div>
     <div class="bar"><strong>{{rows.length}} 件</strong><button class="action" :disabled="!rows.length" @click="save">該当する材料をCSVで保存</button></div>
     <p v-if="!current" role="alert">条件に一致する材料がありません。上限を緩めるか、元素記号の大文字・小文字を確認してください。</p>
     <div v-else><h2>{{current[1]}}</h2><p class="identifier">{{current[0]}}</p>
      <p v-for="i in [3,4,5,6,7]" :key="i">{{fields[i]}}　<b>{{display(current[i],'未収録')}}</b></p>
     </div>
    </section>
    <section class="answers">
     <div class="fields"><label v-for="[title,key] in [['横軸','x'],['縦軸','y']]" :key="key">{{title}}<select v-model="f[key]"><option v-for="i in axes" :key="i" :value="i">{{fields[i]}}</option></select></label></div>
     <svg v-if="plotted.length" viewBox="0 0 610 335" aria-label="物性の散布図">
      <g v-for="i in [0,1,2,3,4]" :key="i"><path :d="'M64 '+(288-267*i/4)+'H574'" stroke="currentColor" opacity=".2"/><text x="55" :y="294-267*i/4" text-anchor="end">{{Y.tick(i)}}</text><text :x="64+510*i/4" y="319" text-anchor="middle">{{X.tick(i)}}</text></g>
      <circle v-for="r in plotted" :key="r[0]" :cx="X.at(r)" :cy="Y.at(r)" r="5" fill="var(--accent)" opacity=".52" @click="f.select=r[0]"><title>{{r[1]}}　{{r[0]}}</title></circle>
      <circle v-if="plotted.includes(current)" :cx="X.at(current)" :cy="Y.at(current)" r="8" stroke="currentColor" fill="#e98038" pointer-events="none"/>
     </svg>
     <p>{{plotted.length}} 件を表示。両軸に数値のある材料だけを描画します。点または表の化学式を選ぶと詳細を確認できます。</p>
    </section>
   </div>
   <div class="tablebox"><table><thead><tr><th v-for="(title,i) in fields" :key="title"><button @click="order(i)">{{title}}{{f.sort===i?(f.asc?' ↑':' ↓'):''}}</button></th></tr></thead>
    <tbody><tr v-for="r in rows.slice(0,f.limit)" :key="r[0]" :class="{chosen:r===current}"><td v-for="(v,j) in r" :key="j"><button v-if="j===1" @click="f.select=r[0]">{{v}}</button><template v-else>{{display(v)}}</template></td></tr></tbody>
   </table></div>
   <button v-if="rows.length>f.limit" class="action" @click="f.limit+=100">さらに表示</button>
   <div class="vp-doc notes"><slot/></div><ToolFooter/>
  </main>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
.pick{display:flex;flex-wrap:wrap;gap:8px}
.pick button{border:1px solid var(--line);border-radius:9px;padding:9px 15px}
.pick [aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:var(--vp-c-brand-soft)}
.identifier{font-size:13px;overflow-wrap:anywhere;color:var(--muted);margin:4px 0 12px}
.scope{font-size:14px;margin:14px 0 24px;line-height:1.8}.editor h2{overflow-wrap:anywhere}
td:first-child{white-space:normal;overflow-wrap:anywhere;min-width:98px;max-width:130px;font-size:12px}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin-block:16px}
input,select{margin-top:5px}svg{width:100%;fill:currentColor;font-size:17px}circle{cursor:pointer}
.tablebox{overflow:auto;max-height:460px;margin:24px 0 12px}
table{min-width:100%;font-size:14px;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}
thead{position:sticky;top:0;background:var(--vp-c-bg-soft)}
td,th{padding:9px;border-bottom:1px solid var(--line)}td button{color:var(--accent)}.chosen{background:var(--vp-c-brand-soft)}
@media(max-width:500px){.fields{grid-template-columns:1fr}.bar{flex-wrap:wrap}}
</style>
