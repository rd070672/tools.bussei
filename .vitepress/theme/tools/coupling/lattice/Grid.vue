<script setup>
import {computed,ref,watchEffect} from 'vue'
const props=defineProps({field:Object,n:Number,limits:Array,selected:Number,binary:Boolean,active:Object})
const emit=defineEmits(['pick'])
const canvas=ref(null)
const palette=['#11385e','#248ca3','#f3f2d3','#ed9a52','#932d43']
const rgb=palette.map(x=>[1,3,5].map(k=>parseInt(x.slice(k,k+2),16)))
const range=computed(()=>{
 if(props.limits)return props.limits
 let max=0
 for(const x of props.field)max=Math.max(max,Math.abs(x))
 return [-max,max]
})
watchEffect(()=>{
 if(!canvas.value)return
 const {n,field}=props,[lo,hi]=range.value
 const ctx=canvas.value.getContext('2d')
 const img=ctx.createImageData(n,n)
 for(let i=0;i<field.length;i++){
   const z=4*Math.min(1,Math.max(0,hi===lo?.5:(field[i]-lo)/(hi-lo)))
   const k=Math.min(3,Math.floor(z))
   for(let j=0;j<3;j++)img.data[4*i+j]=props.active&&!props.active[i]?85:rgb[k][j]+(z-k)*(rgb[k+1][j]-rgb[k][j])
   img.data[4*i+3]=255
 }
 ctx.putImageData(img,0,0)
},{flush:'post'})
function pick(e){
 if(props.binary)return
 const box=e.currentTarget.getBoundingClientRect()
 const pos=t=>Math.min(props.n-1,Math.max(0,Math.floor(t*props.n)))
 emit('pick',pos((e.clientY-box.top)/box.height)*props.n+pos((e.clientX-box.left)/box.width))
}
</script>
<template>
 <div>
  <div class="map" @click="pick">
    <canvas ref="canvas" :width="n" :height="n" :style="{cursor:binary?'default':'crosshair'}"/>
    <i v-if="selected>=0" :style="{left:100*(selected%n+.5)/n+'%',top:100*(Math.floor(selected/n)+.5)/n+'%'}"/>
  </div>
  <div class="scale"><span>{{Number(range[0].toPrecision(4))}}</span><b :class="{binary}"/><span>{{Number(range[1].toPrecision(4))}}</span></div>
 </div>
</template>
<style scoped>
.map{position:relative;margin:auto;max-width:480px}
canvas{width:100%;height:auto;display:block;image-rendering:pixelated;border-radius:8px}
i{position:absolute;pointer-events:none;width:13px;height:13px;border-radius:50%;border:2px solid white;box-shadow:0 0 0 2px #152840;transform:translate(-50%,-50%)}
.scale{display:flex;align-items:center;gap:12px;font:13px var(--vp-font-family-mono);max-width:480px;margin:8px auto}
b{height:9px;flex:1;border-radius:4px;background:linear-gradient(90deg,#11385e,#248ca3,#f3f2d3,#ed9a52,#932d43)}
.binary{background:linear-gradient(90deg,#11385e 50%,#932d43 50%)}
</style>
