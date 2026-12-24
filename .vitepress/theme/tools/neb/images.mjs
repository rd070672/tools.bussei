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
export function interpolate(texts,count=8,mode='linear'){
  if(!Number.isInteger(count)||count<3||count>31||!['linear','initial','final'].includes(mode))throw Error('count')
  const [start,end]=texts.map(text=>validateStructure(readStructure(text)))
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
  const images=Array.from({length:count},(_,i)=>{
    const t=i/(count-1)
    const image={base:variable?base.map((v,j)=>lerp(v,end.base[j],t)):base,
      atoms:start.atoms.map(({s,p},j)=>({s,p:add(p,scale(offsets[j],t))}))}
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
