<script setup>
import {computed,ref,shallowRef,watch,onMounted,onBeforeUnmount} from 'vue'
import Mesh from './Mesh.vue'
import {frame,fold} from './zone.mjs'
import {sample,surface} from './surface.mjs'
const props=defineProps({r:Object})
const canvas=ref(),offset=ref(0),band=ref(-1)
const refined=shallowRef(null)
const source=computed(()=>refined.value||props.r)
const grid=computed(()=>sample(source.value))
const first=ref(true)
const zone=computed(()=>frame(props.r.p,first.value))
const triangles=computed(()=>fold(surface(grid.value,offset.value,band.value),zone.value.planes))
const hue=b=>props.r.p.spin?(b>=props.r.nb?22:208):(199+b*137)%360
const active=computed(()=>grid.value?.bands.filter(t=>t.min<offset.value&&t.max>=offset.value)||[])
const label=b=>(props.r.p.spin?(b>=props.r.nb?'↓ ':'↑ '):'')+'#'+(b%props.r.nb+1)
let observer,theme,drag
let az=.68,el=.52
function move(e){
  if(!drag)return
  az=drag.a+.012*(e.clientX-drag.x);el=drag.e-.012*(e.clientY-drag.y);draw()
}
function down(e){
  canvas.value.setPointerCapture(e.pointerId)
  drag={a:az,e:el,x:e.clientX,y:e.clientY}
}
function draw(){
  const node=canvas.value
  if(!node?.clientWidth)return
  const W=node.clientWidth,H=Math.min(510,Math.max(W*.67,340))
  node.width=2*W;node.height=2*H;node.style.height=H+'px'
  const ctx=node.getContext('2d'),style=getComputedStyle(node)
  ctx.scale(2,2);ctx.fillStyle=style.getPropertyValue('--vp-c-bg');ctx.fillRect(0,0,W,H)
  const r=source.value,{corners,edges:lines,planes}=zone.value
  const scale=Math.min(W-56,H-92)/(2*Math.max(...corners.map(x=>Math.hypot(...x))))
  function project([x,y,z]){
    const a=x*Math.cos(az)-y*Math.sin(az),b=x*Math.sin(az)+y*Math.cos(az)
    return [W/2+a*scale,H/2+10+(b*Math.sin(el)-z*Math.cos(el))*scale,(b*Math.cos(el)+z*Math.sin(el))*scale]
  }
  const box=corners.map(project)
  function edges(front){
    ctx.lineWidth=1.1;ctx.strokeStyle=style.color;ctx.globalAlpha=front ? .65 : .26;ctx.beginPath()
    for(const [i,j] of lines){
      const a=box[i],b=box[j]
      if((a[2]+b[2]>0)!==front)continue
      ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])
    }
    ctx.stroke();ctx.globalAlpha=1
  }
  edges(false)
  const faces=triangles.value.map(({b,v})=>{
    const pts=v.map(project)
    return {b,pts,z:pts[0][2]+pts[1][2]+pts[2][2]}
  }).sort((a,b)=>a.z-b.z)
  ctx.lineWidth=.65
  for(const {b,pts:[a,u,v]} of faces){
    const [x,y,z]=u.map((t,i)=>t-a[i]),[l,m,n]=v.map((t,i)=>t-a[i])
    const i=y*n-z*m,j=z*l-x*n,k=x*m-y*l
    const light=Math.abs((-.35*i-.5*j+.79*k)/(Math.hypot(i,j,k)||1))
    ctx.fillStyle=ctx.strokeStyle='hsl('+hue(b)+' 71% '+(28+46*light)+'%)'
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(u[0],u[1]);ctx.lineTo(v[0],v[1]);ctx.closePath();ctx.fill();ctx.stroke()
  }
  edges(true)
  ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillStyle=style.color
  ctx.fillText(r.p.material+' · '+r.p.xc+' · '+r.p.mesh+'³   E − μ = '+offset.value.toFixed(2)+' eV',W/2,18,W-8)
  if(planes.length)ctx.fillText('1st BZ · Γ',W/2,36)
  else for(let i=0;i<3;i++){
    const p=box[1<<i]
    ctx.fillText(['b₁','b₂','b₃'][i],p[0],p[1]-6)
  }
  ctx.fillText((r.p.spin?'↑ blue   ↓ orange    ':'')+(band.value<0?active.value.map(t=>label(t.b)).join('  '):label(band.value)),W/2,H-10,W-10)
}
function save(csv=false){
  const a=document.createElement('a')
  a.download=props.r.p.material+'-surface-'+offset.value+(csv?'.csv':'.png')
  if(csv){
    const rows=['spin,band,E_minus_mu_eV,'+[1,2,3].flatMap(i=>['x','y','z'].map(k=>'k'+k+i+'_inv_A')).join(',')]
    for(const {b,v} of triangles.value)rows.push([props.r.p.spin?(b<props.r.nb?'up':'down'):'both',b%props.r.nb+1,offset.value,...v.flat()].join(','))
    a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }else a.href=canvas.value.toDataURL()
  a.click()
}
watch(()=>props.r,()=>{offset.value=0})
watch(offset,()=>{if(!active.value.some(t=>t.b===band.value))band.value=-1})
watch(triangles,draw,{flush:'post'})
onMounted(()=>{
  observer=new ResizeObserver(draw);observer.observe(canvas.value.parentElement)
  theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  draw()
})
onBeforeUnmount(()=>{observer?.disconnect();theme?.disconnect()})
defineExpose({save,hasSurface:computed(()=>!!triangles.value.length)})
</script>
<template>
  <div class="surface">
    <div class="controls">
      <label>E − μ = {{offset.toFixed(2)}} eV<input type="range" v-model.number="offset" min="-3" max="3" step=".01"></label>
      <button class="action" @click="offset=0">E = μ</button>
      <select v-model="first" aria-label="Reciprocal cell"><option :value="true">第一ブリルアンゾーン</option><option :value="false">逆格子の原始胞</option></select>
      <select v-model="band" aria-label="Band"><option :value="-1">全バンド</option><option v-for="t in active" :value="t.b" :key="t.b">{{label(t.b)}}</option></select>
    </div>
    <canvas v-show="triangles.length" ref="canvas" @pointerdown="down" @pointermove="move" @lostpointercapture="drag=null" aria-label="3D Fermi surface"/>
    <p v-if="!grid" class="hint">Γ 点だけでは面を生成できません。下のボタンで立体格子の固有値を計算してください。</p>
    <p v-else-if="!triangles.length" class="hint">このエネルギーでは等値面が見つかりません。エネルギーまたは格子分割を変えてください。</p>
    <div v-if="triangles.length" class="controls">
      <button v-for="t in active" :key="t.b" class="action" :aria-pressed="band===t.b" @click="band=band===t.b?-1:t.b">
        <i :style="{background:'hsl('+hue(t.b)+' 71% 53%)'}"/>{{label(t.b)}}
      </button>
      <span>番号は各波数でエネルギーの低い順に数えたバンド番号です。</span>
    </div>
    <p v-if="!zone.planes.length" class="hint">枠は逆格子の基本ベクトルが張る原始胞です。軸は必ずしも直交しません。</p>
    <p class="hint">ドラッグで回転できます。粗い格子の補間では小さなポケットを見落とす場合があります。</p>
    <Mesh :r="r" @change="refined=$event;band=-1"/>
  </div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0}
.controls label{flex:1;min-width:155px}
.controls input{padding:0;accent-color:var(--accent)}
.controls select{width:auto;max-width:100%}
.controls span{font-size:13px}
.controls i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px}
.controls [aria-pressed=true]{outline:2px solid var(--accent)}
canvas{display:block;width:100%;touch-action:none;cursor:grab}
</style>
