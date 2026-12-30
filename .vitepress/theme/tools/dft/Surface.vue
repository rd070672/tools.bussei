<script setup>
import {downloadResult} from '../../measure.mjs'
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import {toRefs} from 'vue'
import {frame,fold} from './zone.mjs'
import {sample,surface} from './surface.mjs'
const props=defineProps({r:Object})
const canvas=ref()
const view=props.r.analysis.view.surface
const {offset,band,first,rainbow}=toRefs(view)
const source=computed(()=>props.r)
const grid=computed(()=>sample(source.value))

const edgesNear=computed(()=>{
  const bands=grid.value?.bands||[]
  const low=bands.filter(t=>t.max<=0&&t.min<t.max).sort((a,b)=>b.max-a.max)[0]
  const high=bands.filter(t=>t.min>=0&&t.min<t.max).sort((a,b)=>a.min-b.min)[0]
  return [low&&Math.max(low.min*.5+low.max*.5,low.max-.6),high&&Math.min(high.min*.5+high.max*.5,high.min+.6)]
})
const maxE=computed(()=>Math.ceil(Math.max(3,...edgesNear.value.filter(Number.isFinite).map(Math.abs))))
function restore(){az=view.az=.68;el=view.el=.52;drag=null;draw()}
const zone=computed(()=>frame(props.r.p,first.value))
const triangles=computed(()=>fold(surface(grid.value,offset.value,band.value),zone.value.planes))
const hue=b=>props.r.p.spin?(b>=props.r.nb?22:208):(199+b*137)%360
const active=computed(()=>grid.value?.bands.filter(t=>t.min<offset.value&&t.max>=offset.value)||[])
const label=b=>(props.r.p.spin?(b>=props.r.nb?'↓ ':'↑ '):'')+'#'+(b%props.r.nb+1)
let observer,theme,drag
let {az,el}=view
function move(e){
  if(!drag)return
  az=view.az=drag.a+.012*(e.clientX-drag.x);el=view.el=drag.e-.012*(e.clientY-drag.y);draw()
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
  let min=Infinity,max=-Infinity
  const faces=triangles.value.map(({b,v,speed})=>{
    min=Math.min(min,speed);max=Math.max(max,speed)
    const pts=v.map(project)
    return {b,pts,speed,z:pts[0][2]+pts[1][2]+pts[2][2]}
  }).sort((a,b)=>a.z-b.z)
  ctx.lineWidth=.65
  for(const {b,speed,pts:[a,u,v]} of faces){
    const [x,y,z]=u.map((t,i)=>t-a[i]),[l,m,n]=v.map((t,i)=>t-a[i])
    const i=y*n-z*m,j=z*l-x*n,k=x*m-y*l
    const light=Math.abs((-.35*i-.5*j+.79*k)/(Math.hypot(i,j,k)||1))
    const ratio=max>min?(speed-min)/(max-min):.5
    ctx.fillStyle=ctx.strokeStyle=rainbow.value?'hsl('+(240*(1-ratio))+' 90% '+(40+14*light)+'%)':'hsl('+hue(b)+' 71% '+(28+46*light)+'%)'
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
  if(rainbow.value&&faces.length){
    const x=W/2-58,y=H-21,g=ctx.createLinearGradient(x,0,x+116,0)
    for(let i=0;i<=6;i++)g.addColorStop(i/6,'hsl('+(240-40*i)+' 90% 49%)')
    ctx.fillText('|v| (10⁶ m/s)',W/2,y-5)
    ctx.fillText((min/1e6).toFixed(3),x-27,y+9)
    ctx.fillText((max/1e6).toFixed(3),x+143,y+9)
    ctx.fillStyle=g;ctx.fillRect(x,y,116,10)
  }else ctx.fillText((r.p.spin?'↑ blue   ↓ orange    ':'')+(band.value<0?active.value.map(t=>label(t.b)).join('  '):label(band.value)),W/2,H-10,W-10)
}
function table(){
  const rows=['spin,band,E_minus_mu_eV,speed_m_s,'+[1,2,3].flatMap(i=>['x','y','z'].map(k=>'k'+k+i+'_inv_A')).join(',')]
  for(const {b,v,speed} of triangles.value)rows.push([props.r.p.spin?(b<props.r.nb?'up':'down'):'both',b%props.r.nb+1,offset.value,speed,...v.flat()].join(','))
  return rows.join('\n')
}
function save(csv=false){
  const a=document.createElement('a')
  a.download=props.r.p.material+'-surface-'+offset.value.toFixed(4)+(csv?'.csv':'.png')
  if(csv){
    a.href=URL.createObjectURL(new Blob([table()],{type:'text/csv'}))
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }else a.href=canvas.value.toDataURL()
  downloadResult(a)
}
watch(()=>props.r.levels,()=>{band.value=-1})
watch(offset,()=>{if(!active.value.some(t=>t.b===band.value))band.value=-1})
watch([triangles,rainbow],draw,{flush:'post'})
onMounted(()=>{
  observer=new ResizeObserver(draw);observer.observe(canvas.value.parentElement)
  theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  draw()
})
onBeforeUnmount(()=>{observer?.disconnect();theme?.disconnect()})
defineExpose({save,table,hasSurface:computed(()=>!!triangles.value.length)})
</script>
<template>
  <div class="surface">
    <div class="controls">
      <label>E − μ = {{offset.toFixed(2)}} eV<input type="range" v-model.number="offset" :min="-maxE" :max="maxE" step=".01"></label>
      <button class="action" @click="offset=0">E = μ</button>
      <select v-model="first" aria-label="Reciprocal cell"><option :value="true">第一ブリルアンゾーン</option><option :value="false">逆格子の原始胞</option></select>
      <select v-model="band" aria-label="Band"><option :value="-1">全バンド</option><option v-for="t in active" :value="t.b" :key="t.b">{{label(t.b)}}</option></select>
      <select v-model="rainbow" aria-label="Surface color"><option :value="false">バンド別</option><option :value="true">速度 |v| · Rainbow</option></select>
      <button class="action" @click="restore">向きを戻す</button>
    </div>
    <canvas ref="canvas" @pointerdown="down" @pointermove="move" @lostpointercapture="drag=null" aria-label="3D Fermi surface"/>
    <p v-if="!grid" class="hint">Γ 点だけでは面を生成できません。上のボタンでk点を増やしてください。</p>
    <template v-else-if="!triangles.length">
      <p class="hint" v-if="!offset&&edgesNear.every(Number.isFinite)">この格子では化学ポテンシャルを横切る面がありません。半導体のギャップ内にはフェルミ面がありません。粗い格子では交差を見落とす場合もあります。</p>
      <p v-else class="hint">このエネルギーでは等値面が見つかりません。エネルギーまたは格子分割を変えてください。</p>
    </template>
    <div v-if="grid&&!grid.bands.some(t=>t.min<0&&t.max>0)" class="controls">
      <button v-for="(v,i) in edgesNear" :key="i" v-show="Number.isFinite(v)" class="action" @click="offset=v;band=-1">{{i?'伝導帯側の等エネルギー面':'価電子帯側の等エネルギー面'}}</button>
    </div>
    <p v-if="rainbow" class="hint">各頂点で群速度の大きさを補間し、三角形ごとの平均値を青から赤で表示します。色の範囲は表示中の面に合わせます。</p>
    <div v-if="triangles.length" class="controls">
      <button v-for="t in active" :key="t.b" class="action" :aria-pressed="band===t.b" @click="band=band===t.b?-1:t.b">
        <i v-if="!rainbow" :style="{background:'hsl('+hue(t.b)+' 71% 53%)'}"/>{{label(t.b)}}
      </button>
      <span>番号は各波数でエネルギーの低い順に数えたバンド番号です。</span>
    </div>
    <p v-if="!zone.planes.length" class="hint">枠は逆格子の基本ベクトルが張る原始胞です。軸は必ずしも直交しません。</p>
    <p class="hint">ドラッグで回転できます。粗い格子の補間では小さなポケットを見落とす場合があります。</p>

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
