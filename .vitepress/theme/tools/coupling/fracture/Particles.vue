<script setup>
import {computed,ref,reactive,onMounted,watch} from 'vue'
import {drawAtoms} from '../front/draw.mjs'
import {colors} from '../alloy/view.mjs'
import {fmt} from '../front/labels.mjs'
import {slab} from './opening.mjs'
import {png} from './fields.mjs'
import Plot from '../front/Plot.vue'
const props=defineProps({p:Object,bank:Object,row:Object,probe:Number})
defineEmits(['expand'])
const {p}=props,meta=slab(p),N=meta.N,canvas=ref(),key=ref('cn'),atom=ref(meta.free.indexOf(true)),manual=ref(-1)
const fields={cn:['配位数',''],disp:['把持層に対する変位','Å'],U:['原子ポテンシャル','eV'],delta:['原子エネルギー変化','eV']}
const rows=computed(()=>Array.from({length:props.row.stats.calls},(_,i)=>props.bank[i]))
const index=computed(()=>Math.min(rows.value.length-1,manual.value<0?Math.round(props.row.joint.maximum[props.probe]/p.bin):manual.value))
const s=computed(()=>rows.value[index.value])
const values=computed(()=>key.value==='delta'?s.value.U.map((x,i)=>x-props.bank[0].U[i]):s.value[key.value])
const scale=computed(()=>colors(values.value,key.value==='cn'?'gradient':key.value))
const view=reactive({yaw:.24,pitch:.12,zoom:1,slice:100,cut:50,radius:17})
let hits=[],drag
function paint(){
 if(!canvas.value)return
 const {box:[L,,H]}=meta,W=p.nz*p.a+Math.min(p.cap,s.value.delta+1),r=new Float64Array(N*3)
 for(let i=0;i<r.length;i+=3){
   r[i]=s.value.r[i];r[i+1]=s.value.r[i+1];r[i+2]=W/2+(s.value.r[i+2]-H/2)
 }
 hits=drawAtoms(canvas.value,p,{r},values.value,scale.value.limits,scale.value.ramp,view,atom.value,{N,box:[L,L,W],a:p.a,upright:true})
}
watch([scale,view,atom],paint,{flush:'post'})
watch(()=>props.probe,()=>{manual.value=-1})
onMounted(paint)
function pos(e){
 const b=canvas.value.getBoundingClientRect()
 return [(e.clientX-b.left)*1000/b.width,(e.clientY-b.top)*760/b.height]
}
function down(e){
 const [x,y]=pos(e)
 canvas.value.setPointerCapture(e.pointerId);drag={x,y,yaw:view.yaw,pitch:view.pitch}
}
function move(e){
 if(!drag)return
 const [x,y]=pos(e);view.yaw=drag.yaw+(x-drag.x)/175;view.pitch=drag.pitch+(y-drag.y)/175
}
function up(e){
 const [x,y]=pos(e)
 if(drag&&Math.hypot(x-drag.x,y-drag.y)<7)atom.value=hits.findLast(a=>Math.hypot(a.x-x,a.y-y)<=a.size+3)?.i??atom.value
 drag=null
}
</script>
<template>
<section class="panel">
 <header><strong>MD</strong><h2>原子層の分離</h2><button @click="png(canvas,'MD-'+key+'-'+index)">PNG ↓</button><button @click="$emit('expand')">⤢</button></header>
 <div class="tools">
  <select id="atom" v-model="key"><option v-for="([name],k) in fields" :key="k" :value="k">{{name}}</option></select>
  <button :aria-pressed="manual<0" @click="manual=-1">選択位置と同期</button>
 </div>
 <canvas ref="canvas" width="1000" height="760" aria-label="MD" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag=null"></canvas>
 <div class="legend">{{fmt(scale.limits[0])}} <i :style="{background:scale.gradient}"></i> {{fmt(scale.limits[1])}} {{fields[key][1]}}</div>
 <div class="tools"><span>厚み</span><input v-model.number="view.slice" type="range" min="5" max="100"><span>拡大率</span><input type="range" v-model.number="view.zoom" min=".5" max="3" step=".1"></div>
 <p>{{manual<0?'最大開口に近い標本':'手動選択した標本'}} · δ = {{fmt(s.delta)}} Å · {{s.time}} fs · {{fmt(s.temperature)}} K</p>
 <p>#{{atom+1}} · CN {{s.cn[atom]}} · ΔU = {{fmt(s.U[atom]-bank[0].U[atom])}} eV · {{s.connected?'上下層の経路あり':'上下層の経路なし'}}</p>
 <Plot :title="'開口と結合力'" unit="GPa" :x="rows.map(v=>v.delta)" :y="rows.map(v=>v.traction)" :other="rows.map(v=>v.net)" axis="δ (Å)" :selected="index" @pick="manual=$event"/>
 <p>破線は初期反力を引いた MD 平均、実線は FEM に渡す反力です。曲線上で原子配置を選択できます。</p>
</section>
</template>
<style scoped src="./panel.css"></style>