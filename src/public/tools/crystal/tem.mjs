import { showPlane, observeCell, zoneView, microscopyExample } from './app.mjs'
import { indicesOf } from './cell.mjs'
import { multislice } from './multislice.mjs'
import { pdfPanel } from './pdf-panel.mjs'
import { latticeFilter, projection, reflections, phaseImage, field, columnImage, wavelength } from './diffraction.mjs'

const $=id=>document.getElementById(id)
const names=['欠損前','欠損後','差分']
const size=384,height=size+48
const navy='#101724',cyan='#48c9ff',orange='#ff9d5c'
const fixed=(x,d=2)=>Number(x.toFixed(d)).toString()
const signed=x=>(x>0?'+':'')+fixed(x)
let parent,current,beam=[0,0,1],mode='column',index=1,timer,auto=true
let z,spots,params,images,points,peak,selected,column,limit=6
const ctx=(name,i)=>$(name).children[i].lastChild.getContext('2d')
for(const group of ['images','patterns']){
  for(const [i,name] of names.entries()){
    const fig=document.createElement('figure'),title=document.createElement('figcaption')
    title.textContent=name
    const canvas=document.createElement('canvas')
    canvas.width=size;canvas.height=height
    canvas.setAttribute('aria-label',(group==='images'?'実空間像':'電子回折図形')+'・'+name)
    canvas.onclick=e=>pick(group,e)
    fig.append(title,canvas)
    $(group).append(fig)
  }
}
for(const row of document.querySelectorAll('.comparison')){
  for(const [i,name] of names.entries()){
    const btn=document.createElement('button')
    btn.textContent=name
    btn.onclick=()=>switchImage(i)
    row.append(btn)
  }
}
function switchImage(i){
  if(i===2&&$('sideBySide').checked){
    $('sideBySide').checked=false
    for(const id of ['images','patterns'])$(id).classList.remove('paired')
  }
  index=i
  for(const row of document.querySelectorAll('.comparison'))
    Array.from(row.children,(b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  for(const id of ['images','patterns'])
    Array.from($(id).children,(fig,j)=>fig.classList.toggle('selected',i===j))
}
switchImage(index)
function number(id){
  const el=$(id)
  if(!Number.isFinite(el.valueAsNumber)||el.valueAsNumber<+el.min||el.valueAsNumber>+el.max)
    throw Error(el.parentNode.firstChild.textContent+' は '+el.min+'〜'+el.max+' で指定してください。')
  return el.valueAsNumber
}
function update(){
  clearTimeout(timer)
  $('temError').hidden=true
  $('microscope').hidden=false
  try{
    if(!parent)throw Error('セルの倍率・欠損率・配置番号を確認し、倍率の変更後は「適用」を押してください。')
    z=projection(parent,current,beam)
    const kv=number('kv'),length=number('length'),radius=number('radius')
    if(auto)$('span').value=Math.min(150,Math.max(12,Math.ceil(1.12*Math.max(...[0,1].map(i=>Math.abs(z.p[i])+Math.abs(z.q[i]))))))
    const span=number('span'),width=mode==='column'?number('width'):0
    params={size,kv,length,radius,span,width,focus:mode==='phase'?number('focus'):0,cs:mode==='phase'?number('cs'):0}
    spots=reflections(z,radius)
    peak=spots.length?Math.max(spots[0].full,spots[0].after):1
    for(const s of spots){
      s.before=100*s.full/peak
      s.now=100*s.after/peak
      s.change=s.now-s.before
      s.d=1/Math.sqrt(s.g2)
      s.mm=length*wavelength(kv)/s.d
    }
    points=field(z,span,2*width)
    images=mode==='column'?columnImage(points,params):phaseImage(z,spots,params)
    selected=null
    const visible=points.filter(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<span/2)
    visible.sort((a,b)=>b.c.loss-a.c.loss||Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))
    column=visible[0]
    $('beam').textContent='['+z.uvw.join(' ')+']　波長 '+fixed(wavelength(kv)*100,4)+' pm　投影の奥行き（1周期） '+fixed(z.period)+' Å'
    $('methodNote').textContent=mode==='phase'
      ?'薄い試料を仮定した位相コントラストです。焦点ずれは不足焦点を正とします。空孔でも明るく映る場合があります。'
      :'原子番号の 1.7 乗を原子列ごとに加算した近似像です。明るい列ほど寄与が大きく、像は平方根で表示します。'
    for(const btn of $('zones').children)btn.setAttribute('aria-pressed',String(btn.dataset.zone===z.uvw.join(' ')))
    zoneView(z.uvw)
    limit=6
    list()
    drawImages()
    analyzeImage()
    $('csv').disabled=!spots.length
  }catch(e){
    $('temError').hidden=false
    $('temError').textContent=e.message
    $('beam').textContent=''
    // Keep parameter fields editable, but never offer stale plots or downloads.
  }
  $('microscope').classList.toggle('invalid',!$('temError').hidden)
}
function schedule(){
  clearTimeout(timer)
  $('microscope').classList.add('invalid')
  timer=setTimeout(update,95)
}
function axis(value){
  $('uvw').value=value
  beam=indicesOf(value)
  auto=true
  update()
}
$('applyZone').onclick=()=>axis($('uvw').value)
$('uvw').onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();axis($('uvw').value)}
}
for(const b of $('zones').children)b.onclick=()=>axis(b.dataset.zone)
function method(value){
  mode=value
  for(const b of $('method').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
  for(const e of document.querySelectorAll('.phase'))e.hidden=mode!=='phase'
  $('blur').hidden=mode==='phase'
  update()
}
for(const b of $('method').children)b.onclick=()=>method(b.dataset.mode)
for(const el of document.querySelectorAll('#tem .settings input:not(#fftLo):not(#fftHi)'))el.oninput=()=>{
  if(el.id==='span')auto=false
  schedule()
}
$('fitTEM').onclick=()=>{auto=true;update()}
$('rings').onchange=drawImages
function scaleBar(c,range,unit){
  const step=10**Math.floor(Math.log10(range*.3))
  const mag=[5,2,1].find(x=>x*step<=range*.34)*step
  const w=Math.round(mag*size/range)
  const caption=fixed(mag,4)+' '+unit
  c.font='600 23px system-ui'
  c.fillStyle=navy
  c.fillRect(0,size,size,height-size)
  c.fillStyle='#fff'
  c.fillText(caption,24+w,size+33)
  c.fillRect(14,size+22,w,4)
}
function ring(c,x,y,r,broken){
  c.save()
  c.beginPath();c.arc(x,y,r,0,2*Math.PI)
  c.lineWidth=6;c.strokeStyle=navy;c.stroke()
  if(broken)c.setLineDash([6,4])
  c.lineWidth=3;c.strokeStyle=broken?'#ffd464':'#7bffa9';c.stroke()
  c.restore()
}
function drawImages(){
  const [a,b]=images
  const phase=mode==='phase'
  let max=1e-10,diff=1e-10
  for(let k=0;k<a.length;k++){
    max=Math.max(max,Math.abs(a[k]),Math.abs(b[k]))
    diff=Math.max(diff,Math.abs(b[k]-a[k]))
  }
  for(let i=0;i<3;i++){
    const c=ctx('images',i)
    const buffer=c.createImageData(size,size),pixels=buffer.data
    for(let k=0;k<a.length;k++){
      const v=i===2?(b[k]-a[k])/diff:images[i][k]/max
      const value=i===2?Math.sqrt(Math.abs(v)):phase?(1+v)/2:Math.sqrt(v)
      const color=i===2?(v<0?[56,195,255]:[255,141,70]):[255,255,255]
      for(let j=0;j<3;j++)pixels[k*4+j]=12+value*(color[j]-12)
      pixels[k*4+3]=255
    }
    c.putImageData(buffer,0,0)
    if(i!==0&&$('rings').checked){
      for(const {x,y,c:col} of points){
        if(!col.lost.length)continue
        ring(c,size*(.5+x/params.span),size*(.5-y/params.span),Math.min(25,Math.max(7,size*.57/params.span)),true)
      }
    }
    if(column){
      const p=column
      ring(c,size*(.5+p.x/params.span),size*(.5-p.y/params.span),Math.min(33,Math.max(13,size*.85/params.span)),false)
    }
    scaleBar(c,params.span,'Å')
  }
  const lost=z.columns.filter(c=>c.lost.length).length
  const col=column?.c
  const detail=col?'緑の円　'+col.total+' サイト中 '+Number(col.deficit.toFixed(5))+' 個相当の欠損'+(col.lost.length?'（'+[...new Set(col.lost)].join('、')+'）':'')+
    '　原子列の寄与低下 '+fixed(100*col.loss)+' %':'視野内に原子列がありません。'
  $('columnInfo').textContent='1周期の '+z.columns.length+' 列中 '+lost+' 列に空孔\n'+detail+(phase?'（HAADF近似）':'')
}
const diffractionScale=()=>size*.45/params.radius
function patterns(){
  const scale=diffractionScale(),mid=size/2
  const delta=Math.max(1e-9,...spots.map(s=>Math.abs(s.change)))
  const changed=spots.filter(s=>s.change< -1e-7).length
  for(let i=0;i<3;i++){
    const c=ctx('patterns',i)
    c.fillStyle=navy;c.fillRect(0,0,size,size)
    c.strokeStyle='#55657a';c.lineWidth=1
    c.beginPath();c.arc(mid,mid,mid*.9,0,Math.PI*2);c.stroke()
    for(const s of spots){
      const f=i===2?Math.abs(s.change)/delta:(i===0?s.before:s.now)/100
      if(f<1e-10)continue
      const v=Math.pow(f,.26)
      c.fillStyle=i===2?(s.change<0?cyan:orange):'#eff6ff'
      c.globalAlpha=.18+.82*v
      for(const sign of [-1,1]){
        c.beginPath()
        c.arc(mid+sign*s.x*scale,mid-sign*s.y*scale,1.6+5.4*v,0,Math.PI*2)
        c.fill()
      }
    }
    c.globalAlpha=1
    c.fillStyle='#8997b0';c.beginPath();c.arc(mid,mid,4,0,Math.PI*2);c.fill()
    if(selected)for(const sign of [-1,1])
      ring(c,mid+sign*selected.x*scale,mid-sign*selected.y*scale,11,false)
    if($('spotLabels').checked){
      const used=[]
      c.fillStyle='#ffdf85';c.font='bold 13px system-ui'
      for(const s of spots){
        if(used.length===7)break
        const x=mid+s.x*scale,y=mid-s.y*scale
        if(Math.abs(i===2?s.change:i?s.now:s.before)<1e-5||x>size-58||x<5||y<22||used.some(([a,b])=>Math.abs(a-x)<58&&Math.abs(b-y)<16))continue
        c.fillText(s.hkl.join(' '),x+5,y-7,52);used.push([x,y])
      }
    }
    scaleBar(c,size/scale,'Å⁻¹')
  }
  const s=selected
  showPlane($('spotLabels').checked&&s?.hkl)
  drawTilt()
  $('spotInfo').textContent=s?'± ('+s.hkl.join(' ')+')　d = '+fixed(s.d,4)+' Å　半径 '+fixed(s.mm,3)+' mm\n相対強度 '+fixed(s.before,4)+' → '+fixed(s.now,4)+
    (s.before>1e-8?'（'+signed(s.change*100/s.before)+' %）':'（欠損前は消滅）')+'　低下した反射 '+changed+' / '+spots.length+' 組'
    :'範囲内に反射がありません。回折半径上限を大きくしてください。'
}
function pick(group,e){
  const area=e.target.getBoundingClientRect()
  if(e.offsetY>=area.width)return
  const x=e.offsetX/area.width-.5,y=.5-e.offsetY/area.width
  let best=Infinity
  if(group==='images'){
    for(const p of points){
      if(Math.max(Math.abs(p.x),Math.abs(p.y))>=params.span/2)continue
      const d=(p.x-params.span*x)**2+(p.y-params.span*y)**2
      if(d<best){best=d;column=p}
    }
    drawImages()
  }else{
    for(const s of spots)for(const sign of [-1,1]){
      const r=sign*size/diffractionScale()
      const d=(s.x-r*x)**2+(s.y-r*y)**2
      if(d<best){best=d;selected=s}
    }
    list()
  }
}
function list(){
  const mm=$('observed').valueAsNumber
  const by=$('sort').value
  const distance=by==='distance'&&Number.isFinite(mm)&&mm>=0
  const key=s=>distance?Math.abs(s.mm-mm):by==='loss'?s.change:by==='gain'?-s.change:by==='spacing'?-s.d:-Math.max(s.before,s.now)
  const ranked=spots.slice().sort((a,b)=>key(a)-key(b)||a.g2-b.g2)
  selected??=ranked[0]
  const rows=ranked.slice(0,limit)
  if(selected&&!rows.includes(selected))rows.unshift(selected)
  $('spotRows').replaceChildren(...rows.map(s=>{
    const b=document.createElement('button')
    b.className='spotRow'
    b.setAttribute('aria-pressed',String(selected===s))
    b.onclick=()=>{selected=s;list()}
    for(const label of [s.hkl.join(' '),fixed(s.d,3),fixed(s.before),fixed(s.now),signed(s.change)]){
      const span=document.createElement('span')
      span.textContent=label;b.append(span)
    }
    return b
  }))
  $('moreSpots').hidden=limit>=ranked.length
  patterns()
}
$('sort').onchange=()=>{limit=6;selected=null;list()}
$('observed').oninput=()=>{$('sort').value='distance';$('sort').onchange()}
$('moreSpots').onclick=()=>{limit+=20;list()}

$('spotLabels').onchange=patterns
$('sideBySide').onchange=e=>{
 for(const name of ['images','patterns'])$(name).classList.toggle('paired',e.target.checked)
 if(!e.target.checked)switchImage(index)
}
function analyzeImage(){
 if(!images||!$('scanRow').closest('details').open)return
 const row=+$('scanRow').value,c=$('lineScan').getContext('2d')
 const rows=images.map(a=>a.slice(row*size,(row+1)*size))
 const lo=Math.min(...rows[0],...rows[1]),hi=Math.max(...rows[0],...rows[1])
 c.fillStyle=navy;c.fillRect(0,0,640,175)
 c.font='16px system-ui';c.fillStyle='white'
 c.fillText(hi.toPrecision(3),5,21);c.fillText(lo.toPrecision(3),5,149)
 c.fillText('0',76,170);c.fillText(fixed(params.span)+' Å',561,170)
 rows.forEach((values,i)=>{
  c.beginPath();c.strokeStyle=i?orange:cyan;c.lineWidth=2
  values.forEach((v,j)=>c.lineTo(80+550*j/(size-1),145-130*(v-lo)/(hi-lo||1)));c.stroke()
 })
 $('lineKey').textContent='上端から '+fixed((row+.5)*params.span/size)+' Å　水色＝欠損前、橙＝欠損後。像の値（任意単位）'
 const source=+$('fftSource').value
 try{
  const {spectrum,filtered,width,N}=latticeFilter(source===2?images[1].map((v,i)=>v-images[0][i]):images[source],size,params.span,number('fftLo'),number('fftHi'))
  for(const [id,a] of [['fft',spectrum],['ifft',filtered]]){
   const pen=$(id).getContext('2d'),pixels=pen.createImageData(N,N)
   const low=a.reduce((s,v)=>Math.min(s,v),Infinity),high=a.reduce((s,v)=>Math.max(s,v),-Infinity)
   a.forEach((v,i)=>{pixels.data.fill(255*(v-low)/(high-low||1),i*4,i*4+3);pixels.data[i*4+3]=255})
   pen.putImageData(pixels,0,0)
  }
  $('fftKey').textContent='中央 '+fixed(width)+' Å 四方。左＝FFT（対数振幅、中心が原点、軸端 '+fixed(N/2/width)+' Å⁻¹）、右＝指定帯域の逆 FFT。切り出し境界の影響を含みます。'
 }catch(e){
  for(const id of ['fft','ifft'])$(id).getContext('2d').clearRect(0,0,256,256)
  $('fftKey').textContent=e.message
 }
}
$('scanRow').closest('details').ontoggle=analyzeImage
for(const id of ['scanRow','fftSource','fftLo','fftHi'])$(id).oninput=analyzeImage
function drawTilt(){
 if(!spots||!$('tilt').closest('details').open)return
 const c=$('rocking').getContext('2d'),t=+$('tilt').value*Math.PI/180
 c.fillStyle=navy;c.fillRect(0,0,size,size)
 if(!$('thickness').value||!$('thickness').validity.valid){$('tiltKey').textContent='厚さ 0.1～200 nm';return}
 const L=10*+$('thickness').value,s=diffractionScale()
 for(const p of spots)for(const sign of [-1,1]){
   const x=sign*p.x,y=sign*p.y*Math.cos(t)
   const u=Math.PI*L*(sign*p.y*Math.sin(t)+wavelength(params.kv)*(x*x+y*y)/2)
   const a=p.now/100*(u?Math.sin(u)/u:1)**2
   if(a<1e-9)continue
   c.globalAlpha=a**.25;c.fillStyle='white';c.beginPath()
   c.arc(size/2+x*s,size/2-y*s,2+5*c.globalAlpha,0,2*Math.PI);c.fill()
 }
 c.globalAlpha=1
 $('tiltKey').textContent=$('tilt').value+'° · 欠損後。元の晶帯の反射に限り、励起誤差と厚さによる sinc² の変化を示します。多重散乱・別の晶帯の反射は含みません。'
}
$('tilt').closest('details').ontoggle=drawTilt
$('tilt').oninput=$('thickness').oninput=drawTilt
function save(name,blob){
  if(!blob)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1200)
}
$('saveStem').onclick=()=>{
  $('stemIssue').textContent=''
  try{
    const keys=['kv','span','depth','slice','aperture','inner','outer','rms','configs','pixels']
    const script=multislice(parent,current,z.uvw,Object.fromEntries(keys.map(k=>[k,number(k)])))
    save('stem_multislice.py',new Blob([script],{type:'text/plain'}))
  }catch(e){$('stemIssue').textContent=e.message}
}
$('csv').onclick=()=>{
  const lines=['u,v,w,kV,camera_mm,h,k,l,gx_A^-1,gy_A^-1,d_A,r_mm,I_before,I_after,delta']
  for(const s of spots)for(const sign of [1,-1]){
    lines.push([...z.uvw,params.kv,params.length,...s.hkl.map(n=>n*sign),sign*s.x,sign*s.y,s.d,s.mm,s.before,s.now,s.change].join(','))
  }
  save('reflections.csv',new Blob([lines.join('\n')],{type:'text/csv'}))
}
$('imageSave').onclick=()=>{
  const page=document.createElement('canvas')
  page.width=3*(size+16)+16;page.height=2*height+222
  const c=page.getContext('2d')
  c.fillStyle='#192130';c.fillRect(0,0,page.width,page.height)
  c.font='600 22px system-ui';c.fillStyle='white'
  c.fillText((mode==='column'?'HAADF 近似　半値幅 '+params.width+' Å':'TEM 位相像　Δf = '+params.focus+' nm　Cs = '+params.cs+' mm')+
    '　['+z.uvw.join(' ')+']　'+params.kv+' kV　'+(current.mode==='average'?'平均占有率':(current.mode==='ordered'?'規則配置':'ランダム配置')+'　空孔 '+current.vacancies.length+' 個'),16,34)
  for(let i=0;i<3;i++){
    const x=16+i*(size+16)
    c.fillStyle='white';c.fillText(names[i],x,78)
    c.drawImage($('images').children[i].lastChild,x,92)
    c.drawImage($('patterns').children[i].lastChild,x,144+height)
  }
  c.fillText('電子回折　半径上限 '+params.radius+' Å⁻¹　カメラ長 '+params.length+' mm',16,height+129)
  c.font='20px system-ui'
  c.fillText('差分は欠損後 − 欠損前　青は低下、橙は増加。行ごとに差分の絶対値の最大で規格化。',16,2*height+174)
  c.fillText('緑の円は選択位置、破線は空孔の投影位置。薄い試料を想定した相対比較。',16,2*height+204)
  page.toBlob(blob=>save('tem.png',blob))
}
const pdf=pdfPanel(save)
function reset(){
  pdf.reset()
  for(const el of document.querySelectorAll('#tem input'))el.value=el.defaultValue
  $('rings').checked=true
  $('sort').value='loss'
  beam=[0,0,1];auto=true
  switchImage(1)
  microscopyExample()
  method('column')
}
$('demoTEM').onclick=reset
$('reset').onclick=$('clear').onclick=()=>{
  $('file').value=''
  document.querySelector('[data-mode="file"]').click()
  $('indices').value='1 1 1';$('orientation').value='axis'
  $('size').value='100'
  for(const id of ['edges','boundary','labels','bonds'])$(id).checked=id!=='labels'
  reset()
}
observeCell((model,result)=>{
  if(parent!==model)auto=true
  parent=model;current=result
  pdf.structure(parent,current)
  schedule()
})
reset()
