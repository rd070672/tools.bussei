export const fields={
 static:['静磁場',{
 magnet:'永久磁石',pair:'対向磁石',halbach:'ハルバッハ配列',loop:'円形コイル',solenoid:'ソレノイド',helmholtz:'ヘルムホルツコイル',iron:'電磁石',yoke:'ギャップ付き磁気回路',screen:'磁気シールド',custom:'自由配置'}],
 ac:['交流磁場・電磁誘導',{
 loop:'交流コイル',eddy:'渦電流',skin:'表皮効果',laminate:'積層板',iron:'インダクタ',transformer:'変圧器',heating:'誘導加熱',screen:'交流磁気シールド',custom:'自由配置'}],
 electro:['静電場',{
 plates:'平行平板・コンデンサ',dielectric:'多層誘電体',coax:'同軸電極',tip:'針状電極',custom:'自由配置'}],
 current:['電流分布',{
 wire:'均一導体',joint:'異種材料接合',thin:'薄膜抵抗',hole:'円孔・電流集中',four:'四端子測定',mix:'複合材料',custom:'自由配置'}]
}
export const conductor={copper:[5.8e7,1],aluminum:[3.5e7,1],steel:[1.4e6,1],soft:[2e6,100],ferrite:[.01,500],free:null}
export const axisModels=['loop','solenoid','helmholtz','iron','transformer','eddy','heating']
export const isMag=p=>p.mode==='static'||p.mode==='ac'
export const isAxis=p=>axisModels.includes(p.model)
export const isCoil=p=>isAxis(p)||p.model==='yoke'
export const isShield=p=>['screen','skin','laminate'].includes(p.model)
export function fieldDefault(mode='static',model=Object.keys(fields[mode][1])[0]){
 const p={mode,model,n:64,width:120,depth:10,diameter:24,thick:12,gap:12,angle:90,remanent:1.2,reverse:'same',
  turns:100,secondary:160,current:1,freq:50,mu:1,eps:4,sigma:5.8e7,voltage:1,external:1,
  material:'copper',layers:3,ratio:.5,muModel:'linear',bh:[],pieces:[],span:12,probeX:50,probeY:50,
  tolerance:1e-5,maxIter:60}
 if(isAxis(p))Object.assign(p,{n:96,width:200,diameter:40,thick:6,gap:20,probeX:0})
 if(model==='custom'&&isMag(p))p.pieces=[{shape:'rect',kind:'wire',x:32,y:50,w:12,h:12,value:1,angle:90},{shape:'rect',kind:'wire',x:68,y:50,w:12,h:12,value:-1,angle:90}]
 if(model==='solenoid')p.thick=60
 if(['iron','yoke','transformer'].includes(model))Object.assign(p,{mu:500,sigma:.01,material:'ferrite',thick:25})
 if(model==='screen')Object.assign(p,{n:96,mu:100,sigma:2e6,material:'soft',diameter:52,thick:6})
 if(['skin','laminate'].includes(model))Object.assign(p,{n:96,width:60,thick:24})
 if(['eddy','heating'].includes(model))Object.assign(p,{freq:100,thick:10,gap:6})
 if(mode==='current')Object.assign(p,{voltage:.001,depth:model==='thin'?.01:1})
 if(mode==='electro')Object.assign(p,{voltage:100,eps:2.1,gap:42})
 return p
}
// Uniform right triangles. Cell tags, impressed sources and coefficients
// are shared by the preview, weak form assembly and postprocessing.
export function fieldGrid(p){
 const axis=isAxis(p),mag=isMag(p),ac=p.mode==='ac',m=p.model,w=p.width
 const n=axis?p.n/2:p.n,h=p.n,dx=w/p.n,N=n*h
 const array=()=>new Float64Array(N)
 const tag=new Uint8Array(N),mu=array().fill(1),eps=array().fill(1),sigma=array(),mx=array(),my=array(),J=array(),sec=array()
 const D=p.diameter,T=p.thick,G=p.gap,R=D/2
 const warnings=[]
 const dir=p.angle*Math.PI/180
 let count=0,secondary=0
 for(let j=0;j<h;j++)for(let i=0;i<n;i++){
  const k=i+j*n,x=(i+.5-(axis?0:n/2))*dx,y=(h/2-j-.5)*dx,X=Math.abs(x),Y=Math.abs(y)
  const core=()=>{mu[k]=p.mu;sigma[k]=ac?p.sigma:0;tag[k]=2}
  function magnet(a,s=1){tag[k]=1;mu[k]=1.05;mx[k]=s*p.remanent*Math.cos(a);my[k]=s*p.remanent*Math.sin(a)}
  function coil(sign=1,fraction=1){J[k]=sign*fraction;count+=fraction;tag[k]=sign>0?3:4}
  if(m==='magnet'&&X<R&&Y<T/2)magnet(dir)
  if(m==='pair'&&X<R&&Y>=G/2&&Y<G/2+T)magnet(dir,y<0&&p.reverse==='opposite'?-1:1)
  if(m==='halbach'&&X<2.5*D&&Y<T/2)magnet(dir+Math.round(x/D)*Math.PI/2)
  if(m==='screen'&&Math.max(X,Y)>R&&Math.max(X,Y)<=R+T)core()
  if(m==='yoke'){
   if(Math.max(X,Y)<w*.32&&Math.max(X,Y)>w*.18&&!(x>0&&Y<G/2))core()
   if(Math.abs(x+w*.25)>w*.075&&Math.abs(x+w*.25)<w*.14&&Y<w*.14)coil(x<-w*.25?-1:1)
  }
  if(axis){
   if(m==='iron'||m==='transformer'){if(x<R*.6&&Y<w*.32)core()}
   // Area weights keep the prescribed winding cross section under refinement.
   const overlap=(u,size)=>Math.max(0,Math.min(u+dx/2,size/2)-Math.max(u-dx/2,-size/2))/dx
   const radial=overlap(x-R,D*.12)
   const fraction=(z,t)=>radial*overlap(y-z,t)
   let weight=fraction(0,T)
   if(m==='eddy'||m==='heating'){
    if(x<D&&y<0&&y>=-T)core()
    weight=fraction(G+D*.06,D*.12)
   }else if(m==='transformer'){
    weight=fraction((G+T)/2,T)
    const other=fraction(-(G+T)/2,T)
    if(other>0){sec[k]=other;secondary+=other;tag[k]=5}
   }else if(m==='helmholtz')weight=fraction(G/2,T)+fraction(-G/2,T)
   if(weight>0)coil(1,weight)
  }
  if(m==='skin'&&X<T/2)core()
  if(m==='laminate'&&X<T/2){
   const period=T/p.layers
   if(Math.abs((x+T/2)%period-period/2)<.39*period)core()
  }
  if(!mag){
   if(p.mode==='electro'){
    if(m==='plates'||m==='dielectric'){eps[k]=m==='plates'||(y+w/2)<p.ratio*w?p.eps:1;tag[k]=eps[k]===1?0:2}
    else if(m==='coax'){eps[k]=p.eps;tag[k]=Math.hypot(x,y)<R||Math.hypot(x,y)>G?3:2}
    else if(m==='tip'){eps[k]=p.eps;if(y>=0&&X<=dx+y*R/w)tag[k]=3}
   }else{
    sigma[k]=p.sigma
    if(m==='joint'&&x>0){sigma[k]*=p.ratio;tag[k]=2}
    if(m==='hole'&&Math.hypot(x,y)<R){sigma[k]*=1e-9;tag[k]=2}
    if(m==='mix'){
     const t=w/p.layers
     if(Math.hypot(x-t*Math.round(x/t),y-t*Math.round(y/t))<R){sigma[k]*=p.ratio;tag[k]=2}
    }
   }
  }
  if(m==='custom'){
   if(!mag&&p.mode==='electro')eps[k]=p.eps
   for(const q of p.pieces){
    const U=(x+w/2-q.x*w/100)/q.w,V=(w/2-y-q.y*w/100)/q.h
    if(!(q.shape==='rect'?Math.max(Math.abs(U),Math.abs(V))<=.5:U*U+V*V<=.25))continue
    if(q.kind==='magnet'){magnet(q.angle*Math.PI/180);continue}
    if(q.kind==='wire'){J[k]=q.value*1e6;tag[k]=q.value<0?4:3;continue}
    if(mag){core();mu[k]=q.value}
    else if(p.mode==='electro'){eps[k]=q.value;tag[k]=2}
    else {sigma[k]=q.value;tag[k]=2}
   }
  }
 }
 if(isCoil(p)){
  if(!count||m==='transformer'&&!secondary)throw Error('巻線が格子に入りません。寸法と分割数を確認してください。')
  for(let k=0;k<N;k++){
   J[k]*=p.turns*p.current*(['helmholtz','yoke'].includes(m)?2:1)/(count*dx*dx*1e-6)
   if(secondary)sec[k]*=p.secondary/(secondary*dx*dx*1e-6)
  }
 }
 const fixed=new Float64Array((n+1)*(h+1)).fill(NaN)
 if(['skin','laminate'].includes(m)&&T>w)throw Error('板厚は領域幅以下にしてください。')
 if(m==='coax'&&G>w/2)throw Error('外半径は領域幅の半分以下にしてください。')
 if(m==='coax'&&G<=R+dx)throw Error('外半径を内半径より大きくしてください。')
 const four=[-1.5,-.5,.5,1.5].map(v=>Math.round(n/2+v*p.span/dx))
 if(m==='four'&&(four[0]<0||four[3]>n||new Set(four).size!==4))throw Error('端子間隔を調整してください。')
 for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
  const k=j*(n+1)+i,x=(i-n/2)*dx,y=(h/2-j)*dx
  if(mag){
   if(i===0||i===n||j===0||j===h){
    // B_y = -dA/dx. Long strips are invariant along y.
    if(!['skin','laminate'].includes(m)||i===0||i===n)fixed[k]=isShield(p)?-p.external*x*1e-6:0
   }
  }else if(m==='coax'){
   if(Math.hypot(x,y)<=R)fixed[k]=p.voltage
   if(Math.hypot(x,y)>=G)fixed[k]=0
  }else if(m==='tip'){
   if(y>=0&&Math.abs(x)<=dx+y*R/w)fixed[k]=p.voltage
   if(j===h)fixed[k]=0
  }else if(m==='four'){
   if(j===0&&(i===four[0]||i===four[3]))fixed[k]=i===four[0]?p.voltage:0
  }else if(p.mode==='electro'){
   if(j===0||j===h)fixed[k]=j===0?p.voltage:0
  }else if(i===0||i===n)fixed[k]=i===0?p.voltage:0
 }
 if(ac&&p.width*.001*p.freq/299792458>.1)warnings.push('寸法が自由空間波長の1割を超えます。準静的近似の適用範囲を確認してください。')
 if(ac&&sigma.some(s=>s>0)){
  const delta=1e3/Math.sqrt(Math.PI*p.freq*4e-7*Math.PI*Math.max(...sigma)*Math.max(...mu))
  if(delta<3*dx)warnings.push('表皮深さが3要素幅未満です。分割数を増やすか解析領域を狭めてください。')
 }
 if(m==='laminate'&&T*.22/p.layers<dx)warnings.push('絶縁層の分割が不足しています。')
 if(mag&&!tag.some(Boolean))warnings.push('構造が格子上にありません。寸法や分割数を確認してください。')
 if((m==='halbach'&&5*D>w)||(m==='helmholtz'&&G<T)||(m==='screen'&&R+T>=w/2))warnings.push('構造の重なりや領域外へのはみ出しに注意してください。')
 return {n,h,axis,mag,ac,dx,tag,mu,eps,sigma,mx,my,J,sec,fixed,warnings,four}
}
