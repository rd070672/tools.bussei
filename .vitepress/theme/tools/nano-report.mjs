import {range} from './nano-image.mjs'

// A single displayed frame, unlike the whole-run kinetics CSV.
export function summary(m,t,s){
  const {g,p,area}=m
  const nano=p.mode==='nano'
  return {
    mode:p.mode,seed:p.seed,shape:p.shape,width_nm:g.w,height_nm:g.h,nx:g.nx,ny:g.ny,
    boundary:g.round?'open':p.boundary,sites:p.count,spacing_nm:p.spacing,lloyd_steps:p.relax,
    boundary_width_nm:p.band,rate_nm_s:nano?p.rate:1,distribution:nano?p.distribution:'fixed',
    rate_cv_percent:nano&&p.distribution!=='fixed'?p.cv:0,initial_radius_nm:nano?p.radius:0,
    nucleation:nano?p.birth:'all',growth:nano?p.habit:'circle',
    time_s:Math.max(0,t),transformed_percent:100*s.filled/area,
    untransformed_percent:100*(area-s.filled)/area,interior_percent:100*(s.filled-s.edges)/area,
    boundary_percent:100*s.edges/area,grain_count:s.count,
    mean_nm:s.count?s.mean:'',sd_nm:s.count?s.sd:'',min_nm:s.count?s.min:'',max_nm:s.count?s.max:'',
    cv_percent:s.mean?100*s.sd/s.mean:''
  }
}

export function report(canvas,source,m,t,s,{histogram,curve,view,series,views,units,edges,scale,fmt,translate}){
  const data=summary(m,t,s),nano=m.p.mode==='nano',tr=translate
  const ink='#182b46',muted='#50627a',accent='#5c41bc',green='#007b7d',rule='#d4dce7'
  const pct=v=>v.toFixed(2)+'%'
  const fraction=tr(nano?'結晶化率':'充填面積率'),other=tr(nano?'残留アモルファス':'未充填')
  canvas.width=2400
  canvas.height=1640
  const c=canvas.getContext('2d')
  c.scale(2,2)
  function text(value,x,y,size=17,weight=400,color=ink,align='left',max=1100){
    c.font=weight+' '+size+'px "Segoe UI","Yu Gothic",sans-serif'
    c.fillStyle=color;c.textAlign=align
    c.fillText(value,x,y,max)
  }
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  rect(0,0,1200,820,'white')
  rect(44,34,6,35,accent)
  text(tr(nano?'アモルファス・ナノ結晶':'ボロノイ多結晶'),64,62,31,700)
  text('Bussei Tools   /   tools.bussei.jp/tools/nucleation-growth',1156,59,18,600,accent,'right')
  const conditions=[m.g.w+' × '+m.g.h+' nm',tr('核数')+' '+m.p.count,tr('乱数シード')+' '+m.p.seed,
    tr('粒界幅')+' '+m.p.band+' nm',tr(m.g.py?'縦横とも周期':m.g.px?'横方向のみ周期':'非周期')]
  text(conditions.join('     ·     '),44,104,19,500,muted,'left',1112)
  rect(44,125,1112,1,rule)

  // Preserve metric aspect ratio even if the shorter pixel count was rounded.
  const k=532/Math.max(m.g.w,m.g.h),w=m.g.w*k,h=m.g.h*k
  c.imageSmoothingEnabled=false
  c.drawImage(source,44+(532-w)/2,154+(532-h)/2,w,h)
  text(tr(views[view]),44,720,18,600)
  const bar=k*scale
  rect(576-bar,711,bar,5,ink)
  text(fmt(scale)+' nm',562-bar,720,16,600,ink,'right')
  if(units[view]||view==='angle'){
    const gradient=c.createLinearGradient(88,0,428,0)
    const colors=view==='angle'?['#e06060','#e0e060','#60e060','#60e0e0','#6060e0','#e060e0','#e06060']:['#3853bc','#33cace','#fdd753']
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color))
    rect(88,740,340,12,gradient)
    text('0',72,753,16,400,ink,'right')
    text(view==='angle'?'360°':fmt(range(s.grains,view))+' '+units[view],440,753,16)
  }else if(view==='phase'){
    const items=[['#4dcdbf',tr('粒内')],['#182336',other]]
    if(edges)items.push(['#fdc065',tr('粒界')])
    items.forEach(([color,title],i)=>{rect(44+i*180,740,14,14,color);text(title,65+i*180,753,15,500,muted,'left',155)})
  }else text(m.g.nx+' × '+m.g.ny+' px',44,753,16,400,muted)

  const metrics=[[fraction,pct(data.transformed_percent)],[tr('平均粒径'),s.count?fmt(s.mean)+' nm':'—'],[tr('結晶粒数'),s.count]]
  metrics.forEach(([label,value],i)=>{
    text(label,624+i*186,171,17,600,muted)
    text(value,624+i*186,211,31,700,i===0?accent:ink,'left',160)
  })
  const phases=[other+' '+pct(data.untransformed_percent),tr('粒内')+' '+pct(data.interior_percent),tr('粒界')+' '+pct(data.boundary_percent)]
  text(phases.join('    '),624,248,16,500,muted,'left',532)
  rect(624,271,532,1,rule)

  function axes(y,top,max){
    for(const f of [0,.5,1])rect(684,y-122*f,470,1,rule)
    text(top,674,y-115,15,500,muted,'right')
    text('0',674,y+5,15,500,muted,'right')
    text('0',684,y+23,15,500,muted)
    text(max,1154,y+23,15,500,muted,'right')
  }
  const {bins,peak,max}=histogram
  text(tr(views[series])+'  /  '+tr('分布（粒数）'),624,310,19,600)
  axes(456,peak,fmt(max)+' '+units[series])
  const step=470/bins.length
  bins.forEach((n,i)=>{
    const height=122*n/peak
    rect(686+i*step,456-height,step-4,height,accent)
  })
  text(tr('粒径')+'   '+tr('標準偏差')+'  '+(s.count?fmt(s.sd)+' nm      CV  '+pct(data.cv_percent):'—'),624,513,16,500,muted,'left',532)
  rect(624,538,532,1,rule)
  text(tr(nano?'結晶化率の時間変化':'充填面積率の時間変化'),624,577,19,600)
  text('t = '+fmt(data.time_s)+' s',1156,577,18,600,green,'right')
  axes(724,'100%',fmt(m.end)+' s')
  c.beginPath()
  curve.forEach(([,f],i)=>c.lineTo(684+470*i/(curve.length-1),724-122*f))
  c.strokeStyle=green;c.lineWidth=3;c.stroke()
  c.beginPath();c.arc(684+470*data.time_s/(m.end||1),724-122*s.filled/m.area,7,0,Math.PI*2)
  c.fillStyle=green;c.fill();c.strokeStyle='white';c.lineWidth=2;c.stroke()

  rect(44,769,1112,1,rule)
  const rates={log:'対数正規分布',fixed:'一定',normal:'正規分布（正値）',uniform:'一様分布',two:'二峰性分布'}
  const details=[tr('平均成長速度')+' '+data.rate_nm_s+' nm/s',tr(rates[data.distribution]),'CV '+data.rate_cv_percent+'%',
    tr(data.nucleation==='all'?'同時核生成':'連続核生成'),'Lloyd × '+m.p.relax]
  text(details.join('    ·    '),44,799,16,500,muted,'left',1112)
}
