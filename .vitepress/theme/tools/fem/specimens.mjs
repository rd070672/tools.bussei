// Keep the first three indices stable for existing shared links.
export const specimens={
 neck:'絞り付き板',circle:'円孔板',custom:'任意形状',
 plain:'平板',dumbbell:'ダンベル形',pair:'円孔 2 個',
 slot:'長穴板',diamond:'ひし形孔',notch:'切欠き＋円孔'
}
export const shapeInputs={
 neck:['neck'],circle:['cx','cy','radius'],custom:[],plain:[],
 dumbbell:['gaugeWidth','gaugeLength'],pair:['holeSize'],slot:['holeSize'],diamond:['holeSize'],notch:['holeSize']
}
export const usesContour=p=>['custom','circle','pair','slot','diamond','notch'].includes(p.shape)

export function selectSpecimen(p,shape){
 const q={...p,shape}
 if(shape==='dumbbell'){
  q.gaugeWidth??=50
  q.gaugeLength??=40
 }
 if(shape==='circle'&&q.cx==null){
  q.cx=q.length/2;q.cy=q.height/2;q.radius=q.height/5
 }
 if(shapeInputs[shape].includes('holeSize'))q.holeSize??=26
 if(shape==='custom'&&!q.contours)q.contours=outline({...q,shape:'notch',holeSize:26})
 return q
}

// Align mesh columns with the gauge ends even at a coarse resolution.
export function columnPosition(p,i){
 const nx=2*p.n
 if(p.shape!=='dumbbell')return i/nx
 const j=Math.min(i,nx-i),grip=nx/8
 if(j<=grip)return i/nx
 const end=(1-p.gaugeLength/100)/2,split=Math.round(end*nx)
 const x=j<=split ? .125+(end-.125)*(j-grip)/(split-grip)
                  : .5-(.5-end)*(nx/2-j)/(nx/2-split)
 return i>nx/2?1-x:x
}

// Fraction of the end width at normalized position x. The two grips each
// span L/8. Cosine shoulders meet the grips and gauge with zero slope.
export function widthAt(p,x){
 if(p.shape==='plain')return 1
 if(p.shape!=='dumbbell')return 1-(p.neck||0)/100*Math.max(0,1-4*Math.abs(x-.5))
 const edge=p.gaugeLength/200
 const t=Math.max(0,Math.min(1,(Math.abs(x-.5)-edge)/(.375-edge)))
 return 1-(1-p.gaugeWidth/100)*(1+Math.cos(Math.PI*t))/2
}

// Construct in the caller's length unit, including when copying to the editor.
export function outline(p){
 if(p.shape==='custom')return p.contours||''
 const {length:L,height:H,shape}=p
 const point=(x,y)=>Number(x.toPrecision(12))+','+Number(y.toPrecision(12))
 if(shape==='dumbbell'||shape==='neck'){
  const lower=['0,0'],upper=['0,'+H]
  for(let i=1;i<2*p.n;i++){
   const x=columnPosition(p,i),w=widthAt(p,x)
   if(i>1&&i<2*p.n-1&&w===widthAt(p,columnPosition(p,i-1))&&w===widthAt(p,columnPosition(p,i+1)))continue
   lower.push(point(x*L,H*(1-w)/2))
   upper.push(point(x*L,H*(1+w)/2))
  }
  return [...lower,L+',0',L+','+H,...upper.reverse()].join(' ')
 }
 const top=shape==='notch'?[point(.6*L,H),point(.5*L,.75*H),point(.4*L,H)].join(' ')+' ':''
 const outer='0,0 '+L+',0 '+L+','+H+' '+top+'0,'+H
 if(shape==='circle')return outer+'\nC '+p.cx+' '+p.cy+' '+p.radius
 const r=H*p.holeSize/200
 if(shape==='notch'||shape==='pair'){
  const hole=x=>'C '+point(x*L,(shape==='notch'?.45:.5)*H).replace(',',' ')+' '+Number(r.toPrecision(12))
  return [outer,hole(.3),hole(.7)].join('\n')
 }
 if(shape==='diamond')return outer+'\n'+[point(.35*L,H/2),point(L/2,H/2-r),point(.65*L,H/2),point(L/2,H/2+r)].join(' ')
 if(shape==='slot'){
  const arc=(x,start)=>Array.from({length:p.n/2+1},(_,i)=>{
   const a=Math.PI*(start+2*i/p.n)
   return point(x*L+r*Math.cos(a),H/2+r*Math.sin(a))
  })
  return outer+'\n'+[...arc(.625,-.5),...arc(.375,.5)].join(' ')
 }
 return outer
}
