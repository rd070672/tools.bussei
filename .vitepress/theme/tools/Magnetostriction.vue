<script setup>
import { ref,computed } from 'vue'
import LabPanel from './LabPanel.vue'
import { evaluate } from './analysis.mjs'
import { crystals, magnetostriction, convert } from './magnetostriction.mjs'
const v=ref()
function reset(system='cubic') {
  const spec=crystals[system]
  v.value={system, stiffness:[...spec.stiffness], input:[...spec.coupling],
    inverse:false,magnet:'1 0 0',axis:'1 0 0'}
}
reset()
const spec=computed(()=>crystals[v.value.system])
const r=computed(()=>evaluate(()=>magnetostriction(v.value)))
const toggle=computed(()=>evaluate(()=>convert(v.value.system,v.value.stiffness,v.value.input,v.value.inverse)))
function reverse(inverse) {
  if(inverse===v.value.inverse || toggle.value.error)return
  v.value.input=toggle.value[inverse?'l':'b'].map(x=>Number(x.toPrecision(10)))
  v.value.inverse=inverse
}
</script>
<template>
  <LabPanel label="結晶と材料定数" :result="r" @reset="reset()">
    <template #input>
      <h3 class="sub">結晶系</h3>
      <div class="switch" role="group" aria-label="結晶系" data-share-switch>
        <button v-for="(s,id) in crystals" :key="id" :aria-pressed="v.system===id" @click="v.system!==id && reset(id)">{{ s.text }}</button>
      </div>
      <h3 class="sub">変換方向</h3>
      <div class="switch" role="group" aria-label="変換方向" data-share-switch>
        <button v-for="mode in [false,true]" :key="String(mode)" :disabled="!!toggle.error" :aria-pressed="v.inverse===mode" @click="reverse(mode)">
          {{ mode?'磁歪 → b':'b → 磁歪' }}
        </button>
      </div>
      <p class="sub">弾性定数 Cᵢⱼ（GPa）</p>
      <div class="fields">
        <label v-for="(k,i) in spec.c" :key="k">C<sub>{{ k }}</sub><input type="number" step="any" v-model="v.stiffness[i]"></label>
      </div>
      <p class="sub">{{ v.inverse?'磁歪定数（ppm）':'磁気弾性定数（MJ/m³）' }}</p>
      <div class="fields">
        <label v-for="(k,i) in (v.inverse?spec.l:spec.b)" :key="k">{{ k }}<input type="number" step="any" v-model="v.input[i]"></label>
      </div>
      <p class="hint">結晶系を選ぶと計算例の値に戻ります。変換方向を切り替えると、計算した定数を引き継ぎます。</p>
    </template>
    <template #controls>
      <h3>磁化と測定の方向</h3>
      <div class="pair">
        <label>磁化方向<input v-model="v.magnet" data-share-text></label>
        <label>測定方向<input v-model="v.axis" data-share-text></label>
      </div>
      <div class="bar">
        <button class="action" v-for="dir in ['1 0 0','0 0 1','1 1 0','1 1 1']" :key="dir"
          @click="v.magnet=v.axis=dir">{{ dir }}</button>
      </div>
      <p class="hint">直交座標 x, y, z の成分を指定します。ボタンで両方を同じ方向に設定できます。結晶方向の指数 [uvw] は、立方晶以外では直交座標に換算します。</p>
      <p v-if="v.system==='hex'" class="hint">六方晶では x を a 軸、z を c 軸とします。b 軸は a 軸から120°の方向なので「−0.5 0.8660254 0」と入力します。</p>
      <p class="hint">外部応力ゼロでの平衡値です。体積磁歪を除いた測定方向の伸びを正、縮みを負で示します。</p>
    </template>
    <slot />
  </LabPanel>
</template>
<style scoped src="./tools.css"></style>
