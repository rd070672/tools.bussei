import { zipSync, strToU8 } from 'fflate'
import { groups, standard, systems, systemOf, groupName, element, numeric, parameters,
  basis, cell, primitive, supercell, det, indicesOf, viewDirection } from './cell.mjs'
import { suggest } from './positions.mjs'
import { metrics } from './samples.mjs'
import { catalog as samples,sampleCell,sampleLabel,sampleGroup } from './catalog.mjs'
import { vacancyGroups, withVacancies } from './vacancy.mjs'
import { parse } from './parse.mjs'
import { exportCIF, exportPOSCAR } from './export.mjs'
import { Viewer } from './render.mjs'

const $=id=>document.getElementById(id)
const viewer=new Viewer($('view'))
export function showPlane(hkl){viewer.options.plane=hkl;viewer.redraw()}
window.addEventListener('palette',()=>viewer.redraw())
function options(el,items,choice){
  el.replaceChildren(...items.map(([value,label])=>new Option(label,value)))
  if(items.some(([v])=>String(v)===String(choice)))el.value=choice
}
function showError(id,error){
  $(id).textContent=error?.message??''
  $(id).hidden=!error
}
function pressed(id,key,value){
  for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[key]===value))
}
function input(label,value){
  const el=document.createElement('input')
  el.type='text'
  el.autocomplete='off'
  el.spellcheck=false
  el.setAttribute('aria-label',label)
  el.value=value
  return el
}

const defaultValues={a:5,b:5.5,c:6,α:80,β:100,γ:110}
function updateLengths(values=[]){
  const metric=metrics[+$('system').value]
  const names=[...new Set(metric.filter(v=>typeof v==='string'))]
  $('lengths').replaceChildren(...names.map((key,i)=>{
    const label=document.createElement('label')
    const el=input('格子定数 '+key,values[i]??defaultValues[key])
    el.id='metric-'+key
    el.oninput=()=>{el.dataset.edited='true'}
    label.append(key,el)
    return label
  }))
  $('constraint').textContent=[
    '長さと角度をすべて指定','α = γ = 90°、b 軸を主軸とする設定','α = β = γ = 90°',
    'a = b、α = β = γ = 90°','六方軸で a = b、α = β = 90°、γ = 120°',
    'a = b、α = β = 90°、γ = 120°','a = b = c、α = β = γ = 90°'
  ][+$('system').value]
}
function updateGroups(n){
  const sys=+$('system').value
  const centers=[...new Set(standard.filter(g=>systemOf(g.n)===sys).map(g=>g.hm[0]))]
  const centering={P:'単純',I:'体心',F:'面心',C:'底心',A:'底心',R:'菱面体'}
  const selected=n?standard[n-1].hm[0]:$('center').value
  options($('center'),[['','すべて'],...centers.map(c=>[c,c+' '+centering[c]])],selected)
  const c=$('center').value
  const list=groups.filter(g=>systemOf(g.n)===sys && (!c||g.hm[0]===c) &&
    (g===standard[g.n-1] || (g.choice==='2'&&standard[g.n-1].choice==='1')))
  options($('group'),list.map(g=>[groups.indexOf(g),groupName(g)]),n?groups.indexOf(standard[n-1]):$('group').value)
}

