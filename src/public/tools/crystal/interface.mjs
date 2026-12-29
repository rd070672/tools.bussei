import { materials, filmGroups, films, planes, compare, direction, terminations, translations, join, adhesion } from './surface.mjs'
import { supercell } from './cell.mjs'
import { Viewer } from './render.mjs'
import { exportCIF, exportPOSCAR } from './export.mjs'

const $=id=>document.getElementById(id)
const value=id=>$(id).valueAsNumber
const write=(id,v)=>$(id).textContent=v
const fmt=(v,d=3)=>(Math.abs(v)<.5*10**(-d)?0:v).toFixed(d)
const percent=v=>(v>=.00005?'+':'')+fmt(100*v,2)+'%'
const options=(id,list)=>$(id).replaceChildren(...list.map(([key,label])=>new Option(label,key)))
const button=(text,action)=>{
  const b=document.createElement('button')
  b.textContent=text
  b.onclick=action
  return b
}
const viewer=new Viewer($('view'))
let matches,active,model,fixed=false,expanded=false
const faceName=g=>g.surface.material.name+' ('+g.surface.hkl+')'
const sample=k=>(k==='S'?materials:films).find(m=>m.name===$('mat'+k).value)
const read=k=>({...sample(k),a:value('a'+k),c:sample(k).c?value('c'+k):undefined,
  ...(sample(k).sites?{b:value('b'+k),beta:sample(k).sg===14?value('beta'+k):90}:{})})
const filters=m=>!fixed || m.s.surface.hkl===$('faceS').value

