import {heat} from '../em/view.mjs'
import {mcField,mcOptions} from './models.mjs'
import {plasmaFields,species} from './plasma-models.mjs'
export const fmt=v=>Number.isFinite(v)?Number(v.toPrecision(5)):'—'
export function inputs(p,k,plasma){
 const [name,lo,hi,step]=plasma?plasmaFields[k]:mcField(p,k)
 const opts=plasma?(k==='species'?species:null):mcOptions[k]
 const list=opts?Object.keys(opts).filter(key=>(!Array.isArray(lo)||lo.includes(key))&&(key!=='electron'||p.mode==='orbit')):null
 return {name,key:k,lo,hi,step,list,opts}
}
const names={
 M:'磁化の大きさ',signed:'磁場方向の磁化',stagger:'交替磁化の大きさ',
 energy:'サイトあたりのエネルギー',accept:'更新率',cv:'比熱 / kB',chi:'磁化振幅の揺らぎ χ',binder:'Binder 累積量',T:'kBT',ess:'有効標本数の目安',err:'標準誤差の目安',tau:'自己相関による分散倍率',
 alpha:'短範囲規則度 αAB',order:'副格子規則度',fraction:'B の割合',local:'偏析層の B 濃度',
 grains:'連結粒数',diameter:'平均等価直径（格子）',length:'粒界長（格子辺数）',recryst:'再結晶率',inert:'第二相・気孔率',
 time:'経過時間 (s)',msd:'MSD (nm²)',D:'見かけの D (m²/s)',coverage:'平均占有数 / サイト',roughness:'表面粗さ RMS (ML)',
 horizontal:'左右貫通確率',vertical:'上下貫通確率',largest:'最大集団 / 全点',occupied:'実占有率',G:'平均コンダクタンス (S)',residual:'電流残差',
 radius:'ラーマー半径 (mm)',gyro:'サイクロトロン周波数 (Hz)',drift:'理論ドリフト vy (m/s)',measuredDrift:'平均 vy (m/s)',ns:'t (ns)',speed:'速さ (m/s)',x:'x (mm)',y:'y (mm)',z:'z (mm)',
 lambda:'デバイ長 (µm)',plasmaHz:'プラズマ周波数 (Hz)',maxError:'最大エネルギー誤差 (%)',maxField:'最大電場エネルギー (eV)',velocity:'vₜ (m/s)',ratio:'振動数 / 理論値',electric:'電場エネルギー (eV)',kinetic:'運動エネルギー (eV)',total:'全エネルギー (eV)',modeE:'電場モード振幅（符号付）',
 drop:'電位降下 (V)',width:'解析区間 (mm)',wallE:'壁面電場 (V/m)',bohm:'ボーム速度 (m/s)',ionFlux:'イオン束 (m⁻² s⁻¹)',
 meanEnergy:'平均入射エネルギー (eV)',meanAngle:'平均入射角 (°)',energySD:'エネルギー標準偏差 (eV)',collisions:'衝突経験率',mfp:'平均自由行程 (mm)',heat:'運動エネルギー束 (W/m²)',
 potential:'電位 (V)',ne:'nₑ / n₀',ni:'nᵢ / n₀',E:'E (V/m)',distance:'位置 (mm)',density:'nₑ / n₀',field:'E / E₀',
 histogram:'サイズ分布',corr:'相関関数 C(r)',structure:'構造因子 S(q)',profile:'横方向の平均分布',distribution:'速度分布',angles:'入射角分布',history:'電場モードの履歴'
}
export function name(p,k){
 if(k==='energy'&&['orbit','sheath'].includes(p.mode))return '粒子エネルギー (eV)'
 if(k==='distribution'&&p.mode==='impact')return '入射エネルギー分布'
 if(k==='chi'&&p.model==='anti')return '交替磁化の揺らぎ'
 if(k==='accept'&&p.method==='wolff')return '反転クラスター率'
 return names[k]||k
}
export const horizontal=p=>p.mode==='perc'?'試行番号':p.mode==='kinetic'?'t (s)':p.mode==='orbit'||p.mode==='pic'?'t (ns)':p.method==='wolff'?'クラスター更新回数':'MCS'
export function subAxis(p,k){
 return {corr:'r / a',structure:'q a / 2π',histogram:p.mode==='perc'?'サイト数':'D / a',profile:'x (nm)',distribution:p.mode==='impact'?'E (eV)':'v / vₜ',angles:'θ (°)',history:'ωₚₑ t',density:'x / λD',field:'x / λD'}[k]||'x (mm)'
}
export function legend(p){
 if(p.mode==='spin')return '水色と橙は正負のスピン、灰色は非磁性点です。'
 if(p.mode==='alloy')return 'A · cyan　 B · orange　 C · violet'
 if(p.mode==='grain')return '色は結晶粒番号、暗色は気孔、白は固定粒子です。'
 if(p.mode==='perc')return '橙は左右貫通、紫は上下貫通、水色は他の集団です。'
 if(p.mode==='kinetic')return '明るいほど占有数が多く、丸印は追跡粒子です。'
 return ''
}
const colors=['#101b31','#54d5e1','#ff945d','#ad86ff']
export function drawMC(canvas,p,f,slice,potential){
 const {n,h}=p,dx=canvas.width/n,dy=canvas.height/h,ctx=canvas.getContext('2d')
 if(potential&&f.voltage){heat(canvas,f.voltage,n,h);return}
 const shift=slice*n*h
 ctx.fillStyle=colors[0];ctx.fillRect(0,0,canvas.width,canvas.height)
 const max=p.mode==='kinetic'?Math.max(1,...f.data):1
 const palette=new Map()
 function color(v){
  if(p.mode==='grain')return v<0?'#f8fafc':v?'hsl('+(v*137.508%360)+' 56% 58%)':colors[0]
  if(p.mode==='spin')return v>0?colors[1]:v<0?colors[2]:'#566579'
  if(p.mode==='kinetic')return v?'hsl('+(195-150*v/max)+' 80% '+(42+25*v/max)+'%)':colors[0]
  return colors[v]
 }
 for(let j=0;j<h;j++)for(let i=0;i<n;i++){
  const k=j*n+i+shift,v=f.data[k],X=i*dx,Y=j*dy
  if(!palette.has(v))palette.set(v,color(v))
  ctx.fillStyle=palette.get(v)
  if(f.bonds){
   ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=dx*.18;ctx.beginPath()
   if(f.bonds[k]&1){ctx.moveTo(X+.5*dx,Y+.5*dy);ctx.lineTo(X-.5*dx,Y+.5*dy)}
   if(f.bonds[k]&2){ctx.moveTo(X+.5*dx,Y+.5*dy);ctx.lineTo(X+.5*dx,Y-.5*dy)}
   ctx.stroke();ctx.fillRect(X+.32*dx,Y+.32*dy,.36*dx,.36*dy)
  }else if(f.x){
   const t=Math.atan2(f.x[k],v)
   ctx.fillStyle='hsl('+(t*180/Math.PI+180)+' 70% '+(55+30*f.y[k])+'%)'
   ctx.fillRect(X,Y,dx+1,dy+1)
   if(dx>=9){
    ctx.save();ctx.translate(X+dx/2,Y+dy/2);ctx.rotate(-t)
    ctx.strokeStyle='#0d1935';ctx.lineWidth=1.4;ctx.beginPath()
    ctx.moveTo(-dx*.35,0);ctx.lineTo(dx*.35,0);ctx.lineTo(dx*.14,dx*.2);ctx.moveTo(dx*.35,0);ctx.lineTo(dx*.14,-dx*.2)
    ctx.stroke();ctx.restore()
   }
  }else ctx.fillRect(X,Y,dx+.4,dy+.4)
 }
 if(f.tracked>=0){
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath()
  ctx.arc((f.tracked%n+.5)*dx,(Math.floor(f.tracked/n)+.5)*dy,dx*.9,0,2*Math.PI);ctx.stroke()
 }
}
function bounds(rows,k){
 let l=Infinity,h=-Infinity
 for(const r of rows){l=Math.min(l,r[k]);h=Math.max(h,r[k])}
 if(l===h)return [l-1,l+1]
 return [l,h]
}
export function drawPlasma(canvas,p,r,f,view){
 const ctx=canvas.getContext('2d'),{width:W,height:H}=canvas
 ctx.fillStyle='#0e1930';ctx.fillRect(0,0,W,H)
 const orbit=p.mode==='orbit',pic=p.mode==='pic',impact=p.mode==='impact'
 let rows,xlabel,ylabel
 if(orbit){
  rows=r.path.map(([x,y,z])=>view==='xy'?[x,y]:view==='xz'?[x,z]:[y,z])
  xlabel=view[0]+' (mm)';ylabel=view[1]+' (mm)'
 }else if(pic){
  rows=Array.from({length:f.points.length/2},(_,i)=>[f.points[2*i],f.points[2*i+1]])
  xlabel='x / λD';ylabel='v / vₜ'
 }else if(impact){
  rows=r.ions;xlabel='E (eV)';ylabel='θ (°)'
 }else{
  rows=r.profile.map(v=>[v.distance,v[view]])
  xlabel='x (mm)';ylabel={potential:'V (V)',E:'E (V/m)',ni:'nᵢ / n₀',ne:'nₑ / n₀',speed:'v (m/s)',energy:'E (eV)'}[view]
 }
 let [left,right]=pic?[0,p.length]:bounds(rows,0),[bottom,top]=pic?[-r.peakSpeed,r.peakSpeed]:bounds(rows,1)
 const w=W-146,h=H-127
 if(orbit){
  const s=Math.max((right-left)/w,(top-bottom)/h)*1.08,cx=(left+right)/2,cy=(top+bottom)/2
  left=cx-s*w/2;right=cx+s*w/2;bottom=cy-s*h/2;top=cy+s*h/2
 }
 const X=x=>108+w*(x-left)/(right-left),Y=y=>66+h*(top-y)/(top-bottom)
 ctx.lineWidth=1.5;ctx.strokeStyle='#344763';ctx.fillStyle='#d6e5ff';ctx.font='23px sans-serif'
 for(let i=0;i<=4;i++){
  const t=i/4
  ctx.beginPath();ctx.moveTo(108+w*t,66);ctx.lineTo(108+w*t,66+h);ctx.moveTo(108,66+h*t);ctx.lineTo(108+w,66+h*t);ctx.stroke()
  ctx.textAlign='right';ctx.fillText(Number((top-(top-bottom)*t).toPrecision(3)),99,74+h*t,95)
  ctx.textAlign='center';ctx.fillText(Number((left+(right-left)*t).toPrecision(3)),108+w*t,H-30,100)
 }
 ctx.textAlign='left';ctx.fillText(ylabel,24,36);ctx.textAlign='right';ctx.fillText(xlabel,W-28,36)
 if(pic||impact){
  ctx.fillStyle='#50dae9aa'
  for(const [a,b] of rows)ctx.fillRect(X(a)-1.6,Y(b)-1.6,3.2,3.2)
 }else{
  ctx.strokeStyle='#54e0e9';ctx.lineWidth=3;ctx.beginPath()
  for(let i=0;i<rows.length&&(!orbit||i<=f.point);i++)ctx.lineTo(X(rows[i][0]),Y(rows[i][1]))
  ctx.stroke()
  if(orbit){const [a,b]=rows[f.point];ctx.fillStyle='#ffa055';ctx.beginPath();ctx.arc(X(a),Y(b),8,0,2*Math.PI);ctx.fill()}
 }
}
