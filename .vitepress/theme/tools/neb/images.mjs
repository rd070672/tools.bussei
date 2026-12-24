import {readStructure,sourceCell,validateStructure} from '../dft/import.mjs'
import {cart,det,norm,reciprocal,sub,add,scale} from '../../../../src/public/tools/crystal/cell.mjs'

export function poscar({base,atoms},title='image'){
  const names=[...new Set(atoms.map(a=>a.s))]
  const groups=names.map(s=>atoms.filter(a=>a.s===s))
  const line=v=>v.map(x=>Number(x.toFixed(10))).join(' ')
  return [title,'1.0',...base.map(line),names.join(' '),groups.map(g=>g.length).join(' '),
    'Direct',...groups.flat().map(a=>line(a.p))].join('\n')+'\n'
}

// Fractional rounding alone need not give the closest image in a skew cell.
// If |r| < R, each fractional component is bounded by R times its dual length.
export function nearest(base,d,dual=reciprocal(base)){
  const v=d.map(x=>x-Math.round(x))
  let best=v,r=norm(cart(base,v))
  const [a,b,c]=dual.map(t=>Math.floor(norm(t)*r+.5))
  for(let i=-a;i<=a;i++)for(let j=-b;j<=b;j++)for(let k=-c;k<=c;k++){
    if(!i&&!j&&!k)continue
    const trial=add(v,[i,j,k]),length=norm(cart(base,trial))
    if(length<r-1e-10){best=trial;r=length}
  }
  return best
}
export function checkImage(image){
  const {base,atoms}=validateStructure(image)
  const dual=reciprocal(base)
  for(let i=0;i<atoms.length;i++)for(let j=0;j<i;j++){
    const d=sub(atoms[i].p,atoms[j].p)
    if(norm(cart(base,nearest(base,d,dual)))<.65)throw Error('shape')
  }
}
const lerp=(a,b,t)=>add(a,scale(sub(b,a),t))
export function endpoint(text){
  if(!text.trim())throw Error('empty')
  const image=validateStructure(readStructure(text))
  checkImage(image)
  return image
}
export function interpolate(texts,count=8,mode='linear'){
  return connect(...texts.map(endpoint),count,mode)
}
export function connect(start,end,count,mode='linear',rotatePair=false){
  if(!Number.isInteger(count)||count<3||count>31||!['linear','initial','final'].includes(mode))throw Error('count')
  if(start.atoms.length!==end.atoms.length)throw Error('pair')
  const same=norm(sub(start.base.flat(),end.base.flat()))<1e-7
  if(det(start.base)*det(end.base)<0)throw Error('hand')
  const base=mode==='final'?end.base:start.base
  const variable=!same&&mode==='linear'
  const remaining=end.atoms.slice()
  const offsets=start.atoms.map(({s,p})=>{
    const j=remaining.findIndex(a=>a.s===s)
    if(j<0)throw Error('pair')
    const [target]=remaining.splice(j,1)
    return nearest(base,sub(target.p,p))
  })
  if(!variable&&norm(offsets.flat())<1e-9)throw Error('identical')
  // A chord between relaxed diatomic orientations can collapse the bond.
  // Interpolate its length and normalize its direction about the pair centre.
  let bond
  if(rotatePair&&start.atoms.length===2&&!variable){
    const a=nearest(base,sub(start.atoms[1].p,start.atoms[0].p))
    const b=add(a,sub(offsets[1],offsets[0]))
    bond=[a,b]
  }
  const images=Array.from({length:count},(_,i)=>{
    const t=i/(count-1)
    const image={base:variable?base.map((v,j)=>lerp(v,end.base[j],t)):base,
      atoms:start.atoms.map(({s,p},j)=>({s,p:add(p,scale(offsets[j],t))}))}
    if(bond&&i>0&&i<count-1){
      const v=lerp(...bond,t),r=norm(cart(base,v))
      if(r<1e-8)throw Error('shape')
      const length=bond.reduce((s,x,j)=>s+(j?t:1-t)*norm(cart(base,x)),0)
      const shift=scale(v,(length/r-1)/2)
      image.atoms[0].p=sub(image.atoms[0].p,shift)
      image.atoms[1].p=add(image.atoms[1].p,shift)
    }
    if(det(image.base)*det(base)<=0)throw Error('hand')
    checkImage(image)
    return image
  })
  return {images,variable,same}
}
export function parameters(image,settings){
  const p=sourceCell(image)
  // Keep unwrapped coordinates in the elastic band, bounded ones in Ewald sums.
  p.structure.sites=p.structure.sites.map(([s,v])=>[s,v.map(x=>x-Math.round(x))])
  return {...settings,...p,task:'scf',shift:false}
}
