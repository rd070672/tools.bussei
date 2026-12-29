export const waves={
 wave:['電磁波の伝搬',{
  vacuum:'一様媒質・自由空間',interface:'反射・屈折',slit:'単スリット',double:'二重スリット',scatter:'円柱散乱',lens:'両凸レンズ',antenna:'開口アンテナ',custom:'自由配置'}],
 layers:['多層膜・電波吸収',{
  film:'単層膜',multi:'多層膜',coat:'反射防止膜',mirror:'誘電体多層ミラー',absorber:'金属背面吸収体',shield:'導電性シールド'}],
 guide:['導波路・共振器',{
  plates:'平行平板導波路',core:'誘電体導波路',bend:'曲がり導波路',branch:'分岐導波路',cavity:'矩形共振器',ring:'リング共振器'}],
 pattern:['周期構造',{
  lattice:'フォトニック結晶',grating:'回折格子',split:'分割リング配列',defect:'線欠陥導波路'}]
}
export const lights={glass:[2.25,1,0],air:[1,1,0],ptfe:[2.1,1,0],silica:[3.8,1,0],alumina:[9.6,1,0],silicon:[11.7,1,0],lossy:[6,1.5,2],free:null}
export function waveDefault(mode='wave',model=Object.keys(waves[mode][1])[0]){
 const layer=mode==='layers',guide=mode==='guide',pattern=mode==='pattern'
 const p={mode,model,band:'GHz',freq:10,width:150,n:layer?600:200,steps:0,pol:'TM',edge:layer||pattern?'periodic':'open',
  signal:guide?'pulse':'cw',source:guide?'beam':'plane',angle:0,waist:12,mat:'glass',eps:2.25,mu:1,sigma:0,amp:1,
  diameter:26,gap:18,aperture:10,period:pattern?21:19,fill:9,rows:5,thick:5,sub:1,back:'air',repeat:1,
  layers:[],measured:[],pieces:[],probeX:pattern?85:78,probeY:50,start:5,end:15,disp:'fixed',strength:3,pole:9,damp:1}
 if(guide)Object.assign(p,{aperture:22,diameter:45,gap:4,waist:8,probeX:72})
 // Silicon rods, r/a = 0.2: the TM gap covers 7 GHz.
 const crystal={mat:'silicon',eps:11.7,period:15,fill:6,rows:5,freq:7,n:250}
 const overrides={
  plates:{signal:'cw'},vacuum:{mat:'air',eps:1},interface:{angle:25,source:'beam',waist:24},antenna:{aperture:22,source:'beam'},double:{gap:28,freq:20,end:25},
  lens:{diameter:75},cavity:{diameter:50,aperture:41,probeX:57},ring:{aperture:6,probeY:72,waist:4},
  bend:{probeY:27},branch:{probeY:29},lattice:crystal,defect:{...crystal,source:'beam'},grating:{freq:20,end:25},split:{pol:'TE',gap:4},
  coat:{sub:5.0625},mirror:{repeat:4,mat:'alumina',eps:9.6,thick:2.42},
  absorber:{mat:'lossy',eps:6,mu:1.5,sigma:2,back:'pec',thick:2.5,probeX:32},
  shield:{mat:'free',eps:1,sigma:12,thick:3},multi:{repeat:1}}
 Object.assign(p,overrides[model])
 if(model==='custom')p.pieces=[{shape:'ellipse',kind:'medium',x:50,y:50,w:30,h:30,value:3,angle:0}]
 if(model==='multi'||model==='mirror')p.layers.push({eps:model==='multi'?2.1:2.25,mu:1,sigma:0,thick:5})
 return p
}
export const units=p=>p.band==='GHz'?1e9:1e12
export const length=p=>p.band==='GHz'?1e-3:1e-6
export const c=299792458,z0=376.730313668,eps0=1/(c*z0)
export function stack(p){
 const base=[{thick:p.thick,eps:p.eps,mu:p.mu,sigma:p.sigma,primary:true},...p.layers]
 return Array.from({length:p.repeat},()=>base).flat()
}
export function waveGrid(p){
 const {n,mode,model:m,width:w,eps,mu,sigma}=p
 const flat=mode==='layers',h=flat?1:Math.round(n*.7),dx=w/n,unit=length(p),dt=.65*dx*unit/c
 const mat=new Float32Array(n*h).fill(1),mag=new Float32Array(n*h).fill(1),loss=new Float32Array(n*h),tag=new Uint8Array(n*h)
 const layers=flat?stack(p):[],thickness=layers.reduce((t,a)=>t+a.thick,0),offset=(w-thickness)/2
 if(flat&&thickness>.64*w)throw Error('膜が厚すぎます。領域幅を広げてください。')
 const D=p.diameter,a=p.aperture,g=p.gap,b=p.period,r=p.fill
 const sourceY=m==='ring'?.72*h:h/2
 const src=m==='cavity'?Math.max(Math.round(n*.45),Math.floor(n*(.5-D/(4*w)))):Math.round(n*.13)
 function medium(k,E=eps,M=mu,S=sigma,id=1){mat[k]=E;mag[k]=M;loss[k]=S;tag[k]=id}
 function metal(k){tag[k]=255;mat[k]=1;mag[k]=1;loss[k]=0}
 for(let j=0;j<h;j++)for(let i=0;i<n;i++){
  const k=i+j*n,X=(i+.5)*dx,x=X-w/2,y=(j+.5-h/2)*dx,Y=Math.abs(y),u=Math.abs(x)
  if(flat){
   let l=X-offset
   if(l<0)continue
   if(l>=thickness){if(p.back==='pec')metal(k);else if(p.sub!==1)medium(k,p.sub,1,0,25);continue}
   for(let t=0;t<layers.length;t++){
    const q=layers[t]
    if(l<q.thick){medium(k,q.eps,q.mu,q.sigma,t%2+1);break}
    l-=q.thick
   }
  }else if(m==='vacuum')medium(k)
  else if(m==='interface'&&x>0)medium(k)
  else if((m==='slit'||m==='double')&&u<=dx&&Math.abs(Y-(m==='double'?g/2:0))>=a/2)metal(k)
  else if(m==='scatter'&&Math.hypot(x,y)<D/2)medium(k)
  else if(m==='lens'&&Math.hypot(u+D*.55,y)<D*.75)medium(k)
  else if((m==='antenna'||m==='plates')&&Math.abs(Y-a/2)<dx&&(m==='plates'||x<-.08*w))metal(k)
  else if(m==='core'&&Y<a/2)medium(k)
  else if(m==='bend'&&Math.abs(y+.16*w*Math.min(1,Math.max(0,(x/w+.12)/.24)))<a/2)medium(k)
  else if(m==='branch'&&Math.abs(Y-Math.min(.15*w,Math.max(0,.7*x)))<a/2)medium(k)
  else if(m==='cavity'&&u<D/2+dx&&Y<a/2+dx&&(u>=D/2-dx||Y>=a/2-dx))metal(k)
  else if(m==='ring'&&(Math.abs(j+.5-sourceY)*dx<a/2||Math.abs(Math.hypot(x,(j+.5-sourceY)*dx+a+g+D/2)-D/2)<a/2))medium(k)
  else if(mode==='pattern'){
   const xx=x+((p.rows-1)%2)*b/2,v=xx-b*Math.round(xx/b),z=y-b*Math.round(y/b)
   if(m==='grating'){if(u<dx&&Math.abs(z)<r/2)metal(k)}
   else if(u<p.rows*b/2){
    if(m==='split'){if(Math.abs(Math.hypot(v,z)-r/2)<dx&&!(v>0&&Math.abs(z)<g/2))metal(k)}
    else if(Math.hypot(v,z)<r/2&&(m!=='defect'||Y>b/2))medium(k)
   }
  }else if(m==='custom'){
   for(const q of p.pieces){
    const U=(X-q.x*w/100)/q.w,V=((j+.5)*dx-q.y*h*dx/100)/q.h
    if(q.shape==='rect'?Math.max(Math.abs(U),Math.abs(V))<=.5:U*U+V*V<=.25){
     if(q.kind==='pec')metal(k);else medium(k,q.value,1,0)
    }
   }
  }
 }
 let maxN=1
 for(let k=0;k<mat.length;k++)maxN=Math.max(maxN,Math.sqrt(mat[k]*mag[k]))
 const f=p.freq*units(p)
 const period=1/(f*dt),ppw=c/(dx*unit*f*maxN)
 const transit=n*maxN/.65
 const needed=Math.ceil((2*transit+(p.signal==='pulse'?20:10)*period)*(m==='cavity'||m==='ring'?2:1))
 const steps=p.steps||Math.min(25000,Math.max(1500,Math.ceil(needed/50)*50))
 const warnings=[]
 if(f*dt>=.5)throw Error('波源周波数がナイキスト限界以上です。格子数を増やすか領域幅を小さくしてください。')
 if(!flat&&p.end*units(p)>1/(2*dt))throw Error('表示帯域が標本化周波数の半分を超えています。')
 if(steps<needed)warnings.push('計算時間が短い可能性があります。推奨ステップ数まで延ばして比較してください。')
 if(!flat&&p.source!=='point'&&Math.abs(p.angle)>0&&p.edge==='periodic')warnings.push('斜入射では上下の位相が連続になる条件を選ぶか、吸収境界を使ってください。')
 if(steps*dt*units(p)*(p.end-p.start)<5&&!flat)warnings.push('観測時間に対して周波数範囲が狭すぎます。ステップ数を増やしてください。')
 if(ppw<12)warnings.push('媒質内の波長あたり12格子未満です。格子数を増やしてください。')
 if(flat&&layers.some(q=>q.thick<4*dx))warnings.push('4格子未満の膜があります。膜厚方向の分割を増やしてください。')
 if(flat&&p.disp!=='fixed')warnings.push('分散はスペクトル計算に適用します。時間波形は基準物性での比較です。')
 const span=h*dx/b
 if(mode==='pattern'&&p.edge==='periodic'&&Math.abs(span-Math.round(span))*b>dx/2)warnings.push('上下境界で周期がずれます。領域高さが格子周期の整数倍になるようにしてください。')
 if(m==='double'&&(g<=a||g+a>h*dx))throw Error('二重スリットは中心間隔を開口幅より大きくし、両方の開口を領域内に収めてください。')
 if(m==='split'&&g>=r)throw Error('分割リングの切れ目を直径より小さくしてください。')
 if(m==='cavity'&&(D+2*dx>=w||a+2*dx>=h*dx||Math.min(D,a)<=3*dx))throw Error('空洞の幅と高さを格子幅の3倍より大きくし、壁を領域内に収めてください。')
 if(mode==='pattern'&&(r>=b||m!=='grating'&&p.rows*b>.7*w+1e-9))warnings.push('構造の重なりと波源の位置を確認してください。')
 const px=Math.floor(p.probeX*n/100),py=flat?0:Math.floor(p.probeY*h/100)
 const pad=Math.min(18,Math.round(.09*n))
 if(tag[py*n+px]===255)warnings.push('観測点が完全導体の内部です。位置を変更してください。')
 else if(p.edge!=='pec'&&(Math.min(px,n-1-px)<pad||!flat&&p.edge==='open'&&Math.min(py,h-1-py)<pad))warnings.push('観測点が吸収境界の中です。領域の内側で測定してください。')
 if(!flat&&m!=='vacuum'&&!tag.some(Boolean))warnings.push('構造が格子上にありません。寸法や分割数を確認してください。')
 return {n,h,mat,mag,loss,tag,dx,dt,period,steps,needed,ppw,src,sourceY,warnings,flat}
}
