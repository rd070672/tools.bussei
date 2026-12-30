<script setup>
import {downloadResult} from '../../measure.mjs'
import {axisViews,axisVector,angles} from '../axis-views.mjs'
function setAxis(indices){
 const [az,el]=angles(axisVector(indices,field.value.axes))
 Object.assign(state,{az,el})
}
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import {densityField,section,densityGrid,isoFaces} from './density.mjs'
import {transform} from './crystal.mjs'
const props=defineProps({r:Object,view:Object,mode:String,title:String})
const state=props.view
const canvas=ref(),readout=ref('')
const solid=computed(()=>(props.mode||state.mode)==='3D')
const field=computed(()=>densityField(props.r,state.primitive,state.magnetic))
const cut=computed(()=>section(field.value,state.axis,state.position))
const grid=computed(()=>densityGrid(field.value))
const level=computed(()=>state.percent*grid.value.peak/100)
const faces=computed(()=>isoFaces(grid.value,level.value,state.magnetic))
const number=x=>Number(x.toPrecision(4))
const planeNames=['bc','ac','ab']
let probe,drag,resize,theme
function rgb(t){
 const u=Math.min(1,Math.sqrt(Math.abs(t)))
 if(state.magnetic)return (t<0?[41,87,193]:[202,51,21]).map(x=>245+(x-245)*u)
 return u<.5?[18,23+335*u,70+225*u]:[18+454*(u-.5),191+90*(u-.5),183-236*(u-.5)]
}
function line(c,a,b,color,width=1){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke()
}
function label(c,name,x,y){
 c.font='bold 12px system-ui'
 c.strokeStyle='#152742';c.lineWidth=3;c.strokeText(name,x,y+4)
 c.fillStyle='white';c.fillText(name,x,y+4)
}
const image=computed(()=>{
 const {point}=cut.value
 const size=300,data=new Float64Array(size*size)
 let max=0
 for(let v=0;v<size;v++)for(let u=0;u<size;u++){
  const t=field.value.at(point((u+.5)/size,1-(v+.5)/size))
  data[u+size*v]=t
  max=Math.max(max,Math.abs(t))
 }
 const tile=document.createElement('canvas')
 tile.width=tile.height=size
 const c=tile.getContext('2d'),pixels=c.createImageData(size,size)
 data.forEach((t,i)=>pixels.data.set([...rgb(max?t/max:0),255],4*i))
 c.putImageData(pixels,0,0)
 return {tile,max}
})
function drawPlane(c,W,H,ink){
 const {width,height,skew,point,i,j,spacing}=cut.value,{tile,max}=image.value
 const scale=Math.min((W-74)/(width+Math.abs(skew)),(H-148)/height)
 const L=(W-scale*(width+skew))/2,B=(H-10+scale*height)/2
 const xy=(u,v)=>[L+scale*(width*u+skew*v),B-scale*height*v]
 const a=xy(0,0),b=xy(1,0),d=xy(0,1)
 c.save()
 c.transform(scale*width,0,-scale*skew,scale*height,...d)
 c.drawImage(tile,0,0,1,1);c.restore()
 c.fillStyle=ink
 c.fillText(planeNames[state.axis]+'   ·   '+'uvw'[state.axis]+' = '+number(state.position)+'   ·   ⊥ '+number(spacing*state.position)+' Å',W/2,41,W-10)
 c.fillText('abc'[i]+'  '+number(width)+' Å →',(a[0]+b[0])/2,B+24)
 c.save();c.translate((a[0]+d[0])/2-15,(a[1]+d[1])/2);c.rotate(Math.atan2(-height,skew))
 c.fillText('abc'[j]+'  '+number(Math.hypot(height,skew))+' Å →',0,0,Math.max(60,scale*Math.hypot(height,skew)))
 c.restore()
 if(state.atoms)for(const site of field.value.shape.sites){
  if(Math.abs(site.frac[state.axis]-state.position)<1e-5)label(c,site.symbol,...xy(site.frac[i],site.frac[j]))
 }
 const left=W*.15,span=W*.7
 for(let u=0;u<180;u++){
  c.fillStyle='rgb('+rgb(state.magnetic?2*u/179-1:u/179).join(',')+')'
  c.fillRect(left+span*u/180,H-33,span/180+1,9)
 }
 c.fillStyle=ink;c.fillText('e/Å³',W/2,H-5)
 c.fillText(state.magnetic?-number(max):0,left,H-5);c.fillText(number(max),left+span,H-5)
 probe=(x,y)=>{
  const v=(B-y)/scale/height,u=((x-L)/scale-skew*v)/width
  if(Math.min(u,v)<0||Math.max(u,v)>1)return ''
  const f=point(u,v),xyz=transform(field.value.axes,f)
  return 'xyz = ('+xyz.map(number).join(', ')+') Å　·　'+(state.magnetic?'Δn':'n')+' = '+number(field.value.at(f))+' e/Å³'
 }
}
function drawSolid(c,W,H,ink){
 const {az,el}=state
 const {center,corners,lines,sites}=field.value.shape
 const radius=Math.max(...corners.map(p=>Math.hypot(...p.map((t,i)=>t-center[i]))))
 const scale=state.zoom*Math.min(W-32,H-98)/(2*radius)
 c.save();c.beginPath();c.rect(0,50,W,H-50);c.clip()
 function project(p){
  const [x,y,z]=p.map((t,i)=>t-center[i])
  const u=x*Math.cos(az)-y*Math.sin(az),v=x*Math.sin(az)+y*Math.cos(az)
  return [W/2+scale*u,H/2+10+scale*(v*Math.sin(el)-z*Math.cos(el)),scale*(-v*Math.cos(el)-z*Math.sin(el))]
 }
 const mesh=faces.value.map(f=>{
  const pts=f.v.map(project)
  return {pts,negative:f.negative,z:pts[0][2]+pts[1][2]+pts[2][2]}
 })
 c.fillText((state.magnetic?'Δn = ±':'n = ')+number(level.value)+' e/Å³',W/2,40)
 for(const [a,b] of lines)line(c,project(a),project(b),'#8a99ad')
 for(const {pts:[a,b,d],negative} of mesh.sort((a,b)=>a.z-b.z)){
  const [x,y,z]=b.map((t,i)=>t-a[i]),[u,v,w]=d.map((t,i)=>t-a[i])
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  const light=32+41*Math.abs((-.28*nx-.4*ny+.87*nz)/(Math.hypot(nx,ny,nz)||1))
  c.fillStyle=c.strokeStyle='hsl('+(state.magnetic?(negative?221:12):173)+' 65% '+light+'%)'
  c.lineWidth=.65;c.beginPath();c.moveTo(...a.slice(0,2));c.lineTo(...b.slice(0,2));c.lineTo(...d.slice(0,2));c.closePath();c.fill();c.stroke()
 }
 if(state.atoms3D)for(const site of sites)label(c,site.symbol,...project(site.xyz))
 c.restore()
 for(let i=0;i<3;i++){
  const p=project(corners[1<<i]),q=project(corners[0])
  const n=scale*Math.hypot(...field.value.shape.axes[i])
  const dx=(p[0]-q[0])/n,dy=(p[1]-q[1])/n
  const color=['#e46552','#28a270','#557deb'][i]
  line(c,[39,H-40],[39+24*dx,H-40+24*dy],color,2)
  c.fillStyle=color;c.fillText('abc'[i],39+33*dx,H-37+33*dy)
 }
 c.fillStyle=ink
 if(!mesh.length)c.fillText('∅',W/2,H/2)
}
function draw(){
 const el=canvas.value,W=el?.clientWidth
 if(!W)return
 const H=Math.max(360,Math.min(495,W*.78))
 el.width=2*W;el.height=2*H;el.style.height=H+'px'
 const c=el.getContext('2d'),style=getComputedStyle(el)
 c.scale(2,2);c.fillStyle=style.getPropertyValue('--vp-c-bg');c.fillRect(0,0,W,H)
 c.textAlign='center';c.font='13px system-ui';c.fillStyle=style.color
 c.fillText(props.title,W/2,18,W-12)
 probe=null;readout.value=''
 if(solid.value)drawSolid(c,W,H,style.color)
 else drawPlane(c,W,H,style.color)
}
function down(e){
 if(!solid.value){move(e);return}
 canvas.value.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,az:state.az,el:state.el}
}
function move(e){
 if(probe)readout.value=probe(e.offsetX,e.offsetY)
 if(!drag)return
 state.az=drag.az+.012*(e.clientX-drag.x)
 state.el=Math.max(-1.57,Math.min(1.57,drag.el+.012*(e.clientY-drag.y)))
}
function save(){
 const a=document.createElement('a')
 a.href=canvas.value.toDataURL();a.download=props.r.p.material+'-density-'+state.mode+'.png';downloadResult(a)
}
watch([state,()=>props.title],draw,{deep:true,flush:'post'})
onMounted(()=>{
 resize=new ResizeObserver(draw);resize.observe(canvas.value.parentElement)
 theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
 draw()
})
onBeforeUnmount(()=>{resize?.disconnect();theme?.disconnect()})
defineExpose({save,ready:computed(()=>!solid.value||faces.value.length>0)})
</script>
<template>
 <div class="charge">
  <div class="options">
   <button class="action" :aria-pressed="!solid" @click="state.mode='2D'">2D 断面</button>
   <button class="action" :aria-pressed="solid" @click="state.mode='3D'">3D 等値面</button>
   <select v-if="field.shape.alternate" v-model="state.primitive" aria-label="Cell">
    <option :value="false">慣用胞</option><option :value="true">原始胞</option>
   </select>
   <select v-if="r.p.spin" v-model="state.magnetic" aria-label="Density">
    <option :value="false">電子密度</option><option :value="true">スピン密度</option>
   </select>
   <button v-if="solid" class="action" :aria-pressed="state.atoms3D" @click="state.atoms3D=!state.atoms3D">元素記号</button>
   <button v-else class="action" :aria-pressed="state.atoms" @click="state.atoms=!state.atoms">元素記号</button>
  </div>
  <template v-if="!solid">
   <div class="options">
    <label>断面<select v-model="state.axis">
     <option :value="2">ab (001)</option><option :value="1">ac (010)</option><option :value="0">bc (100)</option>
    </select></label>
    <label class="slider">断面位置 · {{'uvw'[state.axis]}} = {{number(state.position)}}
     <input type="range" min="0" max="1" step="0.001" v-model.number="state.position">
    </label>
    <label>原子層に合わせる<select :value="state.position" @change="state.position=Number($event.target.value)">
     <option disabled :value="state.position" v-if="!cut.layers.some(l=>l.t===state.position)">—</option>
     <option v-for="l in cut.layers" :key="l.symbol+l.t" :value="l.t">{{l.symbol}} · {{number(l.t)}}</option>
    </select></label>
   </div>
  </template>
  <div v-else class="options">
   <label class="slider">等値面 · {{number(level)}} e/Å³
    <input type="range" v-model.number="state.percent" min="0.5" max="99" step=".5">
   </label>
   <label class="slider">× {{state.zoom.toFixed(1)}}
    <input type="range" v-model.number="state.zoom" min="1" max="4" step=".1" aria-label="Zoom">
   </label>
   <button class="action" @click="state.az=-.62;state.el=.44;state.zoom=1">視点を戻す</button>
      <button v-for="{indices,label} in axisViews" :key="label" type="button" class="action" @click="setAxis(indices)">{{label}}</button>
  </div>
  <canvas ref="canvas" :class="{solid}" @pointerdown="down" @pointermove="move" @lostpointercapture="drag=null" :aria-label="title"/>
  <p v-if="!solid" class="hint probe">{{readout||'図に触れると実空間の位置と密度を表示します。'}}</p>
  <p v-if="!solid" class="hint">u, v, w は表示セルの a, b, c に沿う分率座標です。原点は原子構造図と共通で、⊥ は原点から断面までの距離です。色は密度の絶対値の平方根で変化します。</p>
  <p v-else class="hint">ドラッグで回転します。表示用の格子に補間した等値面です。小さなピークを見落とす場合があります。</p>
  <p v-if="state.magnetic" class="hint">赤はスピン密度が正、青は負の領域です。</p>
 </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.options{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.options select{width:auto;max-width:100%}
.options label{display:grid;min-width:0;gap:4px;font-size:14px}
.slider{flex:1 1 160px}
.action[aria-pressed=true]{color:var(--vp-c-bg);background:var(--accent)}
canvas{display:block;width:100%;cursor:crosshair}
.solid{touch-action:none;cursor:grab}
.probe{text-align:center;font-variant-numeric:tabular-nums}
</style>
