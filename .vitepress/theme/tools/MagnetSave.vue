<script setup>
defineProps({label:String,plot:String,disabled:Boolean,png:Boolean})
defineEmits(['save'])
</script>
<template>
 <div class="save" :data-plot="plot" role="group" :aria-label="label+'の保存'">
  <button type="button" :disabled="disabled" :aria-label="label+' CSV'" @click="$emit('save',plot,'csv')">CSV</button>
  <button type="button" :disabled="disabled||!png" :aria-label="label+' PNG'" @click="$emit('save',plot,'png')">PNG</button>
 </div>
</template>
<style scoped>
.save{display:flex;justify-content:flex-end;gap:6px;margin:8px 0}
button{font-size:13px;font-weight:600;min-height:32px;padding:3px 12px;border-radius:6px;border:1px solid var(--line);background:var(--vp-c-bg);color:var(--accent);cursor:pointer}
button:enabled:hover{border-color:currentColor}
button:disabled{opacity:.45;cursor:default}
</style>
