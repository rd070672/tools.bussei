<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,toRefs,onMounted,onBeforeUnmount,ref,watch} from 'vue'
import {axisViews,axisVector,angles} from '../axis-views.mjs'
import {geometry} from './geometry.mjs'
const props=defineProps({p:Object,view:Object,compact:Boolean,direction:Array,viewDirections:Array})
const extraDirections=computed(()=>(props.viewDirections??[]).filter(v=>!axisViews.some(a=>a.label===v.label)))
const canvas=ref()
const state=props.view||{primitive:ref(false),links:ref(true),labels:ref(false),az:-.62,el:.44}
const {primitive,links,labels}=props.view?toRefs(state):state
const shape=computed(()=>geometry(props.p,primitive.value,props.compact&&props.p.material==='Custom'))
const colors={Pb:'#516ab0',Ti:'#189978',Zr:'#d59a32',H:'#9cabc6',Hf:'#5f9ed0',Sb:'#836ac2',Pd:'#66a7af',FeCo:'#9a529c','Ge/Ga':'#4b87b8',Cu:'#bd6936',Mn:'#b16593',Ga:'#28819c',Te:'#bf923a',Si:'#4673cf',Ge:'#507d86',C:'#46516b',Na:'#7958d8',Cl:'#239b74',Mg:'#2187b9',O:'#d74456',Fe:'#c45c37',N:'#3168dc',Al:'#7085a4',Ni:'#148684',Co:'#684cb6'}
let {az,el}=state,drag,resize,theme
function release(){drag=null}
const elements=computed(()=>[...new Set(shape.value.sites.map(x=>x.symbol))])
function view(a=-.62,b=.44){az=state.az=a;el=state.el=b;draw()}
function along(indices){
  lookAlong(axisVector(indices,shape.value.axes))
}
function lookAlong(direction){
  view(...angles(direction))
}
function move(e){
  if(!drag)return
  view(drag.az+(e.clientX-drag.x)*.012,Math.max(-Math.PI/2,Math.min(Math.PI/2,drag.el+(e.clientY-drag.y)*.012)))
}
function down(e){
  canvas.value.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,az,el}
}
function draw(){
  const node=canvas.value
  if(!node?.clientWidth)return
  const W=node.clientWidth,H=props.compact?Math.min(450,Math.max(245,Math.round(W*.72))):Math.min(430,Math.max(W*.65,300))
  node.width=W*2;node.height=H*2;node.style.height=H+'px'
  const ctx=node.getContext('2d'),style=getComputedStyle(node)
  ctx.scale(2,2);ctx.fillStyle=style.getPropertyValue('--vp-c-bg');ctx.fillRect(0,0,W,H)
  const {sites,lines,bonds,center,corners}=shape.value
  const r=Math.max(...corners.map(x=>Math.hypot(...x.map((a,i)=>a-center[i]))))
  const s=Math.min(W-52,H-(props.compact?36:74))/(2*r)
  function rotate([x,y,z]){
    const u=x*Math.cos(az)-y*Math.sin(az),v=x*Math.sin(az)+y*Math.cos(az)
    return [u,v*Math.sin(el)-z*Math.cos(el),-v*Math.cos(el)-z*Math.sin(el)]
  }
  function project(x){
    const [u,v,d]=rotate(x.map((a,i)=>a-center[i]))
    return [W/2+s*u,H/2+(props.compact?0:6)+s*v,d]
  }
  const items=[]
  for(const [a,b] of lines)items.push({a:project(a),b:project(b),wire:true})
  if(links.value)for(const {a,b} of bonds)items.push({a:project(a),b:project(b)})
  const radius=props.compact?Math.max(4,Math.min(16,52/Math.cbrt(sites.length),s*.11)):Math.max(8,Math.min(21,s*.109))
  for(const atom of sites)items.push({a:project(atom.xyz),atom})
  const depth=t=>t.b?(t.a[2]+t.b[2])/2:t.a[2]+.1
  // Short segments approximate depth ordering along bonds.
  const strokes=[]
  for(const t of items){
    if(!t.b){strokes.push(t);continue}
    const at=j=>t.a.map((v,i)=>v+(t.b[i]-v)*j/16)
    for(let i=0;i<16;i++)strokes.push({wire:t.wire,a:at(i),b:at(i+1)})
  }
  ctx.lineCap='round';ctx.textAlign='center'
  for(const {a:[x,y],b,atom,wire} of strokes.sort((a,b)=>depth(a)-depth(b))){
    if(atom){
      const color=colors[atom.symbol]||'hsl('+(elements.value.indexOf(atom.symbol)*137%360)+' 48% 46%)'
      const g=ctx.createRadialGradient(x-radius*.34,y-radius*.42,0,x,y,radius)
      g.addColorStop(0,'#ffffff');g.addColorStop(.46,color);g.addColorStop(1,'#1c3042')
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill()
      if(labels.value){
        ctx.font='bold '+Math.min(radius,13)+'px system-ui'
        ctx.lineWidth=2;ctx.strokeStyle='#182c54aa';ctx.strokeText(atom.symbol,x,y+4)
        ctx.fillStyle='white';ctx.fillText(atom.symbol,x,y+4)
      }
    }else{
      ctx.lineWidth=wire?1.3:4;ctx.strokeStyle=wire?'#8292b4':'#859eb9'
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(b[0],b[1]);ctx.stroke()
    }
  }
  if(props.direction){
    const [x,y,z]=rotate(props.direction),length=Math.min(W,H)*.39
    ctx.save()
    ctx.translate(W/2,H/2)
    ctx.rotate(Math.atan2(y,x))
    const end=length*Math.hypot(x,y)
    ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.fillStyle='#dc3859'
    ctx.beginPath()
    if(end<12)ctx.arc(0,0,6,0,Math.PI*2)
    else{
      ctx.moveTo(0,-3);ctx.lineTo(end-12,-3);ctx.lineTo(end-12,-8)
      ctx.lineTo(end,0);ctx.lineTo(end-12,8);ctx.lineTo(end-12,3);ctx.lineTo(0,3)
    }
    ctx.closePath();ctx.fill();ctx.stroke()
    ctx.restore()
    ctx.font='bold 14px system-ui';ctx.fillStyle='#dc3859'
    ctx.fillText('M'+(end<12?(z<0?' ⊙':' ⊗'):''),W/2+(length+12)*x,H/2+(length+12)*y+(end<12?24:4))
  }
  ctx.font='600 13px system-ui';ctx.fillStyle=style.color
  const lengths=shape.value.axes.map(a=>Math.hypot(...a)*props.p.a)
  const metric=lengths.map((x,i)=>'abc'[i]+' = '+Number(x.toFixed(4))).join('   ')
  if(!props.compact)ctx.fillText(props.p.material+'    '+metric+' Å',W/2,18,W-12)
  for(let i=0;i<3;i++){
    const [x,y]=rotate([+(i===0),+(i===1),+(i===2)])
    ctx.strokeStyle=ctx.fillStyle=['#e65c58','#169d82','#4888e8'][i];ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(40,H-40);ctx.lineTo(40+23*x,H-40+23*y);ctx.stroke()
    ctx.fillText('xyz'[i],40+32*x,H-36+32*y)
  }
}
function save(){
  const a=document.createElement('a')
  a.download=props.p.material+'-'+props.p.a.toFixed(4)+'-structure.png'
  a.href=canvas.value.toDataURL();downloadResult(a)
}
onMounted(()=>{
  resize=new ResizeObserver(draw);resize.observe(canvas.value.parentElement)
  theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  draw()
})
watch([shape,links,labels,()=>props.direction],draw,{flush:'post'})
onBeforeUnmount(()=>{resize?.disconnect();theme?.disconnect()})
defineExpose({save})
</script>
<template>
  <div class="crystal" :class="{compact}">
    <div class="buttons">
      <button v-if="shape.alternate" class="action" :aria-pressed="!primitive" @click="primitive=false">慣用胞</button>
      <button v-if="shape.alternate" class="action" :aria-pressed="primitive" @click="primitive=true">原始胞</button>
      <button class="action" @click="view()">視点を戻す</button>
      <button class="action" @click="along([1,0,0])">[100]</button>
      <button class="action" @click="along([0,0,1])">[001]</button>
      <button class="action" @click="along([1,1,1])">[111]</button>
      <template v-if="viewDirections">
        <button v-for="{label,m} in extraDirections" :key="label" class="action" :title="label+' 方向から見る'" @click="lookAlong(m)">{{label}}</button>
      </template>
      <button class="action" :aria-pressed="links" @click="links=!links">近接線</button>
      <button class="action" :aria-pressed="labels" @click="labels=!labels">元素記号</button>
    </div>
    <p class="hint setting" v-if="!compact&&p.material==='PdCoO2'">{{primitive?'菱面体の原始胞（計算セル）':'六方軸の慣用胞（原始胞の3倍）'}}</p>
    <canvas ref="canvas" role="img" :aria-label="p.material+' · '+p.a+' Å'" @pointerdown="down" @pointermove="move" @lostpointercapture="release"/>
    <div class="legend">
      <span v-for="e in elements" :key="e"><i :style="{background:colors[e]||'hsl('+(elements.indexOf(e)*137%360)+' 48% 46%)'}"/>{{e}}</span>
      <span v-if="!compact">原子数　{{shape.count}}</span>
    </div>
    <p v-if="!compact" class="hint">ドラッグで回転します。表示では最初の原子をセルの頂点に置いています。境界の原子は隣のセルとの共有分を差し引いて数えます。近接線は表示範囲内の最短距離の原子対を結びます。</p>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.compact{display:flex;flex-direction:column;gap:6px}
.compact canvas{order:-2;border-radius:9px}
.compact .legend{order:-1;gap:5px 12px;font-size:13px}
.compact .buttons{gap:5px}
.compact .action{padding:5px 9px;font-size:12px}
.setting{text-align:center}
.buttons,.legend{display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:8px}
.action[aria-pressed=true]{color:var(--vp-c-bg);background:var(--accent)}
canvas{display:block;width:100%;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
.legend{gap:16px;font-size:14px}
i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px}
</style>
