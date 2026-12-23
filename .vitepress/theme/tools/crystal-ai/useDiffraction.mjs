import {computed,shallowRef,watch} from 'vue'
import {matcher} from '../../../../src/public/tools/crystal/phase-match.mjs'
import {referencesFor} from '../../../../src/public/tools/crystal/phase-library.mjs'
import {diffraction} from './analysis.mjs'

const light=['#7340dc','#c25509','#008173','#2064ba','#bc316e','#728210','#864d35','#087eaa']
const dark=['#c3a3ff','#ffab69','#47d5bd','#78b2ff','#fa8ac1','#c0d663','#e5a382','#60d1fa']
function color(i,isDark){
  const palette=isDark?dark:light
  return palette[i]??('hsl('+Math.round(i*137.508)%360+' 62% '+(isDark?72:41)+'%)')
}

export function useDiffraction(rows,selected,title,isDark){
  const cache=new WeakMap()
  function pattern(model){
    if(!cache.has(model)){
      try{cache.set(model,diffraction(model))}catch{cache.set(model,null)}
    }
    return cache.get(model)
  }
  const generated=computed(()=>rows.value.map((r,i)=>({
    id:i,key:r.model,model:r.model,label:title(r),
    color:color(i,isDark.value),spectrum:pattern(r.model)
  })))
  const references=computed(()=>selected.value?[...referencesFor(selected.value.model)]:[])
  const standards=computed(()=>references.value.map(({model,number},i)=>({
    id:-1-i,key:model.name,model,number,label:model.name,
    color:color(i+rows.value.length,isDark.value),spectrum:pattern(model)
  })))
  // A property search can reorder the list on completion. Keep choices on the models.
  const checked=shallowRef(new Set())
  watch(generated,(list,previous=[])=>{
    const old=new Set(previous.map(s=>s.key))
    const next=new Set(list.filter(s=>s.spectrum&&(!old.has(s.key)||checked.value.has(s.key))).map(s=>s.key))
    if(list.some(s=>old.has(s.key))){
      for(const s of standards.value)if(checked.value.has(s.key))next.add(s.key)
    }
    checked.value=next
  },{immediate:true})
  watch(standards,(list,previous)=>{
    const next=new Set(checked.value)
    for(const s of previous)if(!list.some(r=>r.key===s.key))next.delete(s.key)
    checked.value=next
  })
  const all=computed(()=>[...generated.value,...standards.value])
  const curves=computed(()=>all.value.filter(s=>s.spectrum&&checked.value.has(s.key)))
  function toggle(s){
    if(!s.spectrum)return
    const next=new Set(checked.value)
    if(next.has(s.key))next.delete(s.key)
    else next.add(s.key)
    checked.value=next
  }
  function show(list){
    checked.value=new Set(list.filter(s=>s?.spectrum).map(s=>s.key))
  }
  const primary=computed(()=>generated.value.find(s=>s.model===selected.value?.model))
  const matches=computed(()=>{
    if(!primary.value?.spectrum)return []
    const score=matcher(primary.value.spectrum.pattern)
    return all.value.filter(s=>s.spectrum&&s!==primary.value)
      .map(s=>({...s,...score(s.spectrum.pattern)})).sort((a,b)=>b.score-a.score)
  })
  return {generated,standards,curves,checked,primary,matches,toggle,show}
}
