<script setup>
import {ref} from 'vue'
defineProps({file:Object})
defineEmits(['apply'])
const cell=ref('')
</script>
<template>
 <div class="xyz-cell" @input.stop @change.stop>
  <label>{{file.name}} · 周期セル a b c (Å)・必要に応じて α β γ (°)
   <input type="text" placeholder="5.431 5.431 5.431" v-model="cell">
  </label>
  <button class="action" type="button" :disabled="!cell.trim()" @click="$emit('apply',file,cell)">この格子で読み込む</button>
 </div>
</template>
<style scoped>
.xyz-cell{display:grid;gap:8px;overflow-wrap:anywhere;margin:10px 0}
.xyz-cell label{display:grid;gap:6px;min-width:0}
.xyz-cell input{width:100%;min-width:0}
</style>
