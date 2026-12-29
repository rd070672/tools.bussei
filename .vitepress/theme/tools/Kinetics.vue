<script setup>
import PathPlot from './PathPlot.vue'
import {ref,computed} from 'vue'
import LabPanel from './LabPanel.vue'
import {csv,evaluate} from './analysis.mjs'
import {kinetics} from './kinetics.mjs'
const defaults=()=>({lo:'',hi:'',iso:false,minutes:false,celsius:true,percent:true,ramp:'5,430\n10,442\n15,449\n20,454\n30,462',hold:'10,3.92\n20,14.79\n30,30.23\n40,47.27\n50,63.21\n60,76.31\n80,92.27'})
const v=ref(defaults()),msg=ref('')
const data=computed({get:()=>v.value.iso?v.value.hold:v.value.ramp,set:s=>{v.value[v.value.iso?'hold':'ramp']=s}})
const result=computed(()=>evaluate(()=>kinetics({...v.value,data:data.value})))
const xName=computed(()=>v.value.iso?'ln t':'1000 / Tₚ (K⁻¹)')
const yName=computed(()=>v.value.iso?'ln[−ln(1−X)]':'ln(β / Tₚ²)')
const ticks=[0,.25,.5,.75,1]
const tick=x=>Number(x.toPrecision(4))
function save(){
 const r=result.value
 const a=v.value.iso?['t_'+(v.value.minutes?'min':'s'),v.value.percent?'percent':'fraction']:['rate_K_min',v.value.celsius?'Tp_C':'Tp_K']
 csv(v.value.iso?'JMAK':'Kissinger',[[...a,'x','y','fit','residual',...r.rows.map(([n,,u])=>n+' '+u)],...r.points.map(([x,y,t,f])=>[t,f,x,y,r.fit(x),y-r.fit(x),...r.rows.map(row=>row[1])])])
}
async function load(e){
 const f=e.target.files[0];if(!f)return
 e.target.value='';msg.value=''
 const state=v.value,key=state.iso?'hold':'ramp'
 try{
  if(f.size>1024*1024)throw Error('1 MB以下にしてください。')
  state[key]=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
 }catch(err){msg.value=err instanceof TypeError?'UTF-8で保存してください。':err.message}
}
</script>
<template>
<LabPanel :result="result" label="結晶化データ" @reset="v=defaults();msg=''" :confirm-reset="v.hold!==defaults().hold||v.ramp!==defaults().ramp?'入力を消して例に戻しますか？':''">
 <template #input>
  <div class="switch" role="group" aria-label="計算の種類" data-share-switch><button :aria-pressed="!v.iso" @click="v.iso=false;v.lo=v.hi=''">Kissinger</button><button :aria-pressed="v.iso" @click="v.iso=true;v.lo=v.hi=''">JMAK</button></div>
  <div class="fields">
   <template v-if="v.iso"><label>時間 t<select v-model="v.minutes"><option :value="false">s</option><option :value="true">min</option></select></label>
   <label>結晶化率 X<select v-model="v.percent"><option :value="true">%</option><option :value="false">0〜1</option></select></label></template>
   <label v-else>ピーク温度 Tₚ<select v-model="v.celsius"><option :value="true">°C</option><option :value="false">K</option></select></label>
  </div>
  <label>{{v.iso?'時間, 結晶化率':'昇温速度（K/min）, ピーク温度'}}<textarea rows="8" v-model="data"/></label>
<details class="tool-fold settings" data-fold-settings><summary>回帰に使う範囲<small>{{v.lo===''?'指定なし':v.lo}} 〜 {{v.hi===''?'指定なし':v.hi}}</small></summary>
  <div class="fields"><label>{{v.iso?'時間':'昇温速度'}} 下限<input type="number" step="any" v-model.number="v.lo" placeholder="全範囲"></label><label>上限<input type="number" step="any" v-model.number="v.hi" placeholder="全範囲"></label></div>
</details>
  <label>2列のCSVを開く<input type="file" accept=".csv,.txt,.tsv" @change="load"></label>
  <p>初期値は計算例です。単位は入力値に合わせて選択してください。数値は自動換算されません。</p>
  <p v-if="msg" role="alert">{{msg}}</p>
 </template>
 <template #actions><button data-bs-export class="save-fit" @click="save">結果と残差をCSVに保存</button></template>
 <template #output>
  <p><span>{{v.iso?'Avrami指数 n の95%信頼区間':'活性化エネルギーの95%信頼区間'}}</span>　<span>{{result.interval.map(tick).join(' – ')}} {{v.iso?'':'kJ/mol'}}</span><br><span>独立・等分散の線形回帰による推定です。</span> <span>使用した点の数：</span><span>{{result.points.length}} / {{result.available}}</span></p>
  <p v-if="result.suspect" role="alert">結晶化率がすべて1以下です。0〜1の割合で入力した場合は、結晶化率 X の単位を「0〜1」に変えてください。</p>
  <p v-if="result.skipped">時刻0の点と、結晶化率が0%または100%の点は、対数を取れないため回帰から除きました。 <span>除いた点の数：</span><span>{{result.skipped}}</span></p>
  <p v-if="result.early">時刻0ですでに結晶化しているデータです。Avrami指数は小さめに出ることがあります。</p>
  <svg viewBox="0 0 520 306" aria-label="測定点と回帰直線">
   <text x="80" y="16">{{yName}}</text>
   <g v-for="t in ticks" :key="t"><path :d="'M83 '+(241-212*t)+'H480'" stroke="currentColor" opacity=".17"/>
   <text x="76" :y="246-212*t" text-anchor="end">{{tick(result.bottom+t*(result.top-result.bottom))}}</text>
   <text :x="83+397*t" y="265" text-anchor="middle">{{tick(result.lo+t*(result.hi-result.lo))}}</text></g>
   <line x1="83" :y1="result.Y(result.fit(result.lo))" x2="480" :y2="result.Y(result.fit(result.hi))" stroke="var(--vp-c-brand-1)" stroke-width="2.5"/>
   <circle v-for="([x,y],i) in result.points" :key="i" :cx="result.X(x)" :cy="result.Y(y)" r="4" fill="currentColor"><title>{{tick(x)}}, {{tick(y)}}</title></circle>
   <text x="282" y="295" text-anchor="middle">{{xName}}</text>
  </svg>
  <PathPlot :series="[{data:result.residuals,dots:true,color:'#158795'}]" :xlabel="xName" ylabel="残差（測定 − 回帰）"/>
 </template>
 <slot/>
</LabPanel>
</template>
<style scoped src="./tools.css"></style>
<style scoped>
input[type=file]{display:block;max-width:100%}
textarea{display:block;width:100%;border:1px solid var(--vp-c-divider);border-radius:8px;padding:10px;font:15px/1.6 monospace;margin:8px 0 16px}
svg{width:100%;margin-top:20px}text{fill:currentColor;font-size:14px}.save-fit{color:var(--vp-c-brand-1);font-weight:600}p{font-size:14px;margin-top:16px}
</style>