function refreshSelectors(){
  const names=Array.from($('species').querySelectorAll('input'),(v,i)=>[i,v.value||String(i+1)])
  for(const s of $('sites').querySelectorAll('select'))options(s,names,s.value)
}
function addSite(idx=0,p=[0,0,0]){
  const row=document.createElement('div'),select=document.createElement('select')
  row.className='sites'
  select.setAttribute('aria-label','位置の元素')
  const remove=document.createElement('button')
  remove.textContent='×'
  remove.setAttribute('aria-label','この位置を削除')
  remove.onclick=()=>row.remove()
  row.append(select,...p.map((v,i)=>input('分率座標 '+'xyz'[i],v)),remove)
  $('sites').append(row)
  refreshSelectors()
  select.value=String(idx)
}
function species(names){
  $('species').replaceChildren(...names.map((name,i)=>{
    const f=input('元素 '+(i+1),name)
    f.placeholder='元素 '+(i+1)
    f.maxLength=2
    const wrap=document.createElement('div'),pick=document.createElement('button')
    wrap.className='speciesField'
    pick.textContent='周期表'
    pick.setAttribute('aria-label','元素 '+(i+1)+' を周期表で選ぶ')
    pick.onclick=()=>parent.postMessage({pick:i,current:f.value,blocked:Array.from($('species').querySelectorAll('input')).filter(el=>el!==f).map(el=>el.value)},new URL(document.baseURI).origin)
    wrap.append(f,pick)
    f.oninput=()=>{refreshSelectors();autoFill()}
    return wrap
  }))
  refreshSelectors()
}
function changeCount(){
  const n=+$('arity').value
  const names=Array.from($('species').querySelectorAll('input'),v=>v.value)
  for(const r of [...$('sites').children])if(+r.firstChild.value>=n)r.remove()
  const choices=['O','Ti','Ba','Si','Al','Mg','Cu','Zn','Ni','C','Na','Cl','Fe','K']
  while(names.length<n)names.push(choices.find(s=>!names.includes(s)))
  species(names.slice(0,n))
  if(!$('auto').checked)for(let i=0;i<n;i++){
    if(![...$('sites').children].some(r=>+r.firstChild.value===i))addSite(i)
  }
  autoFill()
}
function arrange(sites,names,note) {
  $('sites').replaceChildren()
  sites.forEach(([s,...p])=>addSite(names.indexOf(s),p.map(x=>x===1/3?'1/3':x===2/3?'2/3':x)))
  $('autoNote').textContent=note
  lockSites()
}
function lockSites(){
  const active=$('auto').checked
  for(const el of $('sites').querySelectorAll('button,select,input')) el.disabled=active
  $('addSite').disabled=active
  $('autoNote').hidden=!active
}
function autoFill(){
  const g=groups[+$('group').value]
  $('allGroups').value=g.n
  if(!$('auto').checked)return
  const names=Array.from($('species').querySelectorAll('input'),input=>{
    const value=input.value.trim().toLowerCase()
    return value.charAt(0).toUpperCase()+value.slice(1)
  })
  const {sites,note,lengths}=suggest(g,names)
  if(lengths){
    for(const [i,v] of lengths.entries()){
      const key=['a','c'][i]
      const field=$('metric-'+key)
      if(!field.dataset.edited)field.value=v
    }
  }
  arrange(sites,names,note)
}
function readManual(){
  const g=groups[+$('group').value]
  const params=metrics[+$('system').value].map(v=>typeof v==='number'?v:numeric($('metric-'+v).value))
  const names=Array.from($('species').querySelectorAll('input'),el=>element(el.value))
  if(new Set(names).size!==names.length)throw Error('同じ元素は1種類として、原子位置を追加してください。')
  const sites=Array.from($('sites').children,row=>({
    s:names[+row.firstChild.value],p:Array.from(row.querySelectorAll('input'),v=>numeric(v.value))
  }))
  if(!names.every(s=>sites.some(a=>a.s===s)))throw Error('各元素の原子位置を1つ以上入力してください。')
  const note=$('auto').checked?$('autoNote').textContent:'空間群の設定は '+groupName(g)+' です。'
  return cell(basis(params),sites,g.ops,groupName(g),note)
}
function source(mode){
  pressed('source','mode',mode)
  $('upload').hidden=mode!=='file'
  $('manual').hidden=mode!=='manual'
  $('examples').hidden=mode!=='examples'
  if(!rejected)showError('issue')
}
let favorites=[],aiExamples=[],savedIndex=-1
function updateFavoriteButton(){
  const base=JSON.stringify(current.base)
  let sites
  savedIndex=favorites.findIndex(({model})=>model.atoms.length===current.atoms.length&&
    JSON.stringify(model.base)===base&&JSON.stringify(model.atoms)===(sites??=JSON.stringify(current.atoms)))
  $('saveFavorite').textContent=savedIndex<0?'☆ お気に入りに保存':'★ 保存済み · お気に入りを開く'
  $('favorites').value=savedIndex<0?'':savedIndex
  $('removeFavorite').hidden=savedIndex<0
}
function updateLibrary(data){
  favorites=data.favorites
  aiExamples=data.aiExamples
  $('favoriteCount').textContent=favorites.length
  options($('favorites'),[['',favorites.length?'保存した構造を選ぶ':'保存した構造はありません'],...favorites.map((r,i)=>[i,(i+1)+'　'+r.label])],'')
  $('favorites').disabled=!favorites.length
  options($('aiExamples'),[['','AI 候補を選ぶ'],...aiExamples.map((m,i)=>[i,m.name])],$('aiExamples').value)
  updateFavoriteButton()
}
function favoriteRequest(favorite){
  parent.postMessage({favorite},new URL(document.baseURI).origin)
}
$('saveFavorite').onclick=()=>{
  if(savedIndex>=0){
    source('examples')
    $('favorites').value=savedIndex
    $('removeFavorite').hidden=false
    $('favorites').focus()
    return
  }
  const {base,atoms,name,note,credit}=current
  favoriteRequest({action:'save',model:{base,atoms,name,note,credit}})
}
$('removeFavorite').onclick=()=>{
  const row=favorites[$('favorites').value]
  if(row)favoriteRequest({action:'remove',record:row.record})
}
$('favorites').onchange=()=>{
  const i=$('favorites').value
  if(i!=='')load(favorites[i].model)
  $('favorites').value=i
  $('removeFavorite').hidden=i===''
}
$('aiExamples').onchange=()=>{
  const i=$('aiExamples').value
  if(i!=='')load(aiExamples[i])
  $('aiExamples').value=i
}
let selectedExample=null,rejected=false
function sample(i){
  const [,n,params,sites,description,record]=samples[i]
  $('system').value=systemOf(n)
  updateLengths(params)
  updateGroups(n)
  const names=[...new Set(sites.map(([s])=>s))]
  $('arity').value=names.length
  $('allGroups').value=n
  $('auto').checked=!record
  species(names)
  arrange(sites,names,description??'選択した構造例の座標です。')
  load(sampleCell(i))
  setSampleLabel(i)
  selectedExample=i
}

