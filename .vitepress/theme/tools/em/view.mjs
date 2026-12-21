export const fmt=v=>Number.isFinite(v)?Number(v.toPrecision(5)):'—'
export const metrics={
 RL:'反射損失 (dB)',SE:'シールド効果 (dB)',T:'透過率',A:'吸収率',amplitude:'観測点の振幅',
 peak:'最大振幅',probePeak:'観測点の最大振幅',peakFrequency:'ピーク周波数',minRL:'最小反射損失 (dB)',bandwidth:'最長 −10 dB 帯域幅',tail:'終盤の残留振幅 (%)',Q:'半値幅による見かけの Q',
 center:'中心磁束密度 (T)',maxB:'最大磁束密度 (T)',
 L:'インダクタンス (H)',M:'相互インダクタンス (H)',emf:'二次開放電圧の振幅 (V)',uniform:'中央10%の磁場変動幅 (%)',force:'吸引力の概算 (N)',
 shield:'遮蔽係数',skin:'表皮深さ (mm)',power:'ジュール損失 (W)',Rac:'反映抵抗 (Ω)',X:'リアクタンス (Ω)',
 C:'静電容量 (F)',energy:'静電エネルギー (J)',maxE:'最大電場 (V/m)',I:'総電流 (A)',R:'抵抗 (Ω)',conductivity:'実効導電率 (S/m)',R4:'四端子抵抗 (Ω)',iterations:'反復回数',residual:'相対変化'
}
export function metricName(k,p){
 if(k==='R'&&p.mode==='layers')return '反射率'
 if(k==='peakFrequency'||k==='bandwidth')return (k==='peakFrequency'&&p.mode==='layers'?'反射極小の周波数':metrics[k])+' ('+p.band+')'
 if(k==='peak'||k==='probePeak')return metrics[k]+(p.pol==='TM'?' (V/m)':' (A/m)')
 return metrics[k]
}
export const units={B:'|B| (T)',Bx:'Bx (T)',By:'By (T)',H:'|H| (A/m)',A:'A (Wb/m)',J:'J (A/m²)',loss:'発熱密度 (W/m³)',V:'V (V)',E:'|E| (V/m)',Ex:'Ex (V/m)',Ey:'Ey (V/m)',D:'|D| (C/m²)',flux:'磁束線の関数',geometry:'材料・形状',
 Ez:'Ez (V/m)',Hz:'Hz (A/m)',Hx:'Hx (A/m)',Hy:'Hy (A/m)',E2:'|E|² (V²/m²)',S:'|S| (W/m²)',energy:'エネルギー密度 (J/m³)'}
