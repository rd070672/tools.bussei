<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import {common,crystal,joints,png} from './fields.mjs'
import {fmt} from '../front/labels.mjs'
import {colors} from '../alloy/view.mjs'
import Plot from '../front/Plot.vue'
const props=defineProps({p:Object,grid:Object,row:Object,rows:Array,probe:Number,auto:Boolean})
const emit=defineEmits(['select','pick','expand'])
const {p,grid:g}=props,d=p.kind==='dft',maps=d?{...common,...crystal}:common
const canvas=ref(),key=ref('vm'),line=ref('damage'),edges=ref(false),factor=ref(d?4:1)
const values=computed(()=>props.row.fields[key.value])
const color=computed(()=>colors(values.value,['sx','sy','tau','pressure','b','d','s','ex','ey','ez','gamma'].includes(key.value)?'delta':'gradient'))
const polar=computed(()=>{
 const {c11,c12,c44}=props.row.stats,D=c11-c12
 const a=(c11+c12)/(D*(c11+2*c12)),b=.5*(1/D-1/(2*c44))
 const x=Array.from({length:181},(_,i)=>i-90)
 return {x,y:x.map(u=>1/(a-b*Math.sin(u*Math.PI/90)**2)),selected:Math.round(((p.angle+270)%180))}
})
const front=Math.round(g.nx*p.crack/100)
const axis=computed(()=>Array.from(props.row.joint?.opening||[],(_,i)=>(front+i)*p.length/g.nx))
let hits=[]
function paint(){
 if(!canvas.value)return
 const ctx=canvas.value.getContext('2d'),u=props.row.fields.u,H=p.height
 const {limits:[lo,hi],ramp}=color.value
 const shades=ramp.map(v=>'rgb('+v.join(',')+')')
 const pts=g.nodes.map(([x,y],i)=>[x+factor.value*u[2*i],y+factor.value*u[2*i+1]])
 const scale=Math.min(455/Math.max(...pts.map(a=>Math.abs(a[0]-p.length/2)),1),260/Math.max(...pts.map(a=>Math.abs(a[1]-(d?H/2:0))),1))
 const xy=pts.map(([x,y])=>[500+scale*(x-p.length/2),320-scale*(y-(d?H/2:0))])
 ctx.fillStyle='#0b1830';ctx.fillRect(0,0,1000,640);hits=[]
 for(const sign of d?[1]:[1,-1]){
   for(let i=0;i<g.cells.length;i++){
     const tri=g.cells[i].ids.map(j=>[xy[j][0],320+(xy[j][1]-320)*sign])
     const value=key.value==='tau'||key.value==='gamma'?values.value[i]*sign:values.value[i]
     ctx.beginPath();for(const a of tri)ctx.lineTo(...a);ctx.closePath()
     ctx.fillStyle=shades[Math.min(255,Math.max(0,Math.round(255*(value-lo)/(hi-lo))))]
     ctx.fill();ctx.strokeStyle=edges?'#07162a90':ctx.fillStyle;ctx.lineWidth=edges?.9:1.25;ctx.stroke()
     if(d)hits.push(tri.reduce(([x,y],q)=>[x+q[0]/3,y+q[1]/3],[0,0]))
   }
 }
 if(!d){
   for(const [i,D]of props.row.joint.damage.entries()){
     const [x,y]=xy[(front+i)*g.step]
     hits.push([x,320])
     ctx.strokeStyle='rgb('+Math.round(42+212*D)+','+Math.round(220-112*D)+',82)'
     ctx.lineWidth=Math.max(3,scale*p.length/g.nx*.67)
     ctx.beginPath();ctx.moveTo(x,Math.min(y-3,316));ctx.lineTo(x,Math.max(643-y,324));ctx.stroke()
   }
 }
 const pt=hits[props.probe]
 if(pt){
   ctx.beginPath();ctx.arc(...pt,11,0,Math.PI*2);ctx.lineWidth=6;ctx.strokeStyle='#07152d';ctx.stroke();ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke()
 }
 ctx.font='21px system-ui';ctx.fillStyle='#ebf5ff'
 ctx.fillText('X →   Y ↑     ·    '+p.length+' × '+H*(d?1:2)+' nm     ·    '+maps[key.value][0]+'   '+maps[key.value][1],30,34)
 ctx.fillText('×'+factor.value+'     ·     '+(d?'[100]  ∠ '+p.angle+'°':'D = 0   →   1'),30,615)
 if(!d){ctx.fillStyle='#2adc52';ctx.fillRect(240,601,28,12);ctx.fillStyle='#fe6c52';ctx.fillRect(276,601,28,12)}
}
function pick(e){
 const b=canvas.value.getBoundingClientRect(),x=1000*(e.clientX-b.left)/b.width,y=640*(e.clientY-b.top)/b.height
 let dist=Infinity,idx=0
 hits.forEach(([a,b],i)=>{const v=(a-x)**2+(d?(b-y)**2:0);if(v<dist){dist=v;idx=i}})
 emit('select',idx)
}
watch([color,edges,factor,()=>props.probe],paint,{flush:'post'})
onMounted(paint)
</script>
<template>
<section class="panel">
 <header><strong>FEM</strong><h2>{{d?'結晶方位と局所変形':'き裂先端と損傷分布'}}</h2><button @click="png(canvas,'FEM-'+key+'-'+row.stats.step)">PNG ↓</button><button @click="emit('expand')">⤢</button></header>
 <div class="tools"><select v-model="key" id="field"><option v-for="([t],k) in maps" :key="k" :value="k">{{t}}</option></select>
 <button :aria-pressed="edges" @click="edges=!edges">要素境界</button>
 <button :aria-pressed="auto" @click="emit('select',-1)">{{d?'最大応力点':'最大反力点'}}</button></div>
 <canvas ref="canvas" width="1000" height="640" aria-label="FEM" @pointerdown="pick" @pointermove="e=>{if(e.buttons===1)pick(e)}"></canvas>
 <div class="legend">{{fmt(color.limits[0])}} <i :style="{background:color.gradient}"></i> {{fmt(color.limits[1])}} {{maps[key][1]}}</div>
 <div class="tools"><span>変形倍率</span> ×{{factor}} <input type="range" min="0" :max="d?10:2" step=".1" v-model.number="factor"></div>
 <template v-if="d">
  <p>△ {{probe+1}} · ({{fmt(g.cells[probe].x)}}, {{fmt(g.cells[probe].y)}}) nm · {{fmt(values[probe])}} {{maps[key][1]}}</p>
  <p>図をクリックすると、最寄りの要素を固定して電子・結晶状態を追跡できます。</p>
  <Plot :title="maps[key][0]" :unit="maps[key][1]" :x="rows.map(r=>r.stats.load)" :y="rows.map(r=>r.fields[key][probe])" :selected="row.stats.step" axis="ε (%)" color="#0f9996" @pick="emit('pick',$event)"/>
  <template v-if="p.method==='dft'">
   <Plot v-bind="polar" :title="'面内ヤング率の方位依存性'" axis="θ (°)" unit="GPa"/>
   <p>E[100] = {{fmt(polar.y[90])}} GPa · E[110] = {{fmt(polar.y[135])}} GPa</p>
  </template>
 </template>
 <template v-else>
  <div class="tools"><select id="joint" v-model="line"><option v-for="([t],k) in joints" :key="k" :value="k">{{t}}</option></select>
   <span>x = {{fmt(axis[probe])}} nm</span></div>
  <p>界面は緑が健全、橙が損傷です。図の横位置または下の曲線を選ぶと、その位置の原子セルを表示します。</p>
  <Plot :title="joints[line][0]" :unit="joints[line][1]" :x="axis" :y="row.joint[line]" :selected="probe" axis="X (nm)" color="#0f9996" @pick="emit('select',$event)"/>
 </template>
</section>
</template>
<style scoped src="./panel.css"></style>