let original,pristine,current,listener,version=0,cellPending=false
function rejectInput(error){
  rejected=true
  $('resumeCell').hidden=false
  showError('issue',error)
  suspendCell(new Error('直前の構造を表示しています。入力を修正するか、直前の構造に戻してください。'))
}
$('resumeCell').onclick=()=>{
  version++
  rejected=false
  pendingXYZ=null
  $('xyzCell').hidden=$('resumeCell').hidden=true
  showError('issue')
  setCell($('cells').querySelector('[aria-pressed=true]').dataset.kind)
}
function suspendCell(error){
  cellPending=true
  for(const id of ['allFiles','png','saveStructure','saveFavorite','toDFT','toTEM','toXRD','toRIETVELD','toFEFF','toMD','shuffle'])$(id).disabled=true
  listener?.(null)
  showError('cellError',error)
}
function vacancyInputs(reset=false){
  const elements=vacancyGroups(pristine)
  const groups=vacancyGroups(pristine,true)
  const canSplit=groups.size>elements.size && groups.size<=100
  $('siteOption').hidden=!canSplit
  if(reset||!canSplit)$('bySite').checked=false
  const bySite=$('bySite').checked
  const keys=[...(bySite?groups:elements).keys()]
  const rows=[...$('rates').querySelectorAll('input')]
  if(!reset && rows.length===keys.length && rows.every((el,i)=>el.dataset.key===keys[i]))return
  const previous=new Map(reset?[]:rows.map(el=>[el.dataset.key,el.value]))
  $('siteGuide').hidden=!bySite
  if(bySite){
    const positions=[]
    for(const [key,[atom]] of vacancyGroups(original,true)){
      if(key!==atom.s)positions.push(key+' ('+atom.p.map(x=>Number(x.toFixed(5))).join(', ')+')')
    }
    $('siteGuide').textContent='入力セルの代表座標\n'+positions.join('\n')
  }
  $('rates').replaceChildren(...keys.map((key,i)=>{
    const row=document.createElement('div')
    row.className='vacancyRow'
    const label=document.createElement('label')
    const el=input(key+' の欠損率 (%)',previous.get(key)??0)
    el.type='number';el.min=0;el.max=100;el.step='any'
    el.id=label.htmlFor='rate-'+i
    el.dataset.key=key
    label.textContent=key
    const result=document.createElement('output')
    result.setAttribute('for',el.id)
    row.append(label,el,result)
    return row
  }))
}

