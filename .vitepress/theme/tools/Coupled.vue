<script setup>
import {ref} from 'vue'
import CoupledPanel from './CoupledPanel.vue'
defineProps({id:{type:String,required:true}})
const advanced=ref(true)
</script>

<template>
  <CoupledPanel :key="id + advanced" :id="id" :advanced="advanced" @switch="advanced=$event"/>
</template>
