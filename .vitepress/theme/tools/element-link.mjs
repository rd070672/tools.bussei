import {onMounted} from 'vue'

// Resolve only symbols and edges in the receiving tool's own tables.
export function onElementLink(elements,apply){
 onMounted(()=>{
  const params=new URLSearchParams(location.search)
  const item=elements.find(a=>a.symbol===params.get('element'))
  if(item)apply(item,params.get('edge'))
 })
}