function updateVacancies(reshuffle=false){
  if(cellPending)return
  const rates=new Map(Array.from($('rates').querySelectorAll('input'),el=>[el.dataset.key,el.valueAsNumber]))
  const active=[...rates.values()].some(v=>v!==0)
  $('restore').hidden=!active
  const mode=$('vacancyMode').value, average=mode==='average'
  $('planeOption').hidden=mode!=='ordered'
  $('randomOptions').hidden=mode!=='random'
  $('placement').hidden=!active||average
  $('vacancyHeading').textContent=average?'残存率 / サイト数':'空孔数 / 元の数'
  $('modeHelp').textContent={
    random:'指定数の空孔を無作為に選びます。配置番号で同じ結果を再現できます。',
    ordered:'分率座標の小さい層から、層番号の間隔が均等になるように選びます。端数は面内の座標順に分散させます。',
    average:'入力時の占有率に残存率を掛けます。欠損率 20 % なら各サイトの散乱振幅は元の 80 % です。'
  }[mode]
  if(!active)$('seed').value=1
  const outputs=$('rates').querySelectorAll('output')
  $('favoriteStatus').hidden=true
  const save=['allFiles','png','saveStructure','saveFavorite','toDFT','toTEM','toXRD','toRIETVELD','toFEFF','toMD']
  let result
  try{
    let seed=$('seed').valueAsNumber
    if(reshuffle){
      const previous=new Set(current.vacancies)
      // Small groups (e.g. one vacancy among two sites) often repeat.
      for(let attempt=0;attempt<32;attempt++){
        seed=seed%999999+1
        result=withVacancies(pristine,rates,seed,$('bySite').checked,mode,+$('planeAxis').value)
        if(result.model.vacancies.some(a=>!previous.has(a)))break
      }
      $('seed').value=seed
    }else result=withVacancies(pristine,rates,seed,$('bySite').checked,mode,+$('planeAxis').value)
  }catch(e){
    $('shuffle').disabled=true
    for(const el of outputs)el.textContent='—'
    for(const id of save)$(id).disabled=true
    $('rounding').textContent='表示は直前の有効な構造です。保存するには入力を修正してください。'
    listener?.(null)
    showError('vacancyError',e)
    return
  }
  for(const id of save)$(id).disabled=false
  showError('vacancyError')
  showError('saveError')
  current=result.model
  if(original.credit)current.credit=original.credit
  updateFavoriteButton()
  let rounded=false
  result.stats.forEach(({total,count,rate},i)=>{
    const percent=Number((100*count/total).toFixed(2))
    outputs[i].textContent=average?Number((100-rate).toFixed(6))+'% / '+total:count+' / '+total+' ('+percent+'%)'
    outputs[i].classList.toggle('active',rate>0)
    if(rate>0 && !count)rounded=true
  })
  $('rounding').textContent=average?'空孔数を丸めずに平均構造を計算します。':rounded?'指定した欠損が 0 個に丸められた行があります。スーパーセルを大きくすると、より細かく指定できます。':
    '表示セルごとに空孔数を四捨五入します。括弧内は実際の欠損率です。'
  $('shuffle').disabled=!result.stats.some(({total,count})=>count>0&&count<total)
  const partial=current.atoms.some(a=>a.occ!=null)
  for(const option of $('outputFormat').options)option.disabled=partial&&option.value!=='cif'
  if(partial)$('outputFormat').value='cif'
  $('title').textContent=(current.vacancies.length||current.occupancies.size?'母構造　':'')+current.name
  $('stats').textContent=population(current.atoms)+(partial?' 原子（平均） · ':' 原子 · ')+Number(Math.abs(det(current.base)).toPrecision(6))+' Å³'
  const p=parameters(current.base).map(v=>Number(v.toFixed(4)))
  $('measure').textContent='a, b, c = '+p.slice(0,3).join(', ')+' Å　 α, β, γ = '+p.slice(3).join('°, ')+'°'
  render()
  listener?.(pristine,current)
}
function population(atoms){
  return atoms.reduce((n,a)=>n+(a.occ??1),0).toLocaleString('ja-JP',{maximumFractionDigits:6})
}
$('vacancyMode').onchange=$('planeAxis').onchange=()=>updateVacancies()
$('rates').oninput=$('seed').oninput=()=>updateVacancies()
$('shuffle').onclick=()=>updateVacancies(true)
$('bySite').onchange=()=>{vacancyInputs();updateVacancies()}
$('restore').onclick=()=>{
  for(const el of $('rates').querySelectorAll('input'))el.value=0
  updateVacancies()
}

