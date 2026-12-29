import { observeCell,registerPowder,showPlane } from './app.mjs'
import { powder } from './powder.mjs'

const $=id=>document.getElementById(id)
const canvas=$('xChart')
let current,pattern,timer,selected,axis
let curveId=0,importId=0
const overlays=[],inks=['#dd7432','#159b87','#b04684','#568641']
function legend(){
 $('xLegend').replaceChildren(...overlays.map(({name},i)=>{
  const node=document.createElement('span')
  node.textContent=' ● '+name+' ';node.style.color=inks[i]
  return node
 }))
 draw()
}
function keep(name,rows){
 if(overlays.length===4)overlays.shift()
 overlays.push({name,rows});legend()
}
$('xKeep').onclick=()=>{if(pattern)keep(++curveId+' · '+(current.name||'計算')+' · '+pattern.wave+' Å · '+pattern.width+'°',Array.from(pattern.curve,(y,i)=>[pattern.low+i*pattern.step,y]))}
function clearComparison(){
 importId++;curveId=0;overlays.length=0
 $('xImportError').textContent=''
 legend()
}
$('xClear').onclick=clearComparison
$('xImport').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 const id=++importId
 $('xImportError').textContent=''
 try{
  if(f.size>5e6)throw Error()
  const rows=[],text=await f.text()
  if(id!==importId)return
  for(const line of text.split(/\r?\n/)){
   if(!line.trim()||/^\s*[#;]/.test(line))continue
   const parts=line.trim().split(/\s*[,;]\s*|\s+/)
   const [x,y]=parts.map(Number)
   if(!rows.length&&/[a-zA-Zα-ω角]/.test(line)&&!Number.isFinite(x))continue
   if(parts.length!==2||parts.includes('')||!Number.isFinite(x+y)||x<0||x>180||x<=rows.at(-1)?.[0])throw Error()
   rows.push([x,y])
  }
  if(rows.length<2)throw Error()
  const max=rows.reduce((v,r)=>Math.max(v,r[1]),0)
  if(!max)throw Error()
  keep(f.name,rows.map(([x,y])=>[x,100*y/max]))
 }catch{if(id===importId)$('xImportError').textContent='昇順の角度と強度の2列を確認してください（5 MB まで）。'}
}
$('xZoom').onchange=$('xScale').onchange=$('xTags').onchange=draw
$('xPlane').onchange=()=>showPlane($('xPlane').checked&&selected?.hkl)

function draw() {
  if(!pattern || !canvas.clientWidth)return
  const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.max(devicePixelRatio,2)
  canvas.width=Math.ceil(w*r)
  canvas.height=Math.ceil(h*r)
  const pen=canvas.getContext('2d')
  pen.scale(r,r)
  const colors=getComputedStyle(document.documentElement)
  const color=name=>colors.getPropertyValue('--'+name).trim()
  pen.fillStyle=color('panel')
  pen.fillRect(0,0,w,h)
  const {curve,wave,width}=pattern,zoom=+$('xZoom').value
  const low=zoom&&selected?Math.max(pattern.low,selected.angle-zoom):pattern.low
  const high=zoom&&selected?Math.min(pattern.high,selected.angle+zoom):pattern.high
  const x=t=>41+(w-63)*(t-low)/(high-low)
  axis=px=>low+(px-41)*(high-low)/(w-63)
  const method=$('xScale').value
  const transform=method==='log'?Math.log1p:method==='sqrt'?Math.sqrt:t=>t
  const y=t=>h-48-(h-85)*transform(Math.max(0,t))/transform(100)
  const line=(a,b,c,d,ink)=>{
    pen.strokeStyle=ink
    pen.beginPath()
    pen.moveTo(a,b)
    pen.lineTo(c,d)
    pen.stroke()
  }
  pen.font='12px system-ui'
  pen.fillStyle=color('ink')
  pen.fillText('相対強度',4,17)
  pen.textAlign='right'
  pen.fillText(wave+' Å   FWHM '+width+'°',w-6,17,w-90)
  for(const i of method==='log'?[0,1,3,10,30,100]:method==='sqrt'?[0,4,16,36,64,100]:[0,25,50,75,100]){
    line(x(low),y(i),x(high),y(i),color('line'))
    pen.fillText(String(i),33,y(i)+4)
  }
  pen.textAlign='center'
  const step=[.2,.5,1,2,5,10,20,25,50,100].find(s=>(high-low)/s<=(w-63)/45)??100
  for(let i=Math.ceil(low/step);i*step<=high+1e-9;i++){
    const t=i*step
    line(x(t),y(0),x(t),y(0)+4,color('sub'))
    pen.fillText(Number(t.toFixed(1)),x(t),y(0)+19)
  }
  pen.fillText('2θ（°）',w/2,h-6)
  pen.save()
  pen.beginPath();pen.rect(41,30,w-63,h-78);pen.clip()
  pen.strokeStyle=color('blue')
  pen.lineWidth=1.4
  pen.beginPath()
  curve.forEach((v,i)=>pen.lineTo(x(pattern.low+pattern.step*i),y(v)))
  pen.stroke()
  overlays.forEach(({rows},i)=>{
    pen.beginPath();pen.strokeStyle=inks[i]
    for(const [a,b] of rows)pen.lineTo(x(a),y(b))
    pen.stroke()
  })
  pen.restore()
  if($('xTags').checked){
    pen.font='11px system-ui'
    const used=[]
    for(const p of pattern.lines.slice().sort((a,b)=>b.intensity-a.intensity)){
      const xx=x(p.angle),yy=Math.max(31,y(curve[Math.round((p.angle-pattern.low)/pattern.step)])-7)
      if(xx<53||xx>w-26||used.some(z=>Math.abs(z-xx)<43))continue
      pen.fillText('('+p.hkl.join(' ')+')',xx,yy,42);used.push(xx)
      if(used.length>=10)break
    }
  }
  if(!selected)return
  const peak=x(selected.angle)
  pen.setLineDash([4,4])
  line(peak,y(100)-7,peak,y(0),color('ink'))
  pen.setLineDash([])
  if(!$('xTags').checked)pen.fillText('▼',peak,y(100)-9)
}
function choose(p) {
  selected=p
  showPlane($('xPlane').checked&&p?.hkl)
  if(!p){$('xResult').textContent='区間内に反射中心なし（範囲外からの裾のみ）';draw();return}
  $('xPeak').value=String(pattern.lines.indexOf(p))
  $('xResult').textContent='d = '+p.d.toFixed(4)+' Å　相対積分強度 '+Number(p.intensity.toPrecision(4))+'　重なる反射 '+p.count+' 本　FWHM '+p.fwhm.toFixed(3)+'°'
  draw()
}
function calculate(){
  try{
    if(!current)throw Error('構造の入力条件を確認してください。')
    const value=id=>$(id).valueAsNumber
    pattern=powder(current,{wave:value('xWave'),width:value('xWidth'),size:value('xSize'),strain:value('xStrain'),low:value('xLo'),high:value('xHi')})
    $('xPeak').replaceChildren(...pattern.lines.map((p,i)=>new Option(p.angle.toFixed(4)+'°　('+p.hkl.join(' ')+')',String(i))))
    $('xError').hidden=true
    $('xFiles').hidden=$('xPattern').hidden=false
    $('toRIETVELD').disabled=$('allFiles').disabled=false
    choose(pattern.lines.length?pattern.lines.reduce((a,b)=>a.intensity>b.intensity?a:b):null)
  } catch(e) {
    pattern=null
    $('xFiles').hidden=$('xPattern').hidden=true
  $('toRIETVELD').disabled=$('allFiles').disabled=true
    $('xError').textContent=e.message
    $('xError').hidden=false
  }
}
function schedule(){
  selected=null;showPlane(null)
  clearTimeout(timer)
  pattern=null
  $('xFiles').hidden=$('xPattern').hidden=true
  $('toRIETVELD').disabled=$('allFiles').disabled=true
  $('xError').hidden=true
  timer=setTimeout(calculate,120)
}
$('xPeak').onchange=()=>choose(pattern.lines[+$('xPeak').value])
canvas.onclick=e=>{
  if(!pattern?.lines.length)return
  const t=axis(e.offsetX)
  choose(pattern.lines.reduce((a,b)=>Math.abs(a.angle-t)<Math.abs(b.angle-t)?a:b))
}
new ResizeObserver(draw).observe(canvas)
window.addEventListener('palette',draw)
$('xLine').onchange=()=>{
  if($('xLine').value)$('xWave').value=$('xLine').value
  else $('xWave').focus()
  schedule()
}
for(const el of $('xSettings').querySelectorAll('input'))el.oninput=()=>{
  if(el.id==='xWave')$('xLine').value=''
  schedule()
}
function reset(){
  for(const el of $('xSettings').querySelectorAll('input'))el.value=el.defaultValue
  $('xLine').selectedIndex=0
  $('xZoom').selectedIndex=$('xScale').selectedIndex=0
  for(const id of ['xTags','xPlane'])$(id).checked=$(id).defaultChecked
  clearComparison()
  schedule()
}
$('xDefault').onclick=reset
for(const id of ['reset','clear'])$(id).addEventListener('click',reset)
function download(name,blob) {
  if(!blob)return
  const link=document.createElement('a')
  link.download='xrd-'+name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
$('xPNG').onclick=()=>canvas.toBlob(b=>download('pattern.png',b))
function curveCSV(){
  const {curve,low,step}=pattern
  return 'twoTheta_deg,relative_intensity\n'+Array.from(curve,(v,i)=>(low+i*step).toFixed(7)+','+v).join('\n')
}
const peaksCSV=()=>'twoTheta_deg,h,k,l,d_A,count,relative_area\n'+
  pattern.lines.map(p=>[p.angle,...p.hkl,p.d,p.count,p.intensity].join(',')).join('\n')
$('xCSV').onclick=()=>download('pattern.csv',new Blob([curveCSV()],{type:'text/csv'}))
$('xList').onclick=()=>download('peaks.csv',new Blob([peaksCSV()],{type:'text/csv'}))
$('defectPanel').before($('xSettings'))
registerPowder({
  files:()=>({chart:canvas,curve:curveCSV(),peaks:peaksCSV()}),
  restore(s){
    for(const id of ['xLine','xWave','xWidth','xLo','xHi','xSize','xStrain'])$(id).value=s[id]??0
    clearTimeout(timer)
    calculate()
    if(s.peak===-1&&pattern&&!pattern.lines.length)return
    if(!pattern?.lines[s.peak])throw Error('peak')
    choose(pattern.lines[s.peak])
  }
})
observeCell((original,model)=>{
  current=model
  schedule()
})
