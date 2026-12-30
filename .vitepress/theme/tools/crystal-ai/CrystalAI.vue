<script setup>
import {downloadResult} from '../../measure.mjs'
import {runMeter,measure} from '../../measure.mjs'
const meter=runMeter()
import {axisViews,axisVector} from '../axis-views.mjs'
import SimulationFiles from '../SimulationFiles.vue'
import {file,jsonFile,plotFile,canvasPng} from '../simulation-files.mjs'
import {ref,shallowRef,shallowReactive,computed,onMounted,onBeforeUnmount,watch} from 'vue'
import {predictElastic} from './elastic.mjs'
import SunPanel from './SunPanel.vue'
import {useReference} from './useReference.mjs'
import CrystalEnergy from './CrystalEnergy.vue'
import {loadStability,stabilityMetrics,stabilityColumns,stabilityFields} from './stability.mjs'
import {energyColumns,energyFields} from './energy.mjs'
import {useData} from 'vitepress'
import ToolGuide from '../ToolGuide.vue'
import ToolFooter from '../ToolFooter.vue'
import {destinations,openStructure} from '../structure-transfer.mjs'
import {Viewer} from '../../../../src/public/tools/crystal/render.mjs'
import CrystalInfo from './CrystalInfo.vue'
import {useSymmetry} from './useSymmetry.mjs'
import {volume,crystalColumns,crystalFields} from './cellFacts.mjs'
import {supercell,limit as cellLimit,symbols,standard,systemOf,systems} from '../../../../src/public/tools/crystal/cell.mjs'
import {exportCIF,exportPOSCAR} from '../../../../src/public/tools/crystal/export.mjs'
import {useDiffraction} from './useDiffraction.mjs'
import {candidate,decoded,formula,subscript} from './analysis.mjs'
import {materials,exampleRows} from './examples.mjs'
import {spaceSymbol,withSpaceGroup} from '../../../../src/public/tools/crystal/space-symbol.mjs'
import {catalog,sampleCell,sampleLabel} from '../../../../src/public/tools/crystal/catalog.mjs'
import demo from './demo.json'
import gth from '../dft/gth.json'

import ElementField from '../ElementField.vue'
import ElementPicker from './ElementPicker.vue'
import {parseFormula,hasSubstitution,substitutions,properties,searchProperties,newTargets,validateTargets,targetLabel} from './formula.mjs'
import {prototypes,prototypeFor} from './prototypes.mjs'
import {cspSteps} from '../../../../src/public/chemeleon2/csp.mjs'
import {evaluateTargets,compareTargets,matchesTarget,descriptor,loadNetwork} from '../../../../src/public/chemeleon2/screen.mjs'
import metadata from '../../../../src/public/chemeleon2/screen-v1/manifest.json'
import {template as groupSpec,groupAtoms} from '../../../../src/public/chemeleon2/symmetry.mjs'
import {loadFavorites,updateFavorites,snapshotOf,viewerRow,sameRecord,storageKey} from './favorites.mjs'
const modes={live:'自由生成',space:'空間群から生成',formula:'化学式から生成',target:'物性から探索',examples:'構造例・お気に入り'}
const sg=ref(225),system=ref(-1),pair=ref([0,0])
const supported=metadata.elements.flatMap((x,i)=>x?[i+1]:[]).sort((a,b)=>symbols[a-1].localeCompare(symbols[b-1]))
const groupList=computed(()=>standard.filter(g=>system.value<0||systemOf(g.n)===system.value))
const groupTitle=n=>'No. '+n+'  '+spaceSymbol(n)
const siteSummary=n=>groupSpec(n).counts.map((v,i)=>v+groupSpec(n).letters[i]).join(' + ')
function changeSystem(){
  if(!groupList.value.some(g=>g.n===sg.value))sg.value=groupList.value[0].n
}
const saved=shallowRef([]),storageError=ref('')
const gallery=computed(()=>mode.value==='examples'&&material.value==='saved')
const usesGroup=computed(()=>mode.value==='space')
const hasGoals=computed(()=>mode.value==='target')
const groupFormula=computed(()=>{
  const [a,b]=pair.value
  if(!a||!b||a===b)return ''
  return subscript(formula({atoms:groupAtoms(sg.value,pair.value).map(k=>({s:symbols[k-1]}))}))
})
const chemical=ref('TiO2'),z=ref(1),steps=ref(64),limit=ref(6)
const marks=ref({}),lock=ref(false),targets=ref(newTargets())
const emptyRuns=()=>({space:[],formula:[],target:[]})
const runs=shallowRef(emptyRuns())
const formulaGroup=ref(false),spaceFormula=ref(false),guide=ref(true),choices=ref([])
const fixedFormula=computed(()=>mode.value==='formula'||(mode.value==='target'&&lock.value)||(usesGroup.value&&spaceFormula.value))
const joint=computed(()=>fixedFormula.value&&(usesGroup.value||formulaGroup.value))
const wildcard=computed(()=>hasGoals.value&&lock.value&&hasSubstitution(chemical.value))
const substitutionCount=ref(8),attemptLimit=ref(0)
function magneticExample(){
  lock.value=true;chemical.value='Fe3XTe2';z.value=2;system.value=-1;sg.value=194;formulaGroup.value=true
  targets.value=newTargets()
  targets.value[0].enabled=false
  Object.assign(targets.value[1],{enabled:true,mode:'bounds',lower:.02})
  substitutionCount.value=8
}
const guideExample=computed(()=>{
  if(!joint.value)return null
  try{return prototypeFor(sg.value,parseFormula(chemical.value,z.value).atom)}catch{return null}
})
function example(p){
  chemical.value=p.formula;z.value=p.z;system.value=-1;sg.value=p.group
  if(usesGroup.value)spaceFormula.value=true
  else formulaGroup.value=true
  guide.value=true
}