function load(model){
  selectedExample=null
  rejected=false
  $('resumeCell').hidden=true
  version++
  pendingXYZ=null
  $('xyzCell').hidden=true
  showError('issue')
  original=model
  $('aiExamples').value=''
  $('credit').hidden=!model.credit?.includes('JARVIS-DFT')
  setSampleLabel(null)
  $('cutoff').value=''
  $('file').value=''
  $('markers').checked=true
  $('vacancyMode').value='random'
  $('planeAxis').value='2'
  setCell('unit',true)
  viewer.reset()
}
function setCell(which,reset=false){
  if(rejected)return
  try{
    const next=which==='primitive'?primitive(original):which==='super'?
      supercell(original,['nx','ny','nz'].map(id=>$(id).valueAsNumber)):original
    pristine=next
    cellPending=false
    pressed('cells','kind',which)
    $('repeat').hidden=which!=='super'
    showError('cellError')
    vacancyInputs(reset)
    updateVacancies()
  }catch(e){
    if(which==='super')$('repeat').hidden=false
    suspendCell(new Error(e.message+' 直前の構造を表示中です。設定を修正して適用するか、別のセルを選んでください。'))
  }
}
function render(){
  const scene=viewer.set(current,{
    size:+$('size').value/100,edges:$('edges').checked,bonds:$('bonds').checked,
    markers:$('markers').checked,labels:$('labels').checked,boundary:$('boundary').checked,cutoff:Math.max(0,Number($('cutoff').value))
  })
  $('legend').replaceChildren(...Array.from(scene.colors,([s,color])=>{
    const entry=document.createElement('span'),dot=document.createElement('canvas')
    dot.width=dot.height=28
    const ctx=dot.getContext('2d')
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(14,14,13,0,Math.PI*2);ctx.fill()
    entry.append(dot,s+' × '+population(current.atoms.filter(a=>a.s===s)))
    return entry
  }))
  if(current.vacancies.length){
    const entry=document.createElement('span'),dot=document.createElement('i')
    dot.className='empty'
    if(scene.holes.length)entry.append(dot)
    entry.append('空孔 × '+current.vacancies.length)
    $('legend').append(entry)
  }
  const info=[current.note]
  if(current.atoms.some(a=>a.occ!=null))info.push('各球の色付き部分が占有率、白い扇形が空孔率を示します。原子数は平均値です。部分占有の保存は CIF のみです。')
  if(scene.holes.length)info.push('破線の円は空孔の投影位置です。')
  if($('bonds').checked)info.push(scene.dense||scene.overflow?'表示が過密なため結合線を省略。':
    '結合線は '+Number(scene.cutoff.toPrecision(5))+' Å 以下。')
  if($('labels').checked&&scene.points.length>300)info.push('表示点が300を超えるため記号を省略。')
  $('notice').textContent=info.join(' ')
}
let pendingXYZ=null
$('xyzApply').onclick=()=>openFile(pendingXYZ,$('xyzLengths').value)
async function openFile(file,parameters){
  if(!file)return
  const id=++version
  suspendCell(new Error('構造を読み込んでいます。'))
  if(parameters===undefined){
    pendingXYZ=null
    $('xyzCell').hidden=true
    $('xyzLengths').value=''
  }
  $('file').value=''
  try{
    if(file.size>5*1024*1024)throw Error('ファイルサイズは 5 MB 以下にしてください。')
    const text=await file.text()
    if(id!==version)return
    load(parse(text,parameters))
  }catch(e){
    if(id===version&&e.code==='xyz-cell'){
      pendingXYZ=file
      $('xyzCell').hidden=false
    }
    if(id===version)rejectInput(new Error('読み込みを中止しました。'+e.message))
  }
}
function look(indices,normal=false){
  try{
    if(cellPending)return
    const base=current.base
    const dir=viewDirection(base,indices,normal)
    viewer.orient(dir,base[2])
    showError('cellError')
  }catch(e){showError('cellError',e)}
}
options($('system'),systems.map((name,i)=>[i,name]))
options($('arity'),Array.from({length:12},(_,i)=>[i+1,(i+1)+' 元系']))
function setSampleLabel(i) {
  $('sample').textContent=(i===null?'構造例を選ぶ':sampleLabel(i))+'　▾'
  Array.from($('library').children).forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.index)===i)))
}
$('sampleTotal').textContent=samples.length
const featured=['Fe₃GeTe₂','HfO₂','ZrO₂','SnSe','LiFePO₄','CuFeS₂','LiCoO₂','LiNbO₃','MoS₂',
  'BaTiO₃','Co₂MnSi','Mn₃GaN','NiMnSb','TiO₂','ZnO','NaCl','Fe','Cu','Si','ZnS','Mg','黒鉛 C','CaF₂','CsCl']
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const choices=samples.map(([name,,,sites,,record],index)=>{
  const rank=featured.findIndex(x=>x===name||x===name.split(' ').at(-1))
  return {name,index,jid:record?.jid,n:sampleGroup(index),family:record?.family,rank:rank<0?Infinity:rank,three:new Set(sites.map(row=>row[0])).size===3}
}).sort((a,b)=>a.rank-b.rank)
for(const item of choices) {
  const i=item.index,name=sampleLabel(i)
  const b=document.createElement('button'),type=document.createElement('small')
  const split=name.lastIndexOf(' ')
  b.textContent=name.slice(split+1)
  type.textContent=name.slice(0,split)
  b.append(type)
  b.dataset.index=i
  item.button=b
  b.onclick=()=>{
    $('picker').close()
    sample(i)
  }
  $('library').append(b)
}
function updatePicker(){
  const q=normalize($('pickQuery').value), filter=$('pickGroup').value
  let count=0
  for(const {button,name,n,three,rank,family,jid} of choices){
    const group=filter==='main'?isFinite(rank):filter==='low'?n>=3&&n<=74:filter==='three'?three:
      filter==='all'||(filter==='jarvis'?!!family:filter==='examples'?!family:filter===family)
    const matches=/^jvasp-\d+$/.test(q)?jid?.toLowerCase()===q:!q||normalize(name).includes(q)||String(n)===q
    const visible=group&&matches
    button.hidden=!visible
    if(visible)count++
  }
  $('emptyList').hidden=count>0
  $('matchCount').textContent=count+' 件'
}
$('pickGroup').onchange=updatePicker
$('pickQuery').oninput=()=>{if($('pickGroup').value==='main')$('pickGroup').value='all';updatePicker()}
$('sample').onclick=()=>{
  updatePicker()
  const picker=$('picker')
  // The frame can be taller than the viewport, especially in TEM and XRD.
  picker.showModal()
  const anchor=$('sample').getBoundingClientRect().top+window.scrollY-200
  picker.style.top=Math.max(6,Math.min(anchor,document.body.offsetHeight-picker.offsetHeight-6))+'px'
  picker.scrollTop=0
  $('closePicker').focus({preventScroll:true})
}
$('closePicker').onclick=()=>$('picker').close()
$('picker').onclick=e=>{
  if(e.target!==$('picker'))return
  const rect=e.target.getBoundingClientRect()
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.target.close()
}
$('system').onchange=()=>{$('center').value='';updateGroups();updateLengths();autoFill()}
options($('allGroups'),standard.map(g=>[g.n,groupName(g)+' ・ '+systems[systemOf(g.n)]]))
$('center').onchange=()=>{updateGroups();autoFill()}
$('group').onchange=autoFill
$('auto').onchange=()=>{lockSites();autoFill()}
$('allGroups').onchange=()=>{
  const n=+$('allGroups').value
  if(+$('system').value!==systemOf(n)){
    $('system').value=systemOf(n)
    updateLengths()
  }
  updateGroups(n)
  autoFill()
}
$('arity').onchange=changeCount
$('addSite').onclick=()=>addSite()
$('apply').onclick=()=>{
  try{
    const model=readManual()
    if(original?.credit)model.credit=original.credit
    load(model)
  }catch(e){rejectInput(e)}
}
$('reset').onclick=$('clear').onclick=()=>{
  source('file')
  for(const id of ['nx','ny','nz'])$(id).value='2'
  $('indices').value='1 1 1'
  $('orientation').value='axis'
  $('size').value='100'
  $('outputFormat').value='cif'
  for(const id of ['labels','edges','boundary','bonds'])$(id).checked=id!=='labels'
  sample(0)
}
for(const b of $('source').children)b.onclick=()=>source(b.dataset.mode)
for(const b of $('cells').children)b.onclick=()=>setCell(b.dataset.kind)
for(const id of ['nx','ny','nz'])$(id).oninput=()=>suspendCell(new Error('倍率を変更しました。「適用」で表示と保存対象を更新します。'))
$('expand').onclick=()=>setCell('super')
$('file').onchange=e=>openFile(e.target.files[0])
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{
  e.preventDefault()
  if(e.dataTransfer.files.length){source('file');openFile(e.dataTransfer.files[0])}
})
for(const b of $('orient').querySelectorAll('button'))b.onclick=()=>{
  const indices=b.textContent.slice(1,-1).split('').map(Number)
  $('orientation').value='axis';$('indices').value=indices.join(' ');look(indices)
}
$('align').onclick=()=>look(indicesOf($('indices').value),$('orientation').value==='normal')
$('fit').onclick=()=>viewer.reset()
$('plus').onclick=()=>viewer.magnify(1.2)
$('minus').onclick=()=>viewer.magnify(1/1.2)
for(const id of ['edges','bonds','labels','boundary','cutoff','markers'])$(id).onchange=render
$('size').oninput=()=>{viewer.options.size=+$('size').value/100;viewer.redraw()}
$('png').onclick=()=>{
  viewer.draw()
  const link=document.createElement('a')
  link.href=$('view').toDataURL('image/png');link.download='crystal.png';link.click()
}
if($('images')){$('toTEM').hidden=true;$('allFiles').hidden=true}
if($('xPattern')){
  $('toXRD').hidden=true
  $('exports').after($('xFiles'))
  $('toRIETVELD').textContent='実測データと比較・リートベルト解析へ →'
}
for(const target of ['tem','xrd','dft','md','rietveld','feff']){
  $('to'+target.toUpperCase()).onclick=()=>{
    if(cellPending||!current)return
    try{
      if(target==='dft'&&current.atoms.length>24)throw Error('DFT の計算セルは24原子までです。原始胞や小さいセルを選んでください。')
      if(target==='md'&&current.atoms.length>10000)throw Error('MD の構造解析は10,000原子までです。')
      const structure=['tem','xrd','rietveld'].includes(target)?exportCIF(current):exportPOSCAR(current)
      if(structure.length>1000000)throw Error('構造ファイルは 1 MB までです。')
      showError('saveError')
      const settings=target==='rietveld'&&$('xPattern')?{wave:$('xWave').valueAsNumber,width:$('xWidth').valueAsNumber,low:$('xLo').valueAsNumber,high:$('xHi').valueAsNumber}:null
      parent.postMessage({structure,target,settings},new URL(document.baseURI).origin)
    }catch(e){showError('saveError',e)}
  }
}
$('saveStructure').onclick=()=>{
  const format=$('outputFormat').value
  const name=format==='cif'?'crystal.cif':'POSCAR'
  try {
    const link=document.createElement('a')
    link.download=name
    // A text/plain download can gain an unwanted .txt extension on Windows.
    link.href=URL.createObjectURL(new Blob([format==='cif'?exportCIF(current):exportPOSCAR(current,format)],{type:'application/octet-stream'}))
    try { link.click() } finally { setTimeout(()=>URL.revokeObjectURL(link.href),1000) }
    showError('saveError')
  } catch(e) { showError('saveError',e) }
}
sample(0)
window.addEventListener('message',event=>{
  if(event.source!==parent)return
  if(event.data?.command==='settings'&&event.ports[0]){
    const port=event.ports[0]
    try{
      if(event.data.input)restoreInputs(event.data.input)
      const value=inputs()
      if(value.sample==null)throw Error('private')
      port.postMessage({value})
    }catch(e){port.postMessage({error:e.message||'invalid'})}
    port.close()
    return
  }
  if(Number.isInteger(event.data?.slot)&&event.data.symbol){
    const input=$('species').querySelectorAll('input')[event.data.slot]
    if(input){input.value=event.data.symbol;input.dispatchEvent(new Event('input',{bubbles:true}))}
    return
  }
  if(event.data?.favorites)updateLibrary(event.data)
  if(event.data?.libraryError!=null)showError('libraryError',new Error(event.data.libraryError))
  if(event.data?.favoriteStatus){
    $('favoriteStatus').textContent=event.data.favoriteStatus
    $('favoriteStatus').hidden=false
  }
  if(event.data?.transferError)showError('saveError',new Error('新しいタブを開けません。ポップアップの許可を確認してください。'))
  if(typeof event.data?.structure==='string'){
    try{load(parse(event.data.structure))}
    catch(e){rejectInput(new Error('構造を読み込めません。'+e.message))}
    return
  }
  if(typeof event.data?.jid!=='string')return
  const index=samples.findIndex(row=>row[5]?.jid===event.data.jid)
  if(index<0)showError('issue',new Error('指定の JARVIS ID は未収録です。'))
  else sample(index)
},{capture:false})

