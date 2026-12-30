<script setup>
import {ref,watchEffect,computed} from 'vue'
const props=defineProps({frame:Object,p:Object,radius:Number})
const canvas=ref(null),yaw=ref(.49),pitch=ref(-.34),zoom=ref(1),cut=ref(1),mode=ref('types')
const focus=ref(-1),skin=ref(false)
let drag,spots=[]
const colors={types:'交換後の元素',pre:'交換前の元素',changes:'元素が変わった位置',cn:'配位数',energy:'原子エネルギー'}
const cu=24,ni=177
function reset(){
  pitch.value=-.34;yaw.value=.49;zoom.value=1;cut.value=1;skin.value=false;focus.value=-1
}
const limits=computed(()=>[Math.min(...props.frame.u),Math.max(...props.frame.u)])
watchEffect(()=>{
  if(!canvas.value)return
  const g=canvas.value.getContext('2d'),f=props.frame,{r,types,cn,u,preTypes}=f
  const w=960,h=720,scale=316*zoom.value/(props.radius+1.4)
  const c=Math.cos(yaw.value),s=Math.sin(yaw.value),a=Math.cos(pitch.value),b=Math.sin(pitch.value)
  g.clearRect(0,0,w,h)
  spots=[]
  const [lo,hi]=limits.value
  for(let i=0;i<types.length;i++){
    if(skin.value&&cn[i]>props.p.maxCN)continue
    const x=r[3*i],y=r[3*i+1],z=r[3*i+2],d=z*c-x*s,depth=d*a+y*b
    if(cut.value<1&&depth>cut.value*props.radius)continue
    const hue=mode.value==='cn'?35+165*Math.min(cn[i],12)/12:
      mode.value==='energy'?215-190*(u[i]-lo)/(hi-lo||1):
      mode.value==='changes'&&types[i]===preTypes[i]?-1:
      (mode.value==='pre'?preTypes[i]:types[i])?ni:cu
    spots.push({i,x:w/2+(x*c+z*s)*scale,y:h/2-(y*a-d*b)*scale,depth,hue,r:1.23*scale})
  }
  spots.sort((a,b)=>a.depth-b.depth)
  for(const q of spots){
    const {x,y,r,hue,depth}=q
    const shade=g.createRadialGradient(x-.34*r,y-.44*r,.02*r,x,y,r)
    const t=depth/props.radius*10
    for(const [pos,l] of [[0,85],[.24,63],[.72,40],[1,18]])
      shade.addColorStop(pos,'hsl('+hue+','+(hue<0?12:70)+'%,'+(l+t-(hue<0?16:0))+'%)')
    g.fillStyle=shade;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()
    if(q.i===focus.value){g.strokeStyle='#fff';g.lineWidth=4;g.stroke()}
  }
  g.fillStyle='#f4fbff';g.fillRect(30,683,5*scale,4);g.font='24px system-ui';g.fillText('5 Å',30,671)
})
function down(e){
  canvas.value.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,a:yaw.value,b:pitch.value}
}
function move(e){
  if(!drag)return
  yaw.value=drag.a+(e.clientX-drag.x)*.012
  pitch.value=drag.b+(e.clientY-drag.y)*.012
}
function end(e){
  if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4){
    const rect=canvas.value.getBoundingClientRect()
    const x=960*(e.clientX-rect.left)/rect.width,y=720*(e.clientY-rect.top)/rect.height
    focus.value=spots.findLast(q=>Math.hypot(x-q.x,y-q.y)<=q.r)?.i??-1
  }
  drag=null
}
</script>
<template>
  <div>
    <div class="row">
      <select v-model="mode" aria-label="原子の色">
        <option v-for="(label,key) in colors" :key="key" :value="key">{{label}}</option>
      </select>
      <label><input type="checkbox" v-model="skin"> 表面のみ</label>
      <button @click="reset">視点リセット</button>
    </div>
    <div class="stage">
      <canvas width="960" height="720" ref="canvas" @pointerdown="down" @pointermove="move" @pointerup="end" @pointercancel="drag=null" aria-label="ナノ粒子の立体表示"/>
      <strong v-if="mode==='cn'">CN 0 <i class="ramp"/> 12+</strong>
      <strong v-else-if="mode==='energy'">{{limits[0].toFixed(2)}} <i class="ramp reverse"/> {{limits[1].toFixed(2)}} eV</strong>
      <strong v-else><i/> Cu　<i class="ni"/> Ni <span v-if="mode==='changes'">　灰色は変化なし</span></strong>
    </div>
    <div class="controls">
      <label>断面<input type="range" min="-0.98" max="1" step=".01" v-model.number="cut"></label>
      <label>拡大<input type="range" min=".6" max="3" step=".05" v-model.number="zoom"></label>
    </div>
    <small v-if="focus>=0&&focus<frame.types.length">#{{focus+1}} · {{frame.preTypes[focus]?'Ni':'Cu'}} → {{frame.types[focus]?'Ni':'Cu'}} · CN {{frame.cn[focus]}} · {{frame.u[focus].toFixed(4)}} eV</small>
    <small v-else>ドラッグで回転、原子を選択して交換前後の元素と交換後のエネルギーを表示。</small>
  </div>
</template>
<style scoped src="../../tools.css"></style>
<style scoped src="../workbench.css"></style>
<style scoped>
.stage{position:relative;background:radial-gradient(ellipse at 50% 40%,#204657,#081629 79%);border-radius:14px;margin:12px 0;overflow:hidden}
canvas{display:block;width:100%;touch-action:none;cursor:grab}
strong{position:absolute;top:8px;left:14px;color:#fff;font-size:13px;pointer-events:none;background:#08162988;padding:2px 7px;border-radius:6px}
i{display:inline-block;width:11px;height:11px;border-radius:50%;background:#ff984e}
.ni{background:#46dcd6}
.ramp{background:linear-gradient(90deg,#ffa82b,#98d644,#4dc3a2,#32b2ee);width:76px;border-radius:2px}
.reverse{transform:scaleX(-1)}
.controls,.controls label{display:flex;align-items:center;gap:10px}
.controls label{flex:1;min-width:0}
.controls input{width:0;flex:1;min-width:0}
.row select{width:auto;max-width:100%;margin:0;appearance:auto}
label{font-size:13px}
.row label{display:flex;align-items:center;gap:6px;margin:0}
.row input[type=checkbox]{width:18px;height:18px;padding:0;margin:0;accent-color:var(--accent)}
</style>