const atomCount=computed(()=>{try{return (wildcard.value?substitutions(chemical.value,z.value,supported)[0]:parseFormula(chemical.value,z.value)).atom.length}catch{return '—'}})
const {frontmatter,isDark}=useData()
const mode=ref('live'), material=ref('TiO2'), count=ref(2), n=ref(6), seed=ref(43)
const index=ref(1), frame=ref(10), playing=ref(false), repeat=ref(true)
const canvas=ref(), colors=ref([]), busy=ref(false), progress=ref(0), message=ref(''), error=ref('')
watch([mode,chemical,z,sg,joint,guide],()=>{choices.value=[];error.value=''})
const snapshot=shallowRef(null), follow=ref(true)
const watching=computed(()=>busy.value&&follow.value)
const totalSteps=computed(()=>mode.value==='live'?50:steps.value)
const live=shallowRef(demo.map((f,i)=>({...candidate(f,42+i),origin:'live'}))), initial=live.value
const fromCatalog=computed(()=>typeof material.value==='number')
const stored=computed(()=>{
  if(gallery.value)return saved.value
  if(fromCatalog.value)return [viewerRow(sampleCell(material.value))]
  return exampleRows(material.value)
})
const rows=computed(()=>mode.value==='live'?live.value:mode.value==='examples'?stored.value:runs.value[mode.value])
const selected=computed(()=>rows.value[index.value]??rows.value[0])
const last=computed(()=>(selected.value?.frames?.length??1)-1)
const pending=computed(()=>last.value!==frame.value)
const shown=computed(()=>{
  if(watching.value){
    if(!snapshot.value)return null
    try{return decoded(snapshot.value)}catch{return null}
  }
  if(!selected.value)return null
  if(!pending.value)return selected.value.model
  try{return decoded(selected.value.frames[frame.value])}catch{return null}
})
const partial=computed(()=>selected.value?.model.atoms.some(a=>a.occ!=null))
const unnamed=computed(()=>selected.value?.model.atoms.some(a=>!symbols.includes(a.s)))
const canRepeat=computed(()=>shown.value?.atoms.length*8<=cellLimit)
const {lookup,tolerance}=useSymmetry(rows)
const energies=shallowReactive(new WeakMap())
const stability=shallowRef(null),stabilityError=ref(false)
async function prepareStability(){
  stabilityError.value=false
  try{
    stability.value=await loadStability(async path=>{
      const response=await fetch('/chemeleon2/'+path+'?v='+stabilityMetrics.sha.slice(0,12))
      if(!response.ok)throw Error('weights')
      return response.arrayBuffer()
    })
  }catch{stabilityError.value=true}
}
onMounted(prepareStability)
const estimate=(model,stats)=>stats?.distance<1?null:stability.value?.(model)
function elasticValues(model,stats){
  if(!model||model.atoms.length>20||!(stats.distance>=1)||model.atoms.some(a=>(a.occ??1)!==1))return null
  return predictElastic(model.atoms.map(a=>symbols.indexOf(a.s)+1),stats.v)
}
const elastic=computed(()=>elasticValues(selected.value?.model,selected.value?.stats))
const generatedBatch=computed(()=>mode.value!=='examples'&&rows.value!==initial)
const {checks,loading:checkingDB,load:retryDB,scan:retryStructures,verify,pending:verifying,stop:stopVerification}=useReference(rows,generatedBatch,busy)
const currentCheck=computed(()=>checks.value[index.value]??checks.value[0])
const predictor=shallowRef(null),propertiesFailed=ref(false),fallback=new WeakMap()
async function prepareProperties(){
  propertiesFailed.value=false
  try{
    const r=await fetch('/chemeleon2/screen-v1/structure.bin')
    if(!r.ok)throw Error('model')
    predictor.value=await loadNetwork(await r.arrayBuffer(),metadata.structure.sha,109,4)
  }catch{propertiesFailed.value=true}
}
onMounted(prepareProperties)
function valuesFor({model,stats,values}){
  if(values)return values
  if(!predictor.value||model.atoms.length>20||!(stats.distance>=1))return null
  if(fallback.has(model))return fallback.get(model)
  const ids=model.atoms.map(a=>symbols.indexOf(a.s)+1)
  if(ids.some(z=>!metadata.elements[z-1])||model.atoms.some(a=>(a.occ??1)!==1))return null
  const input=descriptor(ids,model.base,model.atoms.flatMap(a=>a.p))
  const v=predictor.value(input).map(x=>Math.max(0,x))
  v[3]=stats.density
  fallback.set(model,v)
  return v
}
const shownValues=computed(()=>selected.value&&valuesFor(selected.value))
const modelLink=computed(()=>{
  const m=selected.value?.model
  if(!m||partial.value||unnamed.value||m.atoms.length>20||!(selected.value.stats.distance>=1))return ''
  const cell=exportPOSCAR({...m,credit:'Bussei Tools'})
  return 'https://ai.bussei.jp/crystal-prediction#poscar='+encodeURIComponent(cell)
})
const prediction=computed(()=>estimate(selected.value?.model,selected.value?.stats))
const estimating=computed(()=>!stability.value&&!stabilityError.value)
const analyzing=computed(()=>rows.value.some(r=>!lookup(r.model)))
const unavailable=computed(()=>[...new Set(selected.value.model.atoms.filter(a=>!Object.hasOwn(gth.PBE,a.s)).map(a=>a.s))])
const fixed=(x,p=2)=>Number.isFinite(x)?x.toFixed(p):'—'
const title=r=>(r.pattern||r.origin==='discovery')?subscript(r.input)+' · Z = '+r.units:r.origin==='viewer'&&r.model.name?r.model.name:withSpaceGroup(subscript(r.info?material.value:formula(r.model)),r.info?.group??r.group)
const savedIndex=computed(()=>{
  const r=selected.value
  if(!r||gallery.value)return -1
  const record=snapshotOf(r)
  return saved.value.findIndex(a=>sameRecord(a.record,record))
})
function syncSaved(event){
  if(event&&event.key!==storageKey&&event.key!==null)return
  try{
    const previous=gallery.value?selected.value?.record:null
    saved.value=loadFavorites(window.localStorage)
    storageError.value=''
    if(gallery.value&&!saved.value.length)material.value='TiO2'
    if(previous)choose(Math.max(0,saved.value.findIndex(r=>sameRecord(r.record,previous))))
  }catch{storageError.value='このブラウザではお気に入りを読み込めません。'}
}
onMounted(()=>{syncSaved();window.addEventListener('storage',syncSaved)})
function saveFavorite(){
  if(savedIndex.value>=0){
    const i=savedIndex.value
    switchMode('examples');choose(i)
    return
  }
  try{
    saved.value=updateFavorites(window.localStorage,snapshotOf(selected.value));measure('favorite_add')
    storageError.value=''
  }catch{storageError.value='保存できませんでした。ブラウザの保存設定と空き容量を確認してください。'}
}
function removeFavorite(){
  if(!window.confirm('選択した構造をお気に入りから削除しますか？'))return
  try{
    saved.value=updateFavorites(window.localStorage,selected.value.record,true);measure('favorite_remove')
    storageError.value=''
    if(!saved.value.length)material.value='TiO2'
    choose(0)
  }catch{storageError.value='お気に入りを削除できませんでした。'}
}
const {generated,standards,curves,checked,primary,matches,toggle,show}=useDiffraction(rows,selected,title,isDark)
let view, worker, timer
function redraw(){
  if(!view)return
  if(!shown.value){colors.value=[];return}
  const current=repeat.value&&canRepeat.value?supercell(shown.value,[2,2,2]):shown.value
  // A nearly coincident pair in an early diffusion step can shrink every atom.
  const minRadiusPx=watching.value||pending.value?Math.min(9,54/Math.sqrt(current.atoms.length)):undefined
  const scene=view.set(current,{dark:isDark.value,edges:true,bonds:true,boundary:false,size:1.42,labels:false,minRadiusPx})
  colors.value=Array.from(scene.colors)
}
watch(canvas,el=>{view=el?new Viewer(el):null;redraw()},{flush:'post'})
watch([shown,repeat,isDark],redraw,{flush:'post'})
function stopPlay(){clearInterval(timer);playing.value=false}
function play(){
  if(playing.value){stopPlay();return}
  if(!pending.value)frame.value=0
  playing.value=true
  timer=setInterval(()=>{if(++frame.value>=last.value)stopPlay()},450)
}
function choose(i){
  stopPlay()
  index.value=i
  frame.value=last.value
  error.value=''
  if(!watching.value)view?.reset()
}
function switchMode(key){
  if(key==='examples')material.value=saved.value.length?'saved':'TiO2'
  mode.value=key
  message.value=''
  choose(0)
}
function terminate(){meter.end();
  worker?.terminate()
  worker=null
  snapshot.value=null
  busy.value=false
}
function reset(){
  terminate()
  live.value=initial
  runs.value=emptyRuns()
  sg.value=225;system.value=-1;pair.value=[0,0]
  count.value=2;n.value=6;seed.value=43;repeat.value=true;tolerance.value=.1
  chemical.value='TiO2';z.value=1;steps.value=64;limit.value=6
  formulaGroup.value=false;spaceFormula.value=false;guide.value=true;choices.value=[]
  targets.value=newTargets();marks.value={};lock.value=false;substitutionCount.value=8
  material.value='TiO2';mode.value='live';message.value=''
  choose(1)
}
onBeforeUnmount(()=>{terminate();stopPlay();window.removeEventListener('storage',syncSaved)})
function request(){
  const job={count:count.value,seed:seed.value,steps:steps.value}
  if(wildcard.value){
    job.pattern=chemical.value
    job.plans=substitutions(job.pattern,z.value,supported)
    job.count=Math.min(substitutionCount.value,job.plans.length)
  }
  if(!Number.isInteger(seed.value)||seed.value<0||seed.value>4294967295-job.count+1)
    throw Error('乱数シードは生成数を含めて 0～4294967295 の整数で指定してください。')
  if(mode.value==='live'){
    if(!Number.isInteger(n.value)||n.value<1||n.value>20)throw Error('原子数は 1～20 の整数で指定してください。')
    return {...job,n:n.value,steps:50}
  }
  if(fixedFormula.value&&!job.plans)Object.assign(job,parseFormula(chemical.value,z.value))
  if(joint.value){
    job.group=sg.value
    job.prototype=!!guideExample.value&&guide.value
  }else if(usesGroup.value){
    job.group=sg.value
    if(pair.value[0]&&pair.value[0]===pair.value[1])throw Error('異なる 2 元素を指定してください。')
    job.pair=pair.value.slice()
  }
  if(hasGoals.value){
    job.targets=validateTargets(targets.value)
    if(job.plans)return job
    if(job.atom){
      if(job.atom.some(k=>!metadata.elements[k-1]))throw Error('物性モデルの学習対象外の元素が含まれます。化学式モードをお使いください。')
    }else{
      const ids=metadata.elements.map((v,i)=>v?i+1:0).filter(Boolean)
      const restrict=Object.values(marks.value).includes('use')
      job.required=ids.filter(k=>marks.value[k]==='must')
      job.allowed=ids.filter(k=>marks.value[k]!=='omit'&&(!restrict||marks.value[k]))
      job.maximum=limit.value
      if(!Number.isInteger(job.maximum)||job.maximum<1||job.maximum>20)
        throw Error('原子数の上限は 1～20 の整数で指定してください。')
      if(!job.allowed.length||job.required.length>Math.min(4,job.maximum))
        throw Error('必須元素は 4 種類以内とし、使用できる元素と原子数を確認してください。')
    }
  }
  return job
}
let backend
function run(){
  if(busy.value||verifying.value)return
  let job
  try{job=request()}catch(e){error.value=e.message;message.value='';return}
  if(job.targets?.some(t=>t.key===4||t.key===5)&&!stability.value){
    error.value='エネルギー予測モデルを読み込めません。読み込み後に再試行してください。'
    return
  }
  attemptLimit.value=job.count
  choices.value=[]
  const kind=mode.value,script=kind==='live'?'generate':joint.value?'joint':'search'
  if(backend!==script)terminate()
  backend=script
  stopPlay();frame.value=last.value
  snapshot.value=null;follow.value=true
  busy.value=true;progress.value=0;error.value=''
  message.value=worker?'生成を開始します':'モデルを読み込んでいます'
  const results=[]
  const total=attemptLimit.value
  function saveRows(){
    if(kind==='live')live.value=results.slice()
    else runs.value={...runs.value,[kind]:results.slice()}
  }
  saveRows()
  const fail=()=>{meter.end('error');
    terminate()
    message.value=''
    error.value='モデルを実行できませんでした。通信環境と WebAssembly SIMD 対応を確認してください。収録例はそのまま使えます。'
  }
  try{
    worker??=script==='joint'
      ?new Worker(new URL('./joint.worker.mjs',import.meta.url),{type:'module'})
      :new Worker('/chemeleon2/'+script+'.worker.mjs',{type:'module'})
    worker.onerror=fail
    worker.onmessage=({data})=>{
      if(data.error==='multiplicity'){meter.end('error');
        busy.value=false;message.value=''
        choices.value=data.choices
        error.value=choices.value.length?'指定した式数ではワイコフ位置の多重度が合いません。':'20 原子以内で組成を満たす配置がありません。空間群または化学式を変更してください。'
        return
      }
      if(data.error==='pool'){meter.end('error');
        busy.value=false;message.value=''
        error.value='条件を満たす組成がありません。使用元素や原子数を見直してください。'
        return
      }
      if(data.error){fail();return}
      if(data.fraction!=null){
        progress.value=0.2*data.fraction
        message.value='モデルの読み込み '+Math.round(100*data.fraction)+'%'
      }else if(data.step){
        if(data.snapshot)snapshot.value={...data.snapshot,i:data.i}
        progress.value=.2+.8*(data.i+data.step/job.steps)/total
        const name=data.formula?subscript(data.formula):data.atoms?subscript(formula({atoms:data.atoms.map(k=>({s:symbols[k-1]}))})):'DDIM'
        message.value='生成中 '+(data.i+1)+' / '+total+'　'+name+' '+data.step+' / '+job.steps
        if(job.plans)message.value+='　許容範囲内 '+results.length+' / '+job.count
      }else if(data.frames){
        let row
        try{row=candidate(data.frames,data.seed)}catch{return}
        row.input=data.formula??job.formula
        if(job.plans){
          row.pattern=job.pattern
          row.units=job.plans[0].z
        }
        row.origin=kind
        if(data.prediction){
          row.values=data.prediction
          row.values[3]=row.stats.density
          row.targets=job.targets
          if(job.targets){
            const energy=job.targets.some(t=>t.key===4||t.key===5)?estimate(row.model,row.stats):null
            const moduli=job.targets.some(t=>t.key>=6)?elasticValues(row.model,row.stats):null
            Object.assign(row,evaluateTargets([...row.values,energy?.formation,energy?.above,...(moduli??[])],job.targets))
          }
        }
        if(job.plans&&!(row.match===true&&row.stats.distance>=1))return
        results.push(row)
        saveRows()
        if(results.length===1)choose(0)
      }else if(data.done){meter.end(results.length?'complete':'unconverged');
        snapshot.value=null
        busy.value=false
        if(job.targets&&results.length){
          results.sort(compareTargets)
          saveRows();choose(0)
        }
        if(job.plans){
          progress.value=1
          message.value='探索完了　'+data.attempts+' 件を試行　許容範囲内 '+results.length+' / '+job.count+' 件'
          if(!results.length)error.value='すべての条件を満たす構造はありませんでした。物性の範囲、式数 Z、空間群を確認してください。'
          return
        }
        const failed=job.count-results.length
        message.value='生成完了　'+results.length+' 件'+(failed?(script==='joint'?'　制約を満たさず除外 ':'　格子・座標の異常で除外 ')+failed+' 件':'')
        if(job.targets)message.value+='　許容範囲内 '+results.filter(r=>r.match).length+' 件'
        if(!results.length)error.value=script==='joint'?'組成・指定空間群・原子間距離を同時に満たす構造がありません。式数やシードを変更してください。':'表示できる候補がありません。シードを変えてください。'
      }
    }
    meter.start();worker.postMessage(job)
  }catch{fail()}
}
function transfer(target){
  try{
    const model=selected.value.model
    openStructure(target,partial.value||target==='rietveld'?exportCIF(model):exportPOSCAR(model),'crystal-ai')
    error.value=''
  }catch{error.value='別タブを開けません。ポップアップを許可して再度お試しください。'}
}
function candidatesCSV(){
  return ['id,cell_formula,seed,density_g_cm3,volume_A3_per_atom,min_distance_A,energy_eV_per_atom,mean_abs_moment_muB,max_force_eV_A,gap_eV,abs_mag_density_muB_A3,bulk_GPa,target_gap,tol_gap,target_mag,tol_mag,target_bulk,tol_bulk,target_density,tol_density,within_targets,steps,space_group,required_element,mode,'+crystalColumns+','+energyColumns+',min_gap,max_gap,min_mag,max_mag,min_bulk,max_bulk,min_density,max_density,'+stabilityColumns+',formula_units,site_assignment,search_formula,min_formation_eV_atom,max_formation_eV_atom,min_above_hull_meV_atom,max_above_hull_meV_atom,shear_GPa,young_GPa,poisson_ratio,min_shear,max_shear,min_young,max_young,min_poisson,max_poisson,substitution_pattern,dft_stable,unique_in_list,novel_structure,sun_mp20,reference_count,comparison_stage,mp20_structures,matching_ids,dft_above_hull_meV_atom',
    ...rows.value.map(({model,seed,stats,info,values,targets,match,frames,steps,group,required,origin,units,assignment,input,pattern},i)=>[i+1,formula(model),seed??(info?(info.seed??20261204):null),stats.density,stats.v,stats.distance,info?.energy,info?.moment,info?.force,...(valuesFor({values,model,stats})?.slice(0,3)??['','','']),...properties.flatMap((_,k)=>{
      const t=targets?.find(t=>t.key===k)
      return [t?.value,t?.tolerance]
    }),match,frames?.at(-1).step??steps??(info?256:null),group,required?symbols[required-1]:'',origin??'example',...crystalFields(model,lookup(model),tolerance.value),...energyFields(energies.get(model)),
      ...properties.flatMap((_,k)=>{
        const t=targets?.find(t=>t.key===k)
        return [t?.lower,t?.upper]
      }),...stabilityFields(estimate(model,stats)),units,assignment,(pattern||origin==='discovery')?input:'',
      ...[4,5].flatMap(key=>{
        const t=targets?.find(t=>t.key===key)
        return [t?.lower,t?.upper]
      }),...(elasticValues(model,stats)??['','','']),...[6,7,8].flatMap(key=>{
        const t=targets?.find(t=>t.key===key)
        return [t?.lower,t?.upper]
      }),pattern,...checks.value[i].flags,checks.value[i].sun,checks.value[i].records?.length,
        checks.value[i].comparison?.hull?'relaxed':(checks.value[i].comparison?.matches?'input':''),
        checks.value[i].comparison?.compared,checks.value[i].comparison?.matches?.join('|'),
        checks.value[i].comparison?.hull?.above].join(','))].join('\n')
}
function save(type){
  const {model,seed:id}=selected.value
  const link=document.createElement('a')
  const data=type==='csv'?candidatesCSV():type==='cif'?exportCIF(model,selected.value.group?standard[selected.value.group-1]:undefined):exportPOSCAR(model)
  link.download=type==='csv'?'candidates.csv':formula(model)+'-'+(id??index.value+1)+'.'+type
  link.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
  downloadResult(link);setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
const xrdPlot=ref(null)
const files=computed(()=>{
 const items=[
  file('candidates.csv','',candidatesCSV),
  jsonFile('conditions.json','条件 JSON',()=>({mode:mode.value,selected:index.value+1,formula:selected.value?.input,space_group:selected.value?.group,formula_units:selected.value?.units,site_assignment:selected.value?.assignment,substitution_pattern:selected.value?.pattern,targets:selected.value?.targets,tolerance_A:tolerance.value,wavelength_A:1.54056,fwhm_deg:.15,visible:curves.value.map(s=>s.id+1)})),
  file('structure.png','結晶構造 PNG',()=>canvasPng(canvas.value))
 ]
 rows.value.forEach(({model,group},i)=>{
  const base='candidate-'+(i+1)
  if(model.atoms.every(a=>symbols.includes(a.s)))items.push(file(base+'.cif','',()=>exportCIF(model,group?standard[group-1]:undefined)))
  if(!model.atoms.some(a=>a.occ!=null))items.push(file(base+'.vasp','',()=>exportPOSCAR(model)))
 })
 const spectra=[...generated.value,...standards.value].filter(s=>s.spectrum)
 const label=s=>(s.id<0?'参照 '+(-s.id):'候補 '+(s.id+1))+' '+s.label
 if(spectra.length)items.push(file('xrd.csv','粉末XRD CSV',()=>{
  const {curve,step}=spectra[0].spectrum.pattern
  return [['2theta_deg',...spectra.map(label)],...Array.from(curve,(_,i)=>[10+i*step,...spectra.map(s=>s.spectrum.pattern.curve[i])])]
 }))
 if(curves.value.length)items.push(plotFile('xrd.png','粉末XRD PNG',()=>xrdPlot.value,'粉末X線回折 · 2θ = 10° – 90° · Cu Kα₁',curves.value.map(s=>({label:label(s),color:s.color}))))
 if(matches.value.length)items.push(file('matches.csv','相候補の照合 CSV',()=>[['reference','peak_deg','similarity','scale'],...matches.value.map(m=>[label(m),m.spectrum.max,m.score,m.scale])]))
 return items
})
</script>
<template>
<div class="physics-tool">
  <header class="tool-hero"><div class="tool-wrap">
    <p class="tool-label">Tools</p>
    <h1>{{frontmatter.title}}</h1><p class="tool-desc">{{frontmatter.description}}</p>
  </div></header>
  <main class="tool-wrap tool-body">
    <ToolGuide @reset="reset"/>
    <h2 class="tool-heading">探索方法を選択</h2>
    <div class="switch tabs" aria-label="探索方法" data-share-switch>
      <button v-for="(label,key) in modes" :key="key" :data-mode="key" :aria-pressed="mode===key" :disabled="busy||!!verifying" @click="switchMode(key)">{{label}}</button>
    </div>
    <div class="workbench">
      <section class="editor" data-conditions>
        <template v-if="mode!=='examples'">
          <div class="bar"><h2>{{mode==='live'?'Chemeleon2':hasGoals?'目標物性':'Chemeleon-DNG'}}</h2>
            <span class="unit">{{mode==='live'?'LDM + VAE':'Alex-MP-20 · CSP'}}</span>
          </div>
          <p v-if="mode==='live'" class="hint">原子数を指定すると、AI が元素、格子、原子位置をまとめて生成します。</p>
          <fieldset :disabled="busy">
            <label v-if="usesGroup" class="check joint-toggle"><input type="checkbox" v-model="spaceFormula">化学式を指定する（三元系・四元系対応）</label>
            <template v-if="hasGoals">
              <p class="hint">物性ごとに条件を選べます。下限・上限は空欄にした側の制限がなくなります。</p>
              <button class="action" type="button" @click="magneticExample">例　Fe₃XTe₂ · No. 194 · ≥ 0.02 μB/Å³ · 最大 8 件</button>
              <div v-for="t in targets" :key="t.key" class="goal">
                <label class="check"><input v-model="t.enabled" type="checkbox">{{searchProperties[t.key].label}}<span v-if="searchProperties[t.key].unit">（{{searchProperties[t.key].unit}}）</span></label>
                <template v-if="t.enabled">
                  <div v-if="t.key<4" class="switch goal-mode" data-share-switch role="group" :aria-label="searchProperties[t.key].label">
                    <button type="button" :aria-pressed="t.mode==='center'" @click="t.mode='center'">目標値 ± 許容幅</button>
                    <button type="button" :aria-pressed="t.mode==='bounds'" @click="t.mode='bounds'">下限・上限</button>
                  </div>
                  <div v-if="t.mode==='bounds'" class="range">
                    <label>下限（以上）<input v-model.number="t.lower" type="number" :min="t.key===4?undefined:t.key===8?-1:0" :max="t.key===8?0.5:undefined" step="any" placeholder="制限なし"></label>
                    <span aria-hidden="true">～</span>
                    <label>上限（以下）<input v-model.number="t.upper" type="number" :min="t.key===4?undefined:t.key===8?-1:0" :max="t.key===8?0.5:undefined" step="any" placeholder="制限なし"></label>
                  </div>
                  <div v-else class="range">
                    <label>目標値<input v-model.number="t.value" type="number" min="0" :step="searchProperties[t.key].step"></label>
                    ±
                    <label>許容幅<input v-model.number="t.tolerance" type="number" min="0" :step="searchProperties[t.key].step"></label>
                  </div>
                </template>
              </div>
            </template>
            <template v-if="mode==='target'">
              <label class="check lock"><input type="checkbox" v-model="lock">化学式を指定する（X で元素置換）</label>
              <template v-if="!lock">
                <ElementPicker v-model="marks"/>
                <p class="hint">指定がなければ学習済みの元素から探索します。</p>
              </template>
            </template>
            <template v-if="fixedFormula">
              <label for="chemical">化学式</label>
              <input id="chemical" data-share-text v-model.trim="chemical" placeholder="例　TiO2" autocapitalize="off" spellcheck="false" maxlength="100" @keydown.enter.prevent="run">
              <p class="hint">整数の組成式を入力してください。括弧も使えます。セル全体で 20 原子までです。</p>
              <p v-if="hasGoals" class="hint">Fe3XTe2 のように入力すると、X を式に含まれない学習済みの元素で順に置換します。同じ式の X は同一元素です。</p>
              <div class="buttons presets">
                <button v-if="hasGoals" type="button" class="action" @click="chemical='Fe3XTe2';z=2">Fe₃XTe₂</button>
                <button v-for="f in ['TiO2','FePt']" :key="f" class="action" @click="chemical=f;z=1">{{subscript(f)}}</button>
              </div>
              <div class="fields">
                <label>セル内の式数 Z<input v-model.number="z" type="number" min="1" max="20" step="1"></label>
                <div>{{atomCount}} / 20 原子</div>
              </div>
              <label v-if="!usesGroup" class="check joint-toggle"><input type="checkbox" v-model="formulaGroup">空間群も指定する</label>
              <div class="buttons joint-examples">
                <button v-for="p in prototypes" :key="p.group" class="action" type="button" @click="example(p)">{{subscript(p.formula)}} · No. {{p.group}}</button>
              </div>
            </template>
            <template v-if="usesGroup||joint">
              <label>結晶系<select id="crystal-system" v-model="system" @change="changeSystem">
                <option :value="-1">すべて</option>
                <option v-for="(name,i) in systems" :key="i" :value="i">{{name}}</option>
              </select></label>
              <label>空間群<select id="space-group" v-model="sg">
                <option v-for="g in groupList" :key="g.n" :value="g.n">{{groupTitle(g.n)}}</option>
              </select></label>
              <div class="buttons presets">
                <button v-for="g in [62,82,194,225,227,229]" :key="g" class="action" @click="system=-1;sg=g">{{g}}</button>
              </div>
            </template>
            <template v-if="joint">
              <label v-if="guideExample" class="check"><input type="checkbox" v-model="guide">文献の原子配置を使う</label>
              <p v-if="guideExample&&guide" class="hint">文献の配置を基に、AI が提案した体積と座標の変化を反映します。全サイトを完全占有とします。</p>
              <p v-else class="hint">元素ごとの原子数に合うワイコフ位置を自動で探します。式数 Z は慣用胞に含まれる化学式の数です。</p>
            </template>
            <template v-if="usesGroup&&!joint">
              <div class="fields sites">
                <label v-for="(label,i) in ['元素 A','元素 B']" :key="label">{{label}}
                  <ElementField inline optional :label="label" :allowed="supported.map(k=>symbols[k-1])" :exclude="[symbols[pair[1-i]-1]]"
                    :model-value="symbols[pair[i]-1]||''" @update:model-value="pair[i]=symbols.indexOf($event)+1"/>
                </label>
              </div>
              <ElementPicker v-model:pair="pair"/>
              <p v-if="groupFormula" class="hint"><span>組成式</span>　<strong>{{groupFormula}}</strong></p>
              <p v-else class="hint">指定なしの元素は候補ごとに自動で選びます。片方だけ固定することもできます。</p>
              <p class="hint"><span>ワイコフ位置</span>　{{siteSummary(sg)}}　·　{{groupSpec(sg).counts[0]+groupSpec(sg).counts[1]}} <span>原子</span></p>
              <p class="hint">AI の提案を二元系の配置に合わせ、最後に対称操作で展開します。</p>
            </template>
            <div class="fields">
              <label v-if="mode==='live'">原子数（1～20）<input v-model.number="n" type="number" min="1" max="20" step="1"></label>
              <label v-else-if="!fixedFormula && !usesGroup">原子数の上限<input v-model.number="limit" type="number" min="1" max="20" step="1"></label>
              <label v-else>拡散ステップ<select v-model="steps"><option v-for="k in cspSteps" :key="k" :value="k">{{k}}</option></select></label>
              <label v-if="wildcard">生成数<select id="max-hits" v-model="substitutionCount"><option v-for="k in [1,2,4,8,16,32]" :key="k" :value="k">{{k}}</option></select></label>
              <label v-else>生成数<select v-model="count"><option v-for="k in [1,2,4,8]" :key="k" :value="k">{{k}}</option></select></label>
            </div>
            <p v-if="wildcard" class="hint">指定した数だけ生成し、条件を満たす候補だけを表示します。条件に合わない場合も追加生成はしません。</p>
<details class="tool-fold settings" data-fold-settings><summary>生成条件の詳細<small>シード {{seed}}</small></summary>
            <label v-if="hasGoals&&!fixedFormula">拡散ステップ<select v-model="steps"><option v-for="k in cspSteps" :key="k" :value="k">{{k}}</option></select></label>
            <label for="aiSeed">乱数シード</label>
            <div class="seed"><input id="aiSeed" aria-label="乱数シード" type="number" v-model.number="seed" min="0" max="4294967295">
              <button class="minor" @click="seed=Math.floor(Math.random()*1e9)">変更</button>
            </div>
          </details>
          </fieldset>
          <button data-bs-run v-if="!busy" class="go" :disabled="!!verifying" @click="run">{{wildcard?'条件を満たす構造を探索':'結晶構造を生成'}}</button>
          <button v-else class="go" @click="terminate();message='生成を中止しました'">生成を中止</button>
          <progress v-if="busy" :value="progress" max="1" aria-label="進捗"></progress>
          <p role="status" class="status">{{message}}</p>
          <p v-if="error" class="problem">{{error}}</p>
          <button v-if="hasGoals&&stabilityError" class="minor" @click="prepareStability">再試行</button>
          <div v-if="choices.length" class="buttons joint-examples">
            <span>多重度に合う式数</span>
            <button v-for="v in choices" :key="v" class="action" @click="z=v">Z = {{v}}</button>
          </div>
          <p v-if="mode==='live'" class="hint">初回生成時に約 123 MB のモデルを読み込みます。計算はこの端末内で行います。</p>
          <p v-else class="hint">初回は約 13 MB を読み込みます。64・128 ステップは短縮版です。原子数が増えると計算時間が長くなります。</p>
        </template>
        <template v-else>
          <div class="bar"><h2>構造例・お気に入り</h2><span class="unit">★ {{saved.length}}</span></div>
          <label>表示する構造<select id="library" v-model="material" @change="choose(0)">
            <option value="saved" :disabled="!saved.length">★ お気に入り ({{saved.length}})</option>
            <optgroup label="生成AIの構造例">
              <option v-for="f in materials" :key="f" :value="f">{{subscript(f)}}</option>
            </optgroup>
            <optgroup label="結晶構造Viewerの構造例">
              <option v-for="(_,i) in catalog" :key="i" :value="i">{{sampleLabel(i)}}</option>
            </optgroup>
          </select></label>
          <p v-if="fromCatalog" class="hint">{{selected.model.note}}</p>
          <p v-else-if="!gallery" class="hint">組成を固定して事前に生成した候補です。収録済みの組成を選んで比較できます。</p>
          <p class="hint">結晶構造Viewerと構造例・お気に入りを共有しています。お気に入りはこのブラウザに保存されます。サイトデータを消去すると削除されます。</p>
          <p v-if="!saved.length" class="hint">生成後に「お気に入りに保存」を押すと、ここで再び開けます。</p>
        </template>
        <template v-if="rows.length">
        <div class="bar result"><h2>{{mode==='live'&&live===initial?'生成例':'候補一覧'}}</h2>
          <button data-bs-export class="action" :disabled="analyzing||estimating||!!verifying||checkingDB||(!predictor&&!propertiesFailed)" @click="save('csv')">CSV 保存</button>
        </div>
        <div class="picks">
          <button v-if="busy" :aria-pressed="watching" @click="stopPlay();frame=last;follow=true">生成中の構造</button>
          <button v-for="(r,i) in rows" :key="i" :aria-pressed="!watching && index===i" @click="follow=false;choose(i)" :disabled="!!verifying">
            <small>{{i+1}}</small> {{title(r)}} <span v-if="r.seed!=null">Seed {{r.seed}} {{r.match===undefined?'':r.match?'範囲内':'範囲外'}}</span>
            <small v-if="checks[i]?.key" class="sun-mark">
              <b v-if="checks[i].sun">SUN 候補</b>
              <template v-else>
                <b v-for="(flag,k) in checks[i].flags" :key="k" :class="{yes:flag}">{{'SUN'[k]}}{{flag===null?'?':flag?'✓':'×'}}</b>
              </template>
            </small>
            <small class="sg-result">
              <b v-if="lookup(r.model)?.number">{{groupTitle(lookup(r.model).number)}}</b>
              <b v-else-if="!lookup(r.model)">解析中…</b><b v-else>空間群未判定</b>
              {{fixed(volume(r.model.base))}} Å³
            </small>
          </button>
        </div>
        </template>
        <p v-if="storageError" role="alert" class="problem">{{storageError}}</p>
      </section>
      <section v-if="!watching && !selected && mode==='live'" class="answers intro">
        <h2>Chemeleon2</h2>
        <p>原子数を指定すると、AI が元素、格子、原子位置をまとめて生成します。</p>
      </section>
      <section v-else-if="!watching && !selected && wildcard" class="answers intro">
        <h2>{{subscript(chemical)}} · Z = {{z}} <template v-if="joint">· {{groupTitle(sg)}}</template></h2>
        <p>組成からの予測で試す順序を決め、置換元素ごとに一つの構造を生成します。形成エネルギーと凸包からの距離は構造生成後に判定します。</p>
        <p>指定した数だけ生成し、条件を満たす候補だけを表示します。条件に合わない場合も追加生成はしません。</p>
      </section>
      <section v-else-if="!watching && !selected && joint" class="answers intro">
        <h2>化学式と空間群から生成</h2>
        <div class="symmetry-summary">
          <strong>{{subscript(chemical)}} · {{groupTitle(sg)}}</strong>
          <p>Z = {{z}}　·　{{atomCount}} <span>原子</span></p>
        </div>
        <p>AI が提案した構造に対称操作を適用し、組成と空間群が一致する候補を表示します。</p>
      </section>
      <section v-else-if="!watching && !selected && mode==='space'" class="answers intro">
        <h2>空間群から結晶をつくる</h2>
        <p>230 種類の空間群から 1 つを選ぶだけで生成できます。三元系・四元系では「化学式を指定する」を選んでください。</p>
        <div class="symmetry-summary">
          <strong>{{groupTitle(sg)}}</strong>
          <p>{{systems[systemOf(sg)]}}　·　{{standard[sg-1].ops.length}} <span>対称操作</span></p>
          <p><template v-for="(letter,i) in groupSpec(sg).letters" :key="i">
            {{i?'　/　':''}}<span v-if="pair[i]">{{symbols[pair[i]-1]}}</span><span v-else>指定なし</span>　{{groupSpec(sg).counts[i]}}{{letter}}
          </template></p>
        </div>
        <p>生成後の原子配置と格子が指定した空間群の全対称操作を満たすか確認します。構造の安定性は別途評価してください。</p>
      </section>
      <section v-else-if="!watching && !selected" class="answers intro">
        <h2>{{mode==='formula'?'化学式から結晶をつくる':'目標物性に近い結晶を探す'}}</h2>
        <p v-if="mode==='formula'">例えば TiO₂ で Z を 2 にすると、Ti が 2 個、O が 4 個のセルを生成します。同じ組成でもシードを変えると別の構造が得られます。</p>
        <p v-else>指定した条件に合う組成を機械学習で優先し、結晶構造を生成します。生成後に物性を再評価し、許容範囲内の候補から順に表示します。化学式を固定した場合は生成後の比較のみ行います。</p>
        <p>「結晶構造を生成」を押すと、最初の候補から順にここに表示されます。</p>
        <h3>物性推定の平均絶対誤差</h3>
        <div v-for="(prop,i) in properties.slice(0,3)" :key="i" class="property-row">
          <span>{{prop.label}}</span><strong>{{fixed(metadata.structure.mae[i],i===1?4:2)}} {{prop.unit}}</strong>
        </div>
        <p class="hint">学習組成と重ならない既知の結晶で検証した値です。体積弾性率の比較対象は別のモデルの予測値です。 <a href="#property-models">予測精度の図と学習データ</a></p>
      </section>
      <section v-else class="answers">
        <div class="bar">
          <h2 v-if="watching" class="live-heading"><span>生成中</span> {{(snapshot?.i??0)+1}} / {{attemptLimit}}　{{shown?subscript(formula(shown)):''}}</h2>
          <h2 v-else>候補 {{index+1}}　{{title(selected)}}</h2>
          <div class="buttons"><button v-if="canRepeat" class="action" @click="repeat=!repeat" :aria-pressed="repeat">{{repeat?'1 × 1 × 1 に戻す':'2 × 2 × 2 で表示'}}</button>
          <button class="action" @click="view?.reset()">視点を戻す</button>
      <button v-for="{indices,label} in axisViews" :key="label" type="button" class="action" @click="shown && view?.orient(axisVector(indices,shown.base),shown.base[2])">{{label}}</button></div>
        </div>
        <div class="stage">
          <canvas ref="canvas" v-show="shown" aria-label="結晶構造の3D表示。ドラッグで回転、ホイールで拡大縮小"></canvas>
          <p v-if="watching && !snapshot" class="loading">{{message}}</p>
          <p v-else-if="!shown" class="loading">この段階の格子を表示できません。</p>
          <div class="legend"><span v-for="[s,c] in colors" :key="s"><i :style="{background:c}"></i>{{s}}</span></div>
        </div>
        <div v-if="watching" class="stream">
          <div class="bar">
            <strong>拡散ステップ</strong>
            <span>{{snapshot?.step??0}} / {{totalSteps}}　·　Seed {{seed+(snapshot?.i??0)}}</span>
          </div>
          <progress :value="snapshot?.step??0" :max="totalSteps" aria-label="表示中の拡散ステップ"></progress>
          <p class="hint">計算途中の構造です。拡散ステップは結晶成長の時間を表しません。</p>
          <p v-if="usesGroup||joint" class="hint">途中は組成を固定した AI の提案です。最終段階で空間群の制約を適用します。</p>
          <p v-if="mode==='live'" class="hint">自由生成では途中で元素が変わることがあります。</p>
        </div>
        <template v-else>
        <div v-if="selected.frames" class="player">
          <button class="minor" @click="play">{{playing?'停止':'▶ 再生'}}</button>
          <input type="range" aria-label="生成ステップ" min="0" :max="last" step="1" v-model.number="frame" @input="stopPlay">
          <span>{{selected.frames[frame]?.step}} / {{selected.frames[last].step}}</span>
          <button class="minor" @click="stopPlay();frame=last">最終</button>
        </div>
        <p v-if="pending" class="hint">途中の復元像です。物性値と回折図は最終構造の値です。保存・転送には「最終」を押してください。</p>
        <p class="hint" v-if="selected.group">
          <span>指定空間群</span>　{{groupTitle(selected.group)}}
          <template v-if="!selected.input">　·　{{siteSummary(selected.group)}}</template>
          <span v-if="selected.assignment==='literature'">　文献配置を使用</span>
          <span v-if="selected.assignment==='automatic'">　自動配置</span>
          <span v-if="selected.units">　Z = {{selected.units}}</span>
          <span v-if="!pending">　対称操作を確認済み</span>
        </p>
        <p v-if="pending&&selected.group" class="hint">途中は組成を固定した AI の提案です。最終段階で空間群の制約を適用します。</p>
        <p class="hint" v-if="partial">色付き部分が占有率、白い扇形が空孔率を示します。部分占有は CIF で保存できます。</p>
        <p class="hint" v-if="gallery&&selected.origin==='viewer'">{{selected.model.note}}</p>
        <p class="hint" v-else-if="gallery">{{modes[selected.origin]??modes.target}}　·　Seed {{selected.seed}}　·　{{selected.steps}} <span>ステップ</span><template v-if="selected.input">　·　{{selected.input}}</template></p>
        <p class="hint" v-if="selected.origin==='discovery'">{{subscript(selected.input)}} · {{groupTitle(selected.group)}} · Seed {{selected.seed}}</p>
        <p class="hint" v-if="selected.required"><span>必須元素</span>　{{symbols[selected.required-1]}}</p>
        <div class="facts">
          <div><span>密度（g/cm³）</span><b>{{fixed(selected.stats.density)}}</b></div>
          <div><span>体積（Å³/atom）</span><b>{{fixed(selected.stats.v)}}</b></div>
          <div><span>最短距離（Å）</span><b>{{fixed(selected.stats.distance,3)}}</b></div>
        </div>
        <CrystalInfo :model="selected.model" :result="lookup(selected.model)" v-model:tolerance="tolerance"/>
        <p v-if="selected.stats.distance<1" class="problem">原子間距離が 1 Å 未満です。原子の重なりを確認してください。</p>
        <SunPanel v-if="currentCheck?.key" :key="index" :assessment="currentCheck"
          :records="currentCheck.records" :group="lookup(selected.model)?.number" :running="verifying" :disabled="busy||pending" @stop="stopVerification" @verify="verify(index,$event)" @rescan="retryStructures"
          :failed="currentCheck.failed" @retry="retryDB(currentCheck.key)"/>
        <p v-if="modelLink"><a :href="modelLink" target="_blank" rel="noopener noreferrer">この構造を Data &amp; AI で予測・比較</a></p>
        <div v-if="shownValues" class="estimates">
          <h3>生成構造の物性</h3>
          <p v-if="selected.targets && selected.input && !selected.pattern && selected.origin!=='discovery'" class="hint">化学式を固定し、生成後の物性で比較しています。</p>
          <p v-if="selected.pattern" class="hint">{{subscript(selected.pattern)}} → {{subscript(selected.input)}}</p>
          <p v-if="selected.targets" class="match">{{selected.match?'全目標が許容範囲内':'許容範囲外の目標あり'}}</p>
          <div class="property-row" v-for="(prop,k) in properties" :key="k">
            <div>{{prop.label}} <small>{{prop.unit}}</small>
              <p v-for="t in selected.targets?.filter(t=>t.key===k)" :key="t.key">
                目標 {{targetLabel(t)}}
                <span>{{matchesTarget(shownValues[k],t)?'範囲内':'範囲外'}}</span>
              </p>
            </div>
            <strong>{{fixed(shownValues[k],prop.precision)}}</strong>
          </div>
          <p class="hint">密度は生成セルの計算値です。他の 3 項目は未緩和構造に対する機械学習の推定値です。 <a href="#property-models">予測精度の図と学習データ</a></p>
        </div>
        <button v-else-if="propertiesFailed" class="minor" @click="prepareProperties">再試行</button>
        <p v-else-if="predictor&&currentCheck?.key" class="hint">構造または元素が物性モデルの対象外です。</p>
        <section v-if="elastic" class="estimates">
          <h3>弾性特性の予測</h3>
          <div class="property-row" v-for="(prop,i) in searchProperties.slice(6)" :key="prop.label">
            <div>{{prop.label}} <small>{{prop.unit}}</small>
              <p v-for="t in selected.targets?.filter(t=>t.key===i+6)" :key="t.key">
                {{targetLabel(t)}} · {{matchesTarget(elastic[i],t)?'範囲内':'範囲外'}}
              </p>
            </div>
            <strong>{{fixed(elastic[i],prop.precision)}}</strong>
          </div>
          <p class="hint">組成と原子当たり体積からの推定です。ポアソン比は予測精度が低いため参考値です。 <a href="#elastic-model">弾性モデルの検証</a></p>
        </section>
        <section v-else-if="selected.targets?.some(t=>t.key>=6)" class="hint">弾性特性を推定できません。</section>
        <section v-if="!partial&&!unnamed" class="estimates stability">
          <h3>形成エネルギーと相安定性の予測</h3>
          <p class="hint" v-for="t in selected.targets?.filter(t=>t.key===4||t.key===5)" :key="t.key">
            {{searchProperties[t.key].label}}　{{targetLabel(t)}} {{searchProperties[t.key].unit}}
            · {{!prediction?'判定不可':matchesTarget(t.key===4?prediction.formation:prediction.above,t)?'範囲内':'範囲外'}}
          </p>
          <template v-if="prediction">
            <div class="property-row">
              <div>形成エネルギー（単体基準）<p>検証時の平均絶対誤差　{{fixed(stabilityMetrics.mae[0],3)}} eV/atom</p></div>
              <strong>{{fixed(prediction.formation,3)}} eV/atom</strong>
            </div>
            <div class="property-row">
              <div>凸包からの距離<p>検証時の平均絶対誤差　{{fixed(stabilityMetrics.mae[1],1)}} meV/atom</p></div>
              <strong>{{fixed(prediction.above,1)}} meV/atom</strong>
            </div>
            <p class="hint">MP-20 の緩和済み構造で学習した最終セルの推定値です。学習範囲は凸包から 80 meV/atom 未満です。未緩和構造の不安定性を過小評価する場合があります。 <a href="#stability-model">予測の精度と限界</a></p>
          </template>
          <p v-else-if="stabilityError" class="problem">予測モデルを読み込めませんでした。 <button class="minor" @click="prepareStability">再試行</button></p>
          <p v-else-if="estimating" class="hint">予測モデルを読み込んでいます。</p>
          <p v-else class="hint">予測には学習対象の元素のみを含み、原子間距離が 1 Å 以上の 20 原子以内のセルが必要です。</p>
        </section>
        <CrystalEnergy v-if="!partial&&!unnamed" :model="selected.model" :results="energies" :missing="unavailable" :disabled="pending||busy"/>
        <div class="buttons favorite">
          <button v-if="gallery" class="minor" @click="removeFavorite">★ お気に入りから削除</button>
          <button v-else class="action" :disabled="pending||(busy&&savedIndex>=0)" @click="saveFavorite">{{savedIndex>=0?'★ 保存済み · お気に入りを開く':'☆ お気に入りに保存'}}</button>
          <small v-if="!gallery"><span>このブラウザのお気に入り</span>　{{saved.length}}</small>
        </div>
        <div class="buttons files"><strong><template v-if="selected.origin!=='viewer'"><span>未緩和</span>・</template>{{selected.model.atoms.length}} <span>{{partial?'サイト':'原子'}}</span></strong>
          <button data-bs-export class="minor" :disabled="pending||unnamed" @click="save('cif')">CIF 保存</button>
          <button data-bs-export class="minor" :disabled="pending||partial" @click="save('vasp')">POSCAR 保存</button>
        </div>
        </template>
      </section>
    </div>
    <template v-if="selected && !watching">
    <SimulationFiles name="crystal-ai" :items="files" :disabled="analyzing||estimating||!!verifying||checkingDB||(!predictor&&!propertiesFailed)||busy||pending||!shown"/>
    <section class="box">
      <div class="bar">
        <h2>粉末X線回折の比較</h2>
        <div class="buttons xrd-actions">
          <button type="button" class="action" @click="show(generated)">すべて表示</button>
          <button type="button" class="action" :disabled="!primary?.spectrum" @click="show([primary])">選択中のみ</button>
          <button type="button" class="action" :disabled="!curves.length" @click="show([])">全解除</button>
        </div>
      </div>
      <div class="xrd-legend" role="group" aria-label="粉末X線回折の凡例">
        <label v-for="s in generated" :key="s.id" :style="{'--curve':s.color}">
          <input type="checkbox" :checked="checked.has(s.key)" :disabled="!s.spectrum" @change="toggle(s)">
          <b><span>候補</span>{{s.id+1}}　{{s.label}}</b>
          <small v-if="!s.spectrum">計算不可</small>
        </label>
      </div>
      <div v-if="standards.length" class="xrd-legend refs" role="group" aria-label="参照構造">
        <label v-for="s in standards" :key="s.id" :style="{'--curve':s.color}">
          <input type="checkbox" :checked="checked.has(s.key)" :disabled="!s.spectrum" @change="toggle(s)">
          <b><span>参照</span>　{{s.label}}</b>
        </label>
      </div>
      <svg ref="xrdPlot" v-if="curves.length" viewBox="0 0 800 108" preserveAspectRatio="none" role="img" aria-label="粉末X線回折の比較">
        <path d="M0 54H800 M0 104H800" stroke="var(--line)" fill="none"/>
        <polyline v-for="s in curves" :key="s.id" :points="s.spectrum.points" transform="translate(0,4)"
          fill="none" :stroke="s.color" :stroke-dasharray="s.id<0?'5 3':undefined" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
      </svg>
      <p v-else class="empty-xrd">凡例にチェックを入れると回折図を表示します。</p>
      <div class="ticks"><span v-for="i in 9" :key="i">{{10*i}}</span></div>
      <p class="axis">2θ（°）</p>
      <p class="hint">Cu Kα₁　1.54056 Å　半値全幅 0.15°　各曲線の最大強度を 100 としています。</p>
      <div v-if="primary?.spectrum" class="identify">
        <h3>粉末XRDによる相候補の照合　<small><span>候補</span>{{primary.id+1}}　{{primary.label}}</small></h3>
        <p v-if="!standards.length" class="hint">同じ組成の参照構造は未収録です。</p>
        <div v-if="matches.length" class="table">
          <table><thead><tr><th>比較対象</th><th>空間群</th><th>最強ピーク</th><th>類似度</th><th>格子の伸縮</th></tr></thead>
          <tbody><tr v-for="m in matches" :key="m.id" :class="{active:checked.has(m.key)}">
            <td><button class="action" :aria-pressed="checked.has(m.key)" @click="toggle(m)"><template v-if="m.id>=0"><span>候補</span>{{m.id+1}}　</template>{{m.label}}</button></td>
            <td>{{m.number?'No. '+m.number:lookup(m.model)?.number?groupTitle(lookup(m.model).number):'—'}}</td>
            <td>{{fixed(m.spectrum.max)}}°</td><td><b>{{fixed(m.score,3)}}</b></td><td>{{fixed(100*(m.scale-1))}}%</td>
          </tr></tbody></table>
          <p class="hint">名称を押すと元の曲線の表示を切り替えます。類似度は平滑化した全強度のコサイン類似度です。比較対象の格子長を一様に ±2% まで変えた最大値で、1 に近いほど似ています。相の確率や含有率ではありません。</p>
        </div>
        <p class="hint">実測図との照合には候補をお気に入りに保存し、<a href="/tools/rietveld#identify" target="_blank" rel="noopener">相同定・リートベルト解析</a>を開いてください。</p>
      </div>
      <div v-if="selected.info" class="table">
        <table><thead><tr><th>候補</th><th>空間群</th><th>エネルギー<br>eV/atom</th><th>平均 |μ|<br>μB/atom</th><th>最大力<br>eV/Å</th></tr></thead>
        <tbody><tr v-for="(r,i) in rows" :key="i"><td>{{i+1}}</td><td>{{spaceSymbol(r.info.group)||'—'}}</td><td>{{fixed(r.info.energy,4)}}</td><td>{{fixed(r.info.moment,3)}}</td><td>{{fixed(r.info.force,3)}}</td></tr></tbody></table>
        <p class="hint">CHGNet の単点予測です。エネルギーは同じ組成の候補間で比較してください。局所磁気モーメントの大きさから磁気秩序は決まりません。</p>
      </div>
    </section>
    <section class="box">
      <div class="bar"><h2>選択した構造を開く</h2><span class="unit">候補 {{index+1}}　{{title(selected)}}　・　1 × 1 × 1</span></div>
      <div class="links">
        <button v-for="(name,key) in destinations" :key="key" :data-tool="key" class="minor"
          :disabled="pending||(partial&&['dft','md','feff'].includes(key))||(key==='dft'&&unavailable.length>0)" @click="transfer(key)">{{name}} ↗</button>
      </div>
      <p v-if="unavailable.length" class="hint"><span>DFT の未対応元素</span>　{{unavailable.join('、')}}</p>
      <p class="hint">別タブで開きます。MD は対応する単元素の直交セルで運動を計算し、その他の構造では原子配置を解析します。</p>
    </section>
    <p v-if="mode==='examples'" role="alert" class="problem">{{error}}</p>
    </template>
    <details class="tool-fold notes"><summary>原理・使い方と適用範囲</summary><div class="vp-doc"><slot/></div></details>
    <ToolFooter/>
  </main>
</div>
</template>
<style scoped src="../tools.css"></style>
<style scoped>
.symmetry-summary{padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--vp-c-bg)}
.symmetry-summary strong{font-size:26px;color:var(--accent)}
.symmetry-summary p:last-child{margin:0}
.favorite{margin-top:16px;font-size:14px}
.favorite small{color:var(--muted)}
.workbench{scroll-margin-top:86px}
.tabs{max-width:1120px;margin:0 auto 18px;background:var(--vp-c-bg-soft);border:1px solid var(--line)}
.goal{padding:8px 0;border-bottom:1px solid var(--line)}
.check{display:flex;align-items:center;gap:9px;cursor:pointer;margin:0}
.check input{width:16px;height:16px;accent-color:var(--accent);margin:0;flex:none}
.goal-mode{margin:10px 0 0}
.goal-mode button{font-size:13px;padding:6px 2px}
.range{display:grid;align-items:end;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;margin-top:8px;line-height:38px}
.range label{line-height:1.4;color:var(--muted);font-size:13px;margin:0}
.range input{height:38px}
.lock,.estimates{margin-top:16px}
.stability .property-row{flex-wrap:wrap;gap:4px 12px}
.stability strong{white-space:nowrap}
.stability .property-row p{font-size:12px;color:var(--muted);margin:2px 0 0}
.presets{margin:10px 0 16px}
.joint-toggle{margin:14px 0}
.joint-examples{margin:10px 0 16px;gap:6px;flex-wrap:wrap}
.joint-examples button{padding:6px 10px;font-size:13px}
.symmetry-summary strong{overflow-wrap:anywhere}
.presets button{padding:4px 8px}
.intro h2{font-size:22px;font-weight:650}
.intro p{margin:16px 0;line-height:1.8}
.intro h3,.estimates h3{margin-top:20px;font-size:16px;font-weight:650}
.property-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}
.property-row p,.property-row small{font-size:12px;color:var(--muted)}
.property-row p span,.match{color:var(--accent);font-weight:600}
@media(max-width:980px){.tabs{display:grid;grid-template-columns:repeat(3,1fr);border-radius:14px}.tabs button{padding:8px 4px}}
@media(max-width:600px){.tabs{display:grid;grid-template-columns:1fr 1fr;border-radius:14px}.tabs button{padding:8px 2px}.tabs button:last-child{grid-column:1/-1}}
.editor,.answers,.box{padding:22px}
fieldset{min-width:0;border:0;padding:0;margin:0}
.box{margin-top:18px;border:1px solid var(--line);border-radius:14px;background:var(--vp-c-bg)}
.fields,.seed,.links,.facts{display:grid;gap:12px}
.fields{grid-template-columns:1.3fr 1fr;margin:16px 0 8px}
.fields.sites{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:0}
label input,label select{margin-top:6px}
.seed{grid-template-columns:1fr auto}
.go,.minor,.picks button{font-size:14px;font-weight:600;line-height:1.5;border-radius:8px;padding:9px 12px}
.go{background:var(--accent);color:var(--vp-c-bg);width:100%;margin-top:16px;font-size:16px}
.minor,.picks button{background:var(--vp-c-bg);border:1px solid var(--vp-c-border)}
.minor:enabled:hover,.minor[aria-pressed=true],.picks button[aria-pressed=true],.picks button:hover{color:var(--accent);background:var(--vp-c-brand-soft);border-color:var(--accent)}
progress{width:100%;accent-color:var(--accent)}
.status{font-size:14px;color:var(--accent)}
.result{margin:20px 0 10px}
.picks{display:grid;gap:6px;overflow-wrap:anywhere}
#library{width:100%;min-width:0;text-overflow:ellipsis}
.editor,.answers{min-width:0;overflow-wrap:anywhere}
.picks button,.buttons,.player,.legend,.ticks{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.picks button{font-size:16px;padding:7px 10px}
.sun-mark{display:inline-flex;gap:4px;font-size:12px}
.sun-mark b{border-radius:5px;background:var(--vp-c-bg-soft);color:var(--muted);padding:2px 6px}
.sun-mark .yes,.sun-mark b:only-child{background:var(--vp-c-brand-soft);color:var(--accent)}
.picks button span{margin-left:auto;color:var(--muted);font-size:12px}
.picks small{font-weight:400}
.picks .sg-result{width:100%;display:flex;justify-content:space-between;gap:4px;flex-wrap:wrap;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.sg-result b{font-weight:600}
.hint{margin:10px 0 0}
.hint a{color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.bar{margin-bottom:12px}
.loading{height:100%;display:grid;place-items:center;text-align:center;color:var(--muted)}
.live-heading span{font-size:14px;background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1);padding:4px 10px;border-radius:20px;vertical-align:middle}
.stream{margin-top:16px}
.stream .bar{font-size:14px;margin:0;gap:4px;font-variant-numeric:tabular-nums}
.stream progress{display:block;width:100%;accent-color:var(--accent);height:8px;margin:8px 0 14px}
.stage{position:relative;height:clamp(300px,35vw,410px);background:var(--vp-c-bg);border-radius:12px;overflow:hidden}
canvas{width:100%;height:100%;touch-action:none;cursor:grab}
.legend{position:absolute;right:10px;bottom:8px;font-size:13px;justify-content:flex-end;max-width:70%;pointer-events:none}
.legend i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:4px}
.player{margin-top:12px;flex-wrap:nowrap;font-size:13px;white-space:nowrap}
.player input{flex:1;min-width:35px;accent-color:var(--accent);padding:0;height:25px}
.player button{padding:6px 9px}
.facts{margin-top:18px;grid-template-columns:repeat(3,1fr)}
.facts span,.ticks,.axis{font-size:13px;color:var(--muted)}
.facts b{display:block;font-size:22px;line-height:1.5}
.files{margin-top:14px;font-size:14px}
.files strong{margin-right:auto}
.links{grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:8px}
.xrd-actions{gap:6px}
.xrd-legend{display:flex;flex-wrap:wrap;gap:4px 22px}
.xrd-legend label{display:inline-flex;align-items:center;gap:7px;min-height:34px;max-width:100%;cursor:pointer;margin:0;font-size:15px;color:var(--curve);overflow-wrap:anywhere}
.xrd-legend input{flex:none;width:17px;height:17px;padding:0;margin:0;accent-color:var(--curve);cursor:pointer}
.xrd-legend b,.xrd-legend span{font:inherit;color:inherit}
.xrd-legend input:not(:checked)~b{color:var(--muted);font-weight:400}
.xrd-legend label:has(input:disabled){opacity:.6;cursor:default}
.xrd-legend.refs{gap:3px 16px;margin-top:4px}
.xrd-legend.refs label{font-size:13px}
.xrd-legend.refs b::before{content:'';display:inline-block;vertical-align:middle;width:16px;border-top:2px dashed;margin-right:6px}
.empty-xrd{display:grid;place-items:center;height:180px;margin:12px 0 0;background:var(--vp-c-bg-soft);color:var(--muted);border-radius:8px;font-size:14px}
.identify h3 small{color:var(--muted);font-size:13px;font-weight:500}
svg{width:100%;height:180px;margin-top:12px}
.ticks{justify-content:space-between}
.axis{text-align:center}
.identify h3{font-size:16px;font-weight:650;margin:20px 0 6px}
.identify tr.active{background:var(--vp-c-brand-soft)}
.identify td:first-child{text-align:left}
.identify .action{white-space:normal;text-align:left;min-width:78px}
.table{overflow:auto;margin-top:14px}
table{width:100%;font-size:14px;border-collapse:collapse;text-align:center;white-space:nowrap}
th,td{padding:6px;border-bottom:1px solid var(--line)}
th{background:var(--vp-c-bg-soft)}
.problem{margin-top:10px}
@media(max-width:900px){.editor,.answers,.box{padding:16px}}
@media(max-width:767px){.workbench{grid-template-columns:1fr}.picks{grid-template-columns:1fr 1fr}.picks button{font-size:14px}.facts{gap:5px}.facts span{font-size:11px}.facts b{font-size:18px}.links{grid-template-columns:1fr 1fr}.links button{padding:8px 3px;font-size:13px}.player{gap:5px}.player button{padding:6px}.stage{height:320px}}
</style>