const repeats=['nx','ny','nz'],flags=['edges','labels','boundary','bonds','markers','bySite']
const xFields=['xWave','xWidth','xLo','xHi']
function inputs(){
  if($('saveStructure').disabled||$('xPattern')?.hidden)throw Error('invalid')
  return {
    sample:selectedExample,example:selectedExample==null?null:sampleLabel(selectedExample),
    kind:$('cells').querySelector('[aria-pressed=true]').dataset.kind,
    repeats:repeats.map(id=>+$(id).value),vacancyMode:$('vacancyMode').value,axis:$('planeAxis').value,
    seed:+$('seed').value,rates:[...$('rates').querySelectorAll('input')].map(el=>el.valueAsNumber),
    ...Object.fromEntries(flags.map(id=>[id,$(id).checked])),
    size:+$('size').value,cutoff:$('cutoff').value,
    ...($('xPattern')?{xLine:$('xLine').value,xSize:$('xSize').valueAsNumber,xStrain:$('xStrain').valueAsNumber,...Object.fromEntries(xFields.map(id=>[id,$(id).valueAsNumber])),peak:$('xPeak').selectedIndex}:{})
  }
}
function restoreInputs(s){
  if(!Number.isInteger(s.sample)||!samples[s.sample]||sampleLabel(s.sample)!==s.example||
    !['unit','primitive','super'].includes(s.kind)||!['random','ordered','average'].includes(s.vacancyMode)||
    !['0','1','2'].includes(s.axis)||!Number.isInteger(s.seed)||s.seed<1||s.seed>999999||
    !Array.isArray(s.repeats)||s.repeats.length!==3||s.repeats.some(n=>!Number.isInteger(n)||n<1||n>20)||
    !Array.isArray(s.rates)||s.rates.some(n=>!Number.isFinite(n)||n<0||n>100)||
    flags.some(id=>typeof s[id]!=='boolean')||!Number.isInteger(s.size)||s.size<40||s.size>185||
    typeof s.cutoff!=='string'||s.cutoff!==''&&!(Number.isFinite(+s.cutoff)&&+s.cutoff>=.1))throw Error('invalid')
  if($('xPattern')&&(![...$('xLine').options].some(o=>o.value===s.xLine)||s.xLine&&+s.xLine!==s.xWave||
     xFields.some(id=>!Number.isFinite(s[id]))||!Number.isInteger(s.peak)))throw Error('xrd')
  source('examples')
  sample(s.sample)
  repeats.forEach((id,i)=>$(id).value=s.repeats[i])
  setCell(s.kind)
  if(cellPending||s.bySite&&$('siteOption').hidden)throw Error('cell')
  for(const id of flags)$(id).checked=s[id]
  $('size').value=s.size
  $('cutoff').value=s.cutoff
  $('vacancyMode').value=s.vacancyMode
  $('planeAxis').value=s.axis
  $('seed').value=s.seed
  vacancyInputs()
  const rows=[...$('rates').querySelectorAll('input')]
  if(rows.length!==s.rates.length)throw Error('rates')
  rows.forEach((el,i)=>el.value=s.rates[i])
  $('defectPanel').open=s.rates.some(Boolean)
  updateVacancies()
  if(powderPanel)powderPanel.restore(s)
}
let powderPanel
export function registerPowder(api){powderPanel=api}
function pngBytes(canvas){
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0))
}
$('allFiles').onclick=()=>{
  try{
    viewer.draw()
    const files={'crystal.cif':strToU8(exportCIF(current)),'crystal.png':pngBytes($('view')),
      'settings.json':strToU8(JSON.stringify(inputs(),null,2))}
    if(!current.atoms.some(a=>a.occ!=null))files.POSCAR=strToU8(exportPOSCAR(current,$('outputFormat').value==='Cartesian'?'Cartesian':'Direct'))
    if(powderPanel){
      const {chart,curve,peaks}=powderPanel.files()
      files['xrd-pattern.png']=pngBytes(chart)
      files['xrd-pattern.csv']=strToU8(curve)
      files['xrd-peaks.csv']=strToU8(peaks)
    }
    const a=document.createElement('a')
    a.download=powderPanel?'xrd.zip':'crystal.zip'
    a.href=URL.createObjectURL(new Blob([zipSync(files,{level:1})],{type:'application/zip'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    showError('saveError')
  }catch(e){showError('saveError',e)}
}

// The optional microscopy panel runs inside the same network-isolated document.
export function observeCell(callback){
  listener=callback
  callback(pristine,current)
}
export function zoneView(uvw){
  viewer.orient(viewDirection(pristine.base,uvw,false),pristine.base[2])
}
export function microscopyExample(){
  $('defectPanel').open=true
  sample(8)
  for(const id of ['nx','ny','nz'])$(id).value='3'
  setCell('super')
  $('bySite').checked=true
  vacancyInputs()
  $('rates').querySelector('[data-key="O2"]').value=6
  updateVacancies()
}