function material(k) {
  const m=sample(k)
  $('a'+k).value=m.a
  for(const key of ['b','c','beta']){
    $(key+'Box'+k).hidden=!m[key]||(key==='beta'&&m.sg!==14)
    $(key+k).value=m[key]??''
  }
  const old=$('face'+k).value
  options('face'+k,planes(m).map(h=>[h,'('+h+')']))
  if(planes(m).includes(old))$('face'+k).value=old
}
function search(){
  try{
    matches=compare(read('S'),read('F'),Number($('limit').value))
    $('issue').hidden=true
    $('result').hidden=false
    select()
  }catch(e){
    model=null
    $('result').hidden=true
    $('issue').hidden=false
    write('issue',e.message)
  }
}
function select(m){
  if(m){
    $('faceS').value=m.s.surface.hkl
    $('faceF').value=m.f.surface.hkl
  }
  active=m??matches.find(v=>v.s.surface.hkl===$('faceS').value && v.f.surface.hkl===$('faceF').value)
  const {s,f,score,mu,mv,angle,low,high}=active
  write('match',faceName(s)+' ／ '+faceName(f))
  write('du',percent(mu));write('dv',percent(mv))
  write('angle',fmt(angle,2)+'°');write('strain',fmt(score*100,2)+'%')
  const rows=[s,f].map((g,i)=>{
    const tr=document.createElement('tr')
    for(const v of [(i?'薄膜':'基板')+' ×'+g.n,fmt(g.x),fmt(g.l),fmt(g.angle,2)+'°',fmt(g.area,2)]){
      const td=document.createElement('td');td.textContent=v;tr.append(td)
    }
    return tr
  })
  $('vectors').replaceChildren(...rows)
  write('align','u は基板 '+direction(s,s.u)+' と薄膜 '+direction(f,f.u)+'、v は基板 '+direction(s,s.v)+' と薄膜 '+direction(f,f.v)+' が対応します。整合時の薄膜の主ひずみは '+percent(low)+'、'+percent(high)+' です。')
  $('warning').hidden=score<=.05
  write('warning','必要なひずみが 5% を超えます。別の結晶面や大きな面積倍率も比較してください。')
  for(const [id,g] of [['ts',s],['tf',f]])options(id,terminations(g).map((t,i)=>[i,t]))
  rank()
  draw()
  construct()
}
function rank(){
  const ranked=matches.filter(filters)
  const index=ranked.indexOf(active)
  write('rank',(index+1)+' 位 / '+ranked.length+' 組')
  const shown=expanded || fixed ? ranked : ranked.slice(0,5)
  if(!shown.includes(active))shown.push(active)
  const max=Math.max(.0000001,...shown.map(m=>m.score))
  $('rankings').replaceChildren(...shown.map(m=>{
    const b=button('',()=>select(m))
    b.setAttribute('aria-pressed',String(active===m))
    const label=document.createElement('span')
    label.textContent=(ranked.indexOf(m)+1)+'　('+m.s.surface.hkl+') / ('+m.f.surface.hkl+')'
    const bar=document.createElement('i')
    bar.style.width=m.score/max*100+'%'
    const pct=document.createElement('strong')
    pct.textContent=fmt(m.score*100,2)+'%'
    b.append(label,bar,pct)
    return b
  }))
  $('more').hidden=fixed
  write('more',expanded?'上位5組に戻す':'全25組を表示')
  write('scope',fixed?'全組み合わせに戻す':'基板面を固定')
  $('scope').setAttribute('aria-pressed',String(fixed))
}
function draw(){
  if(!active)return
  const canvas=$('grid'),ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  canvas.width=w*2;canvas.height=h*2
  ctx.scale(2,2)
  const style=getComputedStyle(document.documentElement)
  const grids=[active.s,active.f]
  // Draw both unstrained cells on the same axes, with a common origin.
  const xy=(g,i,j)=>[i*g.x+j*g.t,j*g.y]
  const n=$('neighbors').checked ? 1 : 0
  const nodes=grids.flatMap(g=>[-n,n+1].flatMap(i=>[-n,n+1].map(j=>xy(g,i,j))))
  const x=nodes.map(p=>p[0]),y=nodes.map(p=>p[1])
  const x0=Math.min(...x),x1=Math.max(...x),y1=Math.max(...y),y0=Math.min(...y)
  const factor=Math.min((w-60)/(x1-x0),(h-64)/(y1-y0))
  const point=(g,i,j)=>{
    const p=xy(g,i,j)
    return [w/2+factor*(p[0]-(x0+x1)/2), h/2-factor*(p[1]-(y0+y1)/2)]
  }
  grids.forEach((g,k)=>{
    const color=style.getPropertyValue(k?'--film':'--subgrid')
    ctx.strokeStyle=ctx.fillStyle=color
    const path=(i,j)=>{
      ctx.beginPath()
      for(const [u,v] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]])ctx.lineTo(...point(g,u,v))
      ctx.closePath()
      ctx.stroke()
    }
    ctx.setLineDash(k?[6,4]:[])
    ctx.lineWidth=1
    ctx.globalAlpha=.44
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)path(i,j)
    ctx.globalAlpha=.08
    path(0,0);ctx.fill()
    ctx.globalAlpha=1
    ctx.lineWidth=2.4
    path(0,0)
    ctx.setLineDash([])
    ctx.lineWidth=2
    for(const [u,v] of translations(g))for(let i=-n;i<=n+1;i++)for(let j=-n;j<=n+1;j++){
      if(i+u>n+1+1e-7||j+v>n+1+1e-7)continue
      const [x,y]=point(g,i+u,j+v)
      if(x<5||y<5||x>w-5||y>h-5)continue
      ctx.beginPath()
      if(k){
        ctx.moveTo(x,y-6);ctx.lineTo(x+6,y);ctx.lineTo(x,y+6);ctx.lineTo(x-6,y);ctx.closePath();ctx.stroke()
      }else{ctx.arc(x,y,3.6,0,Math.PI*2);ctx.fill()}
    }
  })
  ctx.fillStyle=style.getPropertyValue('--ink')
  ctx.font='italic 600 15px sans-serif'
  ctx.textAlign='center'
  // Keep direction labels outside the full mesh, including very dense coincidences.
  const [ux]=point(active.s,.5,-n)
  const bottom=Math.max(...grids.map(g=>point(g,.5,-n)[1]))
  const left=Math.min(...grids.map(g=>point(g,-n,.5)[0]))
  const vy=point(active.s,-n,.5)[1]
  ctx.fillText('u',ux,bottom+22)
  ctx.fillText('v',left-18,vy+5)
}
function showModel() {
  if(!model)return
  const {combined,slabS,slabF}=model, {s}=active
  const nx=Math.max(1,Math.min(5,Math.round(14/s.x))),ny=Math.max(1,Math.min(5,Math.round(14/s.l)))
  const counts=combined.atoms.length*nx*ny<=1800?[nx,ny,1]:[1,1,1]
  const preview=supercell(combined,counts)
  const box=$('box').checked
  if(!box){
    // Crop vacuum from the view only. All pair distances remain unchanged.
    const height=slabS+slabF+value('gap')+2
    const factor=preview.base[2][2]/height
    for(const a of preview.atoms)a.p[2]=.5+(a.p[2]-.5)*factor
    preview.base[2][2]=height
  }
  const scene=viewer.set(preview,{size:1.65,edges:box,labels:false,boundary:false,bonds:false,cutoff:0})
  $('legend').replaceChildren(...Array.from(scene.colors,([s,color])=>{
    const item=document.createElement('span'),dot=document.createElement('i')
    dot.style.background=color
    item.append(dot,s);return item
  }))
  write('viewInfo','表示のみ '+counts[0]+' × '+counts[1]+' 反復。ドラッグで回転、ホイール・ピンチで拡大縮小。')
}
const controls=['ns','nf','ts','tf','sx','sy','vacuum','gap']
const energies=['es','ef','ej','gs','gf']
function clearEnergy(){
  for(const id of energies){
    $(id).value=''
    delete $(id).dataset.demo
  }
  energy()
}
function construct(){
  try{
    const {s,f}=active
    const input={ns:value('ns'),nf:value('nf'),ts:+$('ts').value,tf:+$('tf').value,
      gap:value('gap'),vacuum:value('vacuum'),du:value('sx'),dv:value('sy')}
    model=join(active,input)
    const {combined,slabS,slabF,min,pair}=model
    showModel()
    write('summary','接合セル '+combined.atoms.length+' 原子　／　基板厚 '+fmt(slabS,2)+' Å　／　膜厚 '+fmt(slabF,2)+' Å　／　界面の最近接 '+pair+' '+fmt(min,2)+' Å')
    $('modelError').hidden=true
    for(const id of ['cif','poscar','toDFT','toFEFF'])$(id).disabled=false
    $('transferError').hidden=true
    $('view').style.visibility='visible'
  }catch(e){
    model=null
    $('modelError').hidden=false
    write('modelError',e.message)
    for(const id of ['cif','poscar','toDFT','toFEFF'])$(id).disabled=true
    for(const id of ['summary','viewInfo','legend']) write(id,'')
    $('view').style.visibility='hidden'
  }
  clearEnergy()
}
function energy(){
  const [es,ef,ej,gs,gf]=energies.map(value)
  $('demo').hidden=!energies.some(id=>$(id).dataset.demo)
  write('area',model?'界面積 A = '+fmt(active.s.area,4)+' Å²（接合セル中の界面は1面）':'接合条件を確認してください。')
  const w=model&&[es,ef,ej].every(Number.isFinite)?adhesion(es,ef,ej,active.s.area):NaN
  const gamma=gs+gf-w
  write('work',Number.isFinite(w)?fmt(w)+' J/m²':'上の3項目が必要です')
  write('energy',Number.isFinite(gamma)?fmt(gamma)+' J/m²':'5項目すべてが必要です')
}
function reset(){
  fixed=expanded=false
  $('neighbors').checked=true
  $('box').checked=false
  for(const k of ['S','F']){
    $('mat'+k).value=k==='S'?'MgO':'Fe'
    material(k)
    $('face'+k).value='001'
  }
  for(const id of controls)if($(id).tagName==='INPUT')$(id).value=$(id).defaultValue
  $('limit').value='8'
  viewer.reset()
  search()
  // Illustrative totals, not computed energies for the selected structure.
  const values=[-142.40,-99.60,-242.85,1.10,2.40]
  energies.forEach((id,i)=>{
    $(id).value=values[i].toFixed(2)
    $(id).dataset.demo='true'
  })
  energy()
}
for(const k of ['S','F']){
  if(k==='S')options('matS',materials.map(m=>[m.name,m.name+'　'+m.type]))
  else for(const [label,items] of filmGroups){
    const group=document.createElement('optgroup')
    group.label=label
    for(const m of items)group.append(new Option(m.name+'　'+m.type,m.name))
    $('matF').append(group)
  }
  $('mat'+k).onchange=()=>{material(k);search()}
  $('face'+k).onchange=()=>{if($('result').hidden)search();else select()}
  for(const key of ['a','b','c','beta'])$(key+k).oninput=search
}
$('limit').onchange=search
$('best').onclick=()=>{if(!$('result').hidden)select(matches.find(filters))}
$('scope').onclick=()=>{fixed=!fixed;rank()}
$('more').onclick=()=>{expanded=!expanded;rank()}
$('reset').onclick=reset
$('box').onchange=showModel
$('neighbors').onchange=draw
$('oblique').onclick=()=>viewer.reset()
$('axis-a').onclick=()=>model&&viewer.orient(model.combined.base[0],model.combined.base[2])
$('top').onclick=()=>model&&viewer.orient(model.combined.base[2],[0,1,0])
$('side').onclick=()=>viewer.orient([0,-1,0])
for(const id of controls)$(id).oninput=construct
$('clearEnergy').onclick=clearEnergy
for(const id of energies)$(id).oninput=()=>{
  // Keep the edited field, never combine illustrative and user energies.
  for(const key of energies){
    if(key!==id && $(key).dataset.demo)$(key).value=''
    delete $(key).dataset.demo
  }
  energy()
}
for(const [id,format] of [['cif',exportCIF],['poscar',exportPOSCAR]])$(id).onclick=()=>{
  if(!model)return
  const which=$('which').value,link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([format(model[which])],{type:'application/octet-stream'}))
  link.download=id==='cif'?which+'.cif':which==='combined'?'POSCAR':'POSCAR_'+which
  try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(link.href),1500)}
}
function transferError(message){
  write('transferError',message)
  $('transferError').hidden=false
}
$('which').onchange=()=>{$('transferError').hidden=true}
for(const target of ['feff','dft'])$('to'+target.toUpperCase()).onclick=()=>{
  if(!model)return
  const cell=model[$('which').value]
  if(target==='dft'&&(cell.atoms.length>24||cell.base.some(v=>Math.hypot(...v)>36)))
    return transferError('原子数または格子長が上限を超えています。積層周期数や面積倍率を見直してください。')
  $('transferError').hidden=true
  parent.postMessage({target,structure:exportPOSCAR(cell)},new URL(document.baseURI).origin)
}
window.addEventListener('message',e=>{
  if(e.source===parent&&e.data?.transferError)transferError('新しいタブを開けません。ポップアップの許可を確認してください。')
})
new ResizeObserver(draw).observe($('grid'))
window.addEventListener('palette',()=>{draw();viewer.redraw()})
reset()