export function waveArray(frame,p,k,g){
 if(['Ez','Hz'].includes(k))return frame.main
 if(['Ex','Hx'].includes(k))return frame.x
 if(['Ey','Hy'].includes(k))return frame.y
 return Float32Array.from(frame.main,(v,i)=>{
  const t=frame.x[i]**2+frame.y[i]**2
  const E2=p.pol==='TM'?v*v:t,H2=p.pol==='TM'?t:v*v
  return k==='S'?Math.sqrt(E2*H2):k==='E2'?E2:.5*(8.8541878e-12*g.mat[i]*E2+1.256637e-6*g.mag[i]*H2)
 })
}
export function phaseArray(r,k,angle,repr){
 const a=r.values[k],b=r.quadrature[k]
 if(!b.some(Boolean)&&!['J','Bx','By','A','flux'].includes(k))return a
 const t=angle*Math.PI/180
 return Float64Array.from(a,(v,i)=>repr==='phase'?Math.atan2(b[i],v)*180/Math.PI:repr==='abs'?Math.hypot(v,b[i]):v*Math.cos(t)-b[i]*Math.sin(t))
}
const stops=[[13,23,58],[28,82,158],[15,175,198],[239,213,96],[243,78,56]]
const diverge=[[34,93,211],[46,211,255],[15,25,53],[255,158,88],[254,61,72]]
function palette(t,ramp){
 const f=Math.min(3.999,Math.max(0,t*4)),a=Math.floor(f)
 return ramp[a].map((v,i)=>Math.round(v+(f-a)*(ramp[a+1][i]-v)))
}
export function heat(canvas,data,n,h,tag,probe,opts={}){
 const ctx=canvas.getContext('2d')
 let lo=Infinity,hi=-Infinity
 for(const z of data){lo=Math.min(lo,z);hi=Math.max(hi,z)}
 const both=lo<0||opts.scale>0
 if(both){hi=opts.scale||Math.max(Math.abs(lo),hi);lo=-hi}
 if(!both&&hi-lo<1e-9*Math.abs(hi))lo=0
 const W=canvas.width,H=canvas.height,sx=W/n,sy=H/h
 const image=document.createElement('canvas')
 image.width=n;image.height=h
 const q=image.getContext('2d'),pixels=q.createImageData(n,h),colors=[[16,30,60],[58,195,220],[134,111,231],[236,127,69],[65,140,238],[239,190,54]]
 const lut=Array.from({length:256},(_,t)=>palette(t/255,both?diverge:stops))
 for(let k=0;k<data.length;k++){
  const color=opts.geometry?colors[tag[k]]||[185,196,209]:lut[Math.max(0,Math.min(255,Math.round(255*(data[k]-lo)/(hi-lo||1))))]
  pixels.data.set(color,k*4);pixels.data[k*4+3]=255
 }
 q.putImageData(pixels,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,W,H)
 if(opts.mesh){
  ctx.beginPath()
  for(let j=0;j<h;j++)for(let i=0;i<n;i++){
   ctx.moveTo(i*sx,(j+1)*sy);ctx.lineTo(i*sx,j*sy);ctx.lineTo((i+1)*sx,j*sy);ctx.lineTo(i*sx,(j+1)*sy)
  }
  ctx.strokeStyle='#ffffff45';ctx.lineWidth=.7;ctx.stroke()
 }
 if(tag){
  ctx.beginPath()
  for(let k=0;k<tag.length;k++){
   const i=k%n,j=Math.floor(k/n)
   if(i&&tag[k]!==tag[k-1]){ctx.moveTo(i*sx,j*sy);ctx.lineTo(i*sx,(j+1)*sy)}
   if(j&&tag[k]!==tag[k-n]){ctx.moveTo(i*sx,j*sy);ctx.lineTo((i+1)*sx,j*sy)}
  }
  ctx.strokeStyle='#faf8feb0';ctx.lineWidth=1.4;ctx.stroke()
 }
 if(opts.contour){
  const a=opts.contour,L=Math.min(...a),step=(Math.max(...a)-L)/18
  ctx.beginPath()
  if(step)for(let j=0;j<h-1;j++)for(let i=0;i<n-1;i++){
   const k=j*n+i,corners=[k,k+1,k+1+n,k+n],xs=[0,1,1,0],ys=[0,0,1,1],z=corners.map(k=>a[k])
   for(let t=1;t<18;t++){
    const level=L+t*step
    let move=true
    for(let e=0;e<4;e++){
     const b=(e+1)%4
     if((z[e]>level)===(z[b]>level))continue
     const f=(level-z[e])/(z[b]-z[e])
     ctx[move?'moveTo':'lineTo']((i+.5+xs[e]+f*(xs[b]-xs[e]))*sx,(j+.5+ys[e]+f*(ys[b]-ys[e]))*sy);move=!move
    }
   }
  }
  ctx.strokeStyle='#ffffffa8';ctx.lineWidth=1.4;ctx.stroke()
 }
 if(opts.arrows){
  ctx.beginPath()
  const stride=Math.max(1,Math.ceil(n/18))
  for(let j=1;j<h;j+=stride)for(let i=1;i<n;i+=stride){
   const [x,y]=opts.arrows(i+n*j),l=Math.hypot(x,y)
   if(l<1e-15)continue
   const X=(i+.5)*sx,Y=(j+.5)*sy,u=x/l*stride*sx*.32,v=y/l*stride*sx*.32
   ctx.moveTo(X-u,Y-v);ctx.lineTo(X+u,Y+v);ctx.lineTo(X+.6*u+.23*v,Y+.6*v-.23*u)
   ctx.moveTo(X+u,Y+v);ctx.lineTo(X+.6*u-.23*v,Y+.6*v+.23*u)
  }
  ctx.lineWidth=1.6;ctx.strokeStyle='#ffffffe6';ctx.stroke()
 }
 if(probe){
  const x=(probe[0]+.5)*sx,y=(probe[1]+.5)*sy
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.moveTo(x,0);ctx.lineTo(x,H)
  ctx.setLineDash([6,7]);ctx.strokeStyle='#ffffff90';ctx.stroke();ctx.setLineDash([])
  ctx.beginPath();ctx.arc(x,y,8,0,2*Math.PI);ctx.lineWidth=5;ctx.strokeStyle='#101b35';ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke()
 }
 return {lo,hi,both}
}
