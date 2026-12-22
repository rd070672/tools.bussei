export const increments=[1,5,10,20,50]
export const alloys={
  FeCo:{key:'co',end:'endCo',step:'stepCo',element:'Co',symbol:'FeCo',label:'Co (at%)',site:0,from:'Fe',to:'Co'},
  Co2MnGeGa:{key:'ga',end:'endGa',step:'stepGa',element:'Ga',symbol:'Ge/Ga',label:'Ga / (Ge + Ga) (%)',site:1,from:'Ge',to:'Ga'}
}
export function compositionDefaults(material){
  const spec=alloys[material]
  return spec?{[spec.key]:0,[spec.end]:100,[spec.step]:material==='Co2MnGeGa'?20:5}:{}
}
export function validComposition(p){
  const spec=alloys[p.material]
  if(!spec)return p.task!=='alloy'
  const start=p[spec.key],end=p[spec.end]
  return Number.isInteger(start)&&start>=0&&start<=100&&(p.task!=='alloy'||
    (Number.isInteger(end)&&end>=start&&end<=100&&increments.includes(p[spec.step])))
}
export function compositions(p){
  if(!validComposition(p)||!alloys[p.material])throw Error('input')
  const {key,end,step}=alloys[p.material],rows=[]
  for(let x=p[key];x<p[end];x+=p[step])rows.push({...p,[key]:x})
  return [...rows,{...p,[key]:p[end]}]
}
export const fraction=p=>p[alloys[p.material].key]
export function compositionLabel(p){
  return alloys[p.material].element+' '+fraction(p)+(p.material==='FeCo'?' at%':'%')
}
