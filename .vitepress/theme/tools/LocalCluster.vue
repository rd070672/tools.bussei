<script setup>
import {computed,onMounted,ref,watch} from 'vue'
import {recordedTimes,selectFrames,finiteCluster,extractCluster,shellRadii,localEvents,jumps} from './local-cluster.mjs'
import {openStructure,openEndpoints} from './structure-transfer.mjs'
import {download} from './path-export.mjs'
import {interpolate,endpoint,parameters} from './neb/images.mjs'
import {sourceCell} from './dft/import.mjs'
import {plan,cutoffRy} from './dft/scf.mjs'
import ClusterCompare from './ClusterCompare.vue'
import Structure from './dft/Structure.vue'

const props=defineProps({frames:Array,frame:Number,atom:Number,box:Array,spacing:[Number,String],pair:Boolean,ring:Array,rings:Array,order:Array})
const emit=defineEmits(['show'])
const panel=ref(),center=ref(0),pair=ref(false),radius=ref(4),gap=ref(5),limit=ref('')
const unit=ref('frame'),spacing=ref(''),start=ref(0),interval=ref(1),view=ref(0),issue=ref('')
const region=ref('union'),include=ref(''),exclude=ref(''),pin=ref(false),active=ref(3.5),cut=ref(3.5)
const threshold=ref(1)
const eventType=ref(''),ids=s=>s.trim()?s.trim().split(/[\s,、]+/).map(Number):[]
const atoms=computed(()=>props.frames[0].atoms)
const elements=computed(()=>[...new Set(atoms.value.map(a=>a.el))])
const symbol=computed(()=>atoms.value[center.value]?.el)
const candidates=computed(()=>atoms.value.flatMap((a,i)=>a.el===symbol.value?[{i,id:a.key}]:[]))
const last=computed(()=>props.frames.length-1)
const times=computed(()=>recordedTimes(props.frames))
const fs=computed(()=>unit.value==='fs')
const stamp=i=>times.value?.[i]??(spacing.value>0?Number((spacing.value*i).toFixed(8)):null)
const fmt=x=>Number(x.toFixed(8))
function useFrame(i){
  start.value=fs.value?stamp(i)??0:i
  if(fs.value&&i<last.value&&stamp(i)!=null){
    const next=fmt(stamp(i+1)-stamp(i))
    interval.value=times.value?.includes(fmt(start.value+100))?100:next
  }else interval.value=fs.value?100:1
}
function useCurrent(){
  center.value=props.atom
  useFrame(pair.value&&props.frame===last.value?last.value-1:props.frame)
}
function reset(){
  unit.value=times.value?'fs':'frame';spacing.value=props.spacing||''
  pair.value=!!props.pair&&last.value>0
  radius.value=4;gap.value=5;limit.value='';view.value=0
  region.value='union';include.value='';exclude.value='';pin.value=false;active.value=3.5;cut.value=3.5;eventType.value=''
  useCurrent()
}
function changeUnit(next){
  const a=selection.value.rows
  unit.value=next
  useFrame(a?.[0].i??props.frame)
  if(a?.length===2&&(!fs.value||a[0].time!=null))
    interval.value=fs.value?fmt(a[1].time-a[0].time):a[1].i-a[0].i
}
function changePair(on){
  if(on&&selection.value.rows?.[0].i===last.value)useFrame(last.value-1)
  pair.value=on
}
function addRing(group){
  include.value=[...new Set([...ids(include.value),...group.map(j=>atoms.value[j].key)])].join(', ')
}
function showPair(i,atom,group=[]){
  include.value='';exclude.value='';limit.value='';addRing(group)
  pair.value=true;unit.value='frame';center.value=atom;useFrame(i)
  panel.value.scrollIntoView({block:'start'})
}
defineExpose({showPair,reset})
const selection=computed(()=>{
  try{return {rows:selectFrames(props.frames,{start:start.value,interval:interval.value,pair:pair.value,
    unit:unit.value,spacing:spacing.value},times.value)}}
  catch(e){return {error:e.message}}
})
const shells=computed(()=>selection.value.rows?shellRadii(props.frames[selection.value.rows[0].i],center.value,props.box):[])
const events=computed(()=>localEvents(props.frames,center.value,cut.value,props.box))
const candidatesByType=computed(()=>{
  switch(eventType.value){
    case 'ring':return (props.rings||[]).map(e=>({i:e.t,group:e.v,text:e.direction===1?'6員環の分割':'6員環の形成'}))
    case 'order':return (props.order||[]).slice(1).map((r,i)=>({i:i+1,n:r.table[5]-props.order[i].table[5]}))
      .sort((a,b)=>b.n-a.n).filter(e=>e.n>0).map(e=>({...e,text:'Te FCC +'+e.n+'（全体）'}))
    case 'jump':return jumps(props.frames,threshold.value,props.box).map(e=>({...e,text:e.el+' #'+e.key+'　'+e.dr.toFixed(3)+' Å'}))
    case 'move':return [...events.value].sort((a,b)=>b.dr-a.dr).map(e=>({...e,text:'中心の移動 '+e.dr.toFixed(3)+' Å'}))
    case 'bond':return events.value.filter(e=>e.added.length||e.lost.length)
      .sort((a,b)=>b.added.length+b.lost.length-a.added.length-a.lost.length)
      .map(e=>({...e,text:'配位 '+e.before+' → '+e.after+' '+e.added.map(id=>'+#'+id).concat(e.lost.map(id=>'−#'+id)).join(' ')}))
    default:return []
  }
})
function pickEvent(e){
  showPair(e.i-1,e.atom??e.group?.[0]??center.value,e.group)
  if(e.added)include.value=[...e.added,...e.lost].join(', ')
}
const result=computed(()=>{
  if(selection.value.error)return selection.value
  try{
    return extractCluster(props.frames,selection.value.rows,{center:center.value,radius:radius.value,gap:gap.value,
      limit:limit.value===''?null:limit.value,manual:props.box,region:pair.value?region.value:'initial',
      include:ids(include.value),exclude:ids(exclude.value),active:pair.value&&pin.value?active.value:null})
  }catch(e){return {error:e.message}}
})
const preview=computed(()=>result.value.images&&sourceCell(result.value.images[view.value]||result.value.images[0]))
const check=computed(()=>{
  const {members,texts}=result.value
  if(!members)return {}
  if(members.length>24)return {error:'内蔵 DFT は24原子までです。半径を小さくするか、近い順に原子数を絞ってください。'}
  if(pair.value&&members.length===1)return {error:'中心原子のみです。半径を広げて周囲の原子を含めてください。'}
  try{
    const image=pair.value?interpolate(texts).images[0]:endpoint(texts[0])
    const {mb}=plan(parameters(image,{xc:'PBE',cut:cutoffRy(200),mesh:1,spin:false,bands:pair.value?6:Math.max(4,Math.min(12,members.length))}),pair.value)
    return {mb,large:mb>300}
  }catch(e){
    if(e.message==='identical')return {error:'中心を重ねると両端が一致します。時刻または半径を変更してください。'}
    if(e.message.startsWith('element:'))return {error:'擬ポテンシャルがない元素　'+e.message.slice(8)}
    return {error:'切り出したセルまたは補間経路を確認してください。セル辺は36 Å 以下、原子間距離は0.65 Å 以上が必要です。'}
  }
})
function send(target){
  issue.value=''
  try{
    if(target==='neb')openEndpoints(result.value.texts,result.value.metadata)
    else if(target==='feff'){
      const {text,index,caption}=finiteCluster(result.value,view.value)
      openStructure(target,text,'local-md',{index,caption})
    }
    else openStructure(target,result.value.texts[view.value],'local-md')
  }catch{issue.value='新しいタブを開けません。ポップアップを許可するか POSCAR を保存してください。'}
}
watch(result,()=>{view.value=0;issue.value=''})
watch(()=>props.frames,reset,{immediate:true})
watch(()=>props.atom,i=>{center.value=i})
onMounted(()=>{
  if(location.hash==='#extract')panel.value.scrollIntoView({block:'start'})
})
</script>
<template>
 <div class="lab cluster" ref="panel" id="extract">
  <div class="workbench">
   <section class="editor">
    <h2>局所構造の切り出し</h2>
    <div class="choices" role="group" aria-label="切り出す点数" data-share-switch>
     <button :aria-pressed="!pair" @click="changePair(false)">1点 · DFT</button>
     <button :aria-pressed="pair" :disabled="!last" @click="changePair(true)">2点 · NEB</button>
    </div>
    <div class="controls">
     <label>中心元素<select :value="symbol" @change="center=atoms.findIndex(a=>a.el===$event.target.value)"><option v-for="s in elements" :key="s">{{s}}</option></select></label>
     <label>中心原子 ID<select v-model="center"><option v-for="a in candidates" :key="a.id" :value="a.i">{{symbol}} #{{a.id}}</option></select></label>
    </div>
    <button class="action" @click="useCurrent">表示中の原子 #{{atoms[atom].key}} と {{pair&&frame===last?'F'+(last-1)+' → ':''}}F{{frame}} を使う</button>
    <h3>切り出す時刻</h3>
    <div class="controls">
     <label>指定方法<select :value="unit" @change="changeUnit($event.target.value)"><option value="frame">フレーム番号</option><option value="fs">時刻 (fs)</option></select></label>
     <label v-if="fs&&!times">保存間隔 (fs)<input type="number" min="0" step="any" placeholder="等間隔の場合" v-model.number="spacing"></label>
    </div>
    <p v-if="!times&&last" class="minor">保存時刻の記録がありません。fs 指定では F0 を 0 fs とし、入力した保存間隔を使います。</p>
    <p v-else-if="times" class="minor">保存時刻 {{times[0]}} ～ {{times.at(-1)}} fs</p>
    <div class="controls">
     <label>{{fs?'開始時刻 (fs)':'開始フレーム'}}<input type="number" v-model.number="start" :step="fs?'any':1" :min="fs?stamp(0):0" :max="fs?stamp(last):last"></label>
     <label v-if="pair">{{fs?'時間差 Δt (fs)':'フレーム差'}}<input type="number" v-model.number="interval" :step="fs?'any':1" min="0"></label>
    </div>
    <div class="row" v-if="selection.rows">
     <button v-for="({i,time},j) in selection.rows" :key="i" class="action" @click="emit('show',i,center)">{{j?'終点':'始点'}} F{{i}} {{time!=null?'· '+time+' fs':''}} を表示</button>
    </div>
    <details v-if="last"><summary>変化の大きい時刻から選ぶ</summary>
     <label>変化の種類<select v-model="eventType">
      <option value="">選択してください</option><option value="bond">中心の結合・配位数</option><option value="move">中心の移動量</option><option value="jump">ジャンプ候補（全原子）</option>
      <option v-if="rings" value="ring">環の変化</option><option v-if="order" value="order">Te FCC の増加</option>
     </select></label>
     <template v-if="eventType==='jump'">
      <label>移動量の下限 (Å)<input v-model.number="threshold" type="number" min="0.01" step="0.1"></label>
      <p class="minor">セル原点の移動・一様伸縮を含む変位です。連続座標のない周期系では分率座標で各軸の移動が半セル未満と仮定します。熱振動との区別は前後の配位から確認してください。</p>
     </template>
     <p class="minor" v-if="eventType">連続する保存フレームの候補（最大20件）。選択すると追加・除外と原子数上限をリセットします。</p>
     <div class="events" v-if="eventType">
      <button class="action" v-for="(e,j) in candidatesByType.slice(0,20)" :key="j" @click="pickEvent(e)">F{{e.i-1}} → {{e.i}}　{{e.text}}</button>
      <span v-if="!candidatesByType.length">該当なし</span>
     </div>
    </details>
    <h3>切り出す原子</h3>
    <label v-if="pair">選択範囲<select v-model="region"><option value="union">始点か終点で半径内（和集合）</option><option value="initial">始点で半径内</option></select></label>
    <div class="row" v-if="shells.length"><button v-for="(r,i) in shells" :key="r" class="action" @click="radius=r">第{{i+1}}近接まで · {{r}} Å</button></div>
    <p class="minor" v-if="shells.length">始点の最短距離の3倍以内で、距離順に 0.28 Å 以上の空きがある箇所を境界とした目安です。半径は編集できます。</p>
    <div class="row"><button class="action" v-for="r in [2,4,6,8]" :key="r" :aria-pressed="radius===r" @click="radius=r">{{r}} Å</button></div>
    <div class="controls">
     <label>半径 (Å)<input type="number" min="0" max="20" step=".1" v-model.number="radius"></label>
     <label>周期像の間隔 (Å)<input type="number" min="2" max="20" step=".5" v-model.number="gap"></label>
    </div>
    <label>近い順に絞る（中心を含む）<input type="number" min="1" max="24" v-model.number="limit" placeholder="空欄で半径内の全原子"></label>
    <div class="row"><button class="action" v-for="n in [4,6,8,12,16,24,'']" :key="n" :aria-pressed="limit===n" @click="limit=n">{{n||'全て'}}</button></div>
    <div class="controls">
     <label>必ず含める ID<input v-model="include" data-share-text aria-label="必ず含める ID" placeholder="例　167, 241"></label>
     <label>除外する ID<input v-model="exclude" data-share-text aria-label="除外する ID" placeholder="カンマ区切り"></label>
    </div>
    <button class="action" v-if="ring?.length" @click="addRing(ring)">表示中の環を追加</button>
    <p class="minor">上限を指定すると中心・追加 ID を優先し、範囲内の近い原子から採用します。和集合では両端の短い方の距離を使います。</p>
    <template v-if="pair">
     <div class="controls">
      <label>結合の判定距離 (Å)<input type="number" min=".1" step=".1" v-model.number="cut"></label>
      <label>外周原子<select v-model="pin"><option :value="false">全原子を可動</option><option :value="true">外周を始点に固定</option></select></label>
      <label v-if="pin">可動半径 (Å)<input type="number" min=".1" :max="radius" step=".1" v-model.number="active"></label>
     </div>
     <p class="minor">{{pin?'両端とも可動半径の外にある原子の平均移動を除き、その原子を始点座標に固定します。':'中心を重ねて同じ原子 ID を共通セルに配置します。'}}</p>
    </template>
   </section>
   <section class="answers" data-playback>
    <p v-if="result.error" class="problem" role="alert">{{result.error}}</p>
    <template v-else>
     <h2>{{symbol}} #{{atoms[center].key}} · {{result.members.length}} / {{result.count}} 原子</h2>
     <div class="row">
      <button v-for="({i},j) in selection.rows" :key="i" class="action" :aria-pressed="view===j" @click="view=j">{{j?'終状態':'初状態'}} F{{i}}</button>
      <button data-bs-export class="action" @click="download('local-F'+selection.rows[view].i+'.vasp',result.texts[view])">POSCAR ↓</button>
     </div>
     <p class="minor">セル {{result.lengths.map(x=>x.toFixed(2)).join(' × ')}} Å · {{frames[0].L||box?'周期境界を考慮':'非周期データ'}}</p>
     <p v-if="pair" class="minor">可動 {{result.mobile.filter(Boolean).length}} · 固定 {{result.metadata.fixed.length}} {{result.metadata.fixed.map(x=>'#'+x).join(' ')}} {{pin&&!result.metadata.fixed.length?'（固定原子なし、中心で整列）':''}}</p>
     <ClusterCompare v-if="pair&&result.members.length<=96" :model="result" :cut="Number(cut)"/>
     <Structure v-else-if="result.members.length<=256" :p="preview" compact/>
     <details><summary>原子 ID と初状態での中心からの距離</summary>
      <div class="members"><div v-for="a in result.members" :key="a.key">{{a.el}} #{{a.key}}　{{a.distance.toFixed(3)}} Å</div></div>
     </details>
     <p v-if="check.error||issue" class="problem" role="alert">{{issue||check.error}}</p>
     <p v-if="check.mb" class="minor">PBE · 200 eV · Γ 点で推定 {{check.mb}} MB / 点</p>
     <p v-if="check.large" class="problem">200 eV では推定 300 MB を超えます。半径・原子数や計算条件を見直してください。</p>
     <div class="row">
      <button v-if="pair" class="action run" :disabled="!!check.error" @click="send('neb')">2点を反応経路へ · NEB</button>
      <button class="action" @click="send('feff')">選択した点を XAFS へ</button>
      <button class="action" :class="{run:!pair}" :disabled="!!check.error" @click="send('dft')">{{pair?'選択した点を DFT へ':'電子状態を計算 · DFT'}}</button>
      <button class="action" @click="send('crystal')">結晶構造Viewer で開く</button>
     </div>
     <p class="minor">切断面を持つ局所モデルです。表面の未結合手や周期像の影響を受けます。MD の瞬間構造が安定な端点か確認してください。</p>
    </template>
   </section>
  </div>
 </div>
</template>
<style scoped src="./tools.css"></style>
<style scoped src="./path-lab.css"></style>
<style scoped>
.cluster{margin:22px 0;scroll-margin-top:125px}
.cluster .controls,.cluster .row{margin:10px 0}
.cluster label{min-width:0}
.cluster h3{font-size:15px;font-weight:650;margin-top:18px}
.events{display:grid;gap:4px;max-height:215px;overflow:auto}
.members{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));font-size:13px;max-height:180px;overflow:auto}
</style>
