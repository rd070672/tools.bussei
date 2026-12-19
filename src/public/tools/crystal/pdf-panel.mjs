import { qGrid, pairs, modelProfile, experimental, transform, parseProfile, maxima } from './epdf.mjs'

const $=id=>document.getElementById(id)
const fmt=x=>String(Number(x.toPrecision(5)))
const pointsFor=(f,window)=>({F:f,G:transform(f,window)})
export function pdfPanel(save) {
  const canvas=$('pdfGraph'),slider=$('pdfCursor')
  let model=true,original,actual,profile,first,second,axis,timer,request=0
  const plot=()=>$('pdfPlot').value
  function data(){
    const type=plot(),diff=$('pdfDelta').checked && second
    const a=first[type], b=second?.[type]
    if(diff)return {a:a.map(([x,y],i)=>[x,b[i][1]-y]),label:'差分（後 − 前）'}
    return {a,b,label:model?(b?'欠損前':'構造モデル'):'実測から変換'}
  }
  function draw(){
    if(!first || !canvas.clientWidth)return
    const {a,b,label}=data()
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.max(2,devicePixelRatio)
    canvas.width=w*dpr;canvas.height=h*dpr
    const c=canvas.getContext('2d')
    c.scale(dpr,dpr)
    const style=getComputedStyle(document.documentElement)
    const color=k=>style.getPropertyValue('--'+k).trim()
    const accent=document.documentElement.dataset.theme==='dark'?'#ffbc75':'#ad5011'
    const ink=color('ink')
    c.fillStyle=color('panel')
    c.fillRect(0,0,w,h)
    c.font='12px system-ui'
    const lo=a[0][0],hi=a.at(-1)[0],real=plot()==='G'
    const cursor=+slider.value
    if(real)$('pdfPeaks').value=String(cursor)
    let ymin=0,ymax=0
    for(const values of b?[a,b]:[a])for(const [,y] of values){
      ymin=Math.min(y,ymin);ymax=Math.max(y,ymax)
    }
    if(ymin===ymax){ymin=-1;ymax=1}
    const X=x=>51+(x-lo)/(hi-lo)*(w-74)
    axis=px=>lo+(hi-lo)*(px-51)/(w-74)
    const Y=y=>h-48-(y-ymin)/(ymax-ymin)*(h-92)
    function line(x1,y1,x2,y2,color){
      c.strokeStyle=color;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
    }
    c.fillStyle=ink
    c.fillText(real?'G(r)  (Å⁻²)':'F(Q)  (Å⁻¹)',2,17)
    c.fillStyle=color('blue')
    c.fillText('━ '+label,88,17,w-94)
    if(b){c.fillStyle=accent;c.fillText('┄ 欠損後',Math.min(175,w-70),17)}
    c.fillStyle=ink
    c.textAlign='right'
    for(let i=0;i<=4;i++){
      const y=ymin+(ymax-ymin)*i/4
      c.fillText(String(Number(y.toPrecision(3))),45,Y(y)+4,43)
      line(X(lo),Y(y),X(hi),Y(y),color('line'))
    }
    c.textAlign='center'
    const ticks=w<360?4:6
    for(let i=0;i<=ticks;i++){
      const x=lo+(hi-lo)*i/ticks
      c.fillText(String(Number(x.toFixed(2))),X(x),h-29,42)
    }
    c.fillText(real?'原子間距離 r（Å）':'散乱ベクトルの大きさ Q（Å⁻¹）',w/2,h-6)
    line(X(lo),Y(0),X(hi),Y(0),color('sub'))
    const [x,v]=a[cursor]
    line(X(x),Y(ymin),X(x),Y(ymax),color('sub'))
    c.lineWidth=1.6
    for(const values of b?[a,b]:[a]){
      c.strokeStyle=values===a?color('blue'):accent
      c.setLineDash(values===a?[]:[6,4])
      c.beginPath()
      for(const [x,y] of values)c.lineTo(X(x),Y(y))
      c.stroke()
    }
    c.fillStyle=ink;c.beginPath();c.arc(X(x),Y(v),3,0,2*Math.PI);c.fill()
    const unit=real?' Å⁻²':' Å⁻¹'
    const msg=(real?'r = ':'Q = ')+fmt(x)+(real?' Å':' Å⁻¹')+'　'+label+' '+fmt(v)+unit+
      (b?'　欠損後 '+fmt(b[cursor][1])+unit+'　差 '+fmt(b[cursor][1]-v)+unit:'')
    $('pdfValue').textContent=msg
    slider.setAttribute('aria-valuetext',msg)
  }
  function setPlot(){
    if(!first)return
    const {a}=data()
    slider.max=a.length-1
    const peaks=plot()==='G'?maxima(a):[]
    $('pdfPeakLabel').hidden=!peaks.length
    $('pdfPeaks').replaceChildren(...peaks.map(i=>new Option(a[i][0].toFixed(2)+' Å',String(i))))
    let index=peaks[0]??0
    if(!peaks.length || !model || $('pdfDelta').checked){
      for(let i=1;i<a.length;i++)if(Math.abs(a[i][1])>Math.abs(a[index][1]))index=i
    }
    slider.value=index
    draw()
  }
  function message(text,warning=false){
    $('pdfMessage').textContent=text
    $('pdfMessage').classList.toggle('warning',warning)
  }
  function compute(){
    const lo=$('pdfLo').valueAsNumber,hi=$('pdfHi').valueAsNumber
    const lorch=$('pdfWindow').value==='lorch'
    let note=''
    try{
      const grid=qGrid(lo,hi)
      if(model){
        if(!original||!actual)throw Error('構造と欠損の設定を確認してください。')
        const run=m=>pointsFor(modelProfile(pairs(m),grid),lorch)
        first=run(original)
        if(actual.vacancies?.length||actual.occupancies?.size)second=run(actual)
      }else{
        if(!profile){message('解析するデータを選んでください。');return}
        const {points,multiplier}=experimental(profile,$('pdfKind').value,actual,lo,hi,$('pdfScale').value)
        if(multiplier)note='　倍率 '+fmt(multiplier)
        first=pointsFor(points,lorch)
      }
      const f=first.F
      message('Q = '+fmt(f[0][0])+' 〜 '+fmt(f.at(-1)[0])+' Å⁻¹　'+f.length+' 点'+note)
      $('pdfDeltaLabel').hidden=!second
      if(!second)$('pdfDelta').checked=false
      $('pdfOutput').hidden=false
      setPlot()
    }catch(e){first=second=null;message(e.message,true)}
  }
  function schedule(){
    clearTimeout(timer)
    first=second=null
    $('pdfOutput').hidden=true
    message('計算中…')
    timer=setTimeout(compute,165)
  }
  function mode(isModel){
    model=isModel
    for(const el of $('pdfMode').children)el.setAttribute('aria-pressed',String((el.dataset.pdf==='model')===model))
    $('pdfSource').hidden=model
    schedule()
  }
  for(const el of $('pdfMode').children)el.onclick=()=>mode(el.dataset.pdf==='model')
  $('pdfKind').onchange=()=>{
    $('pdfScaleGroup').hidden=$('pdfKind').value!=='intensity'
    schedule()
  }
  $('pdfFile').onchange=async e=>{
    const file=e.target.files[0],token=++request
    profile=null
    schedule()
    if(!file)return
    try{
      if(file.size>3000000)throw Error('ファイルを 3 MB 以内にしてください。')
      const points=parseProfile(await file.text())
      if(token!==request)return
      profile=points
      schedule()
    }catch(error){
      if(token!==request)return
      clearTimeout(timer)
      message(error.message,true)
    }
  }
  $('pdfFile').ondrop=e=>e.stopPropagation()
  for(const id of ['pdfLo','pdfHi','pdfWindow','pdfScale'])$(id).oninput=schedule
  $('pdfPlot').onchange=$('pdfDelta').onchange=setPlot
  slider.oninput=draw
  $('pdfPeaks').onchange=()=>{slider.value=$('pdfPeaks').value;draw()}
  canvas.onclick=e=>{
    const q=axis(e.offsetX),a=first[plot()]
    let near=0
    for(let i=1;i<a.length;i++)if(Math.abs(a[i][0]-q)<Math.abs(a[near][0]-q))near=i
    slider.value=near
    draw()
  }
  $('pdfCSV').onclick=()=>{
    const {a,b}=data(),g=plot()==='G'
    const head=(g?'r_A,G_A^-2':'Q_A^-1,F_A^-1')+(b?'_before,after,difference':$('pdfDelta').checked?'_difference':'')
    const rows=a.map(([x,y],i)=>b?[x,y,b[i][1],b[i][1]-y].join(','):[x,y].join(','))
    save('epdf-'+plot()+'.csv',new Blob([[head,...rows].join('\n')],{type:'text/csv'}))
  }
  $('pdfPNG').onclick=()=>{
    const name='epdf-'+plot()+'.png'
    canvas.toBlob(b=>save(name,b))
  }
  new ResizeObserver(draw).observe(canvas)
  window.addEventListener('palette',draw)
  return {
    reset(){
      request++
      profile=null
      $('pdfKind').value='S';$('pdfPlot').value='G';$('pdfWindow').value='lorch'
      $('pdfScaleGroup').hidden=true
      $('pdfDelta').checked=false
      mode(true)
    },
    structure(a,b){original=a;actual=b;schedule()}
  }
}
