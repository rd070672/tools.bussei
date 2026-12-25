import {readStructure,sourceCell,validateStructure} from '../dft/import.mjs'
import {cart,det,dot,norm,reciprocal,sub,add,scale} from '../../../../src/public/tools/crystal/cell.mjs'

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
// Test the entire segment, not just the sampled nodes. The difference of
// two interpolated positions is quadratic when the cell varies as well.
export function checkSegments(images){
  for(let i=1;i<images.length;i++){
    const A=images[i-1],B=images[i]
    const mid=A.base.map((v,k)=>lerp(v,B.base[k],.5))
    const dual=reciprocal(mid)
    const db=B.base.map((v,k)=>sub(v,A.base[k]))
    const change=norm(db.flat())*norm(dual.flat())/2
    if(!(change<.9))throw Error('cellStep')
    for(let j=0;j<A.atoms.length;j++)for(let k=0;k<j;k++){
      const a=sub(A.atoms[j].p,A.atoms[k].p),b=sub(B.atoms[j].p,B.atoms[k].p)
      const margin=dual.map(v=>.65*norm(v)/(1-change)+1e-10)
      const lo=a.map((v,d)=>Math.ceil(Math.min(v,b[d])-margin[d]))
      const hi=a.map((v,d)=>Math.floor(Math.max(v,b[d])+margin[d]))
      const bend=norm(cart(db,sub(b,a)))
      function hit(x,y,t0,t1){
        const u=sub(y,x),t=Math.min(1,Math.max(0,-dot(x,u)/(dot(u,u)||1)))
        const d=norm(add(x,scale(u,t))),err=bend*(t1-t0)**2/4
        if(d-err>=.65-1e-10)return false
        if(d+err<.65||err<1e-10)return true
        const m=(t0+t1)/2
        const z=sub(lerp(x,y,.5),scale(cart(db,sub(b,a)),(t1-t0)**2/4))
        return hit(x,z,t0,m)||hit(z,y,m,t1)
      }
      for(let u=lo[0];u<=hi[0];u++)for(let v=lo[1];v<=hi[1];v++)for(let w=lo[2];w<=hi[2];w++){
        const r=[u,v,w]
        if(hit(cart(A.base,sub(a,r)),cart(B.base,sub(b,r)),0,1))
          throw Error('点 '+i+'～'+(i+1)+' の間で原子 '+(k+1)+' と '+(j+1)+' が 0.65 Å 未満に近づきます。同元素の順序か初期経路を見直してください。')
      }
    }
  }
}

// Minimum sum of squared periodic distances for each species (Hungarian algorithm).
export function matchAtoms(start,end){
  const ordered=[],indices=[]
  for(const s of new Set(start.atoms.map(a=>a.s))){
    const ids=cell=>cell.atoms.flatMap((a,i)=>a.s===s?[i]:[])
    const src=ids(start),dst=ids(end),n=src.length
    if(n!==dst.length)throw Error('pair')
    const cost=src.map(i=>dst.map(j=>norm(cart(start.base,nearest(start.base,
      sub(end.atoms[j].p,start.atoms[i].p))))**2))
    const zeros=()=>Array(n+1).fill(0)
    const u=zeros(),v=zeros(),p=zeros(),way=zeros()
    for(let i=1;i<=n;i++){
      p[0]=i
      let j=0
      const min=zeros().fill(Infinity),used=zeros()
      do{
        used[j]=1
        const row=p[j]
        let d=Infinity,next=0
        for(let k=1;k<=n;k++)if(!used[k]){
          const c=cost[row-1][k-1]-u[row]-v[k]
          if(c<min[k]){min[k]=c;way[k]=j}
          if(min[k]<d){d=min[k];next=k}
        }
        if(!Number.isFinite(d))throw Error('shape')
        for(let k=0;k<=n;k++)if(used[k]){u[p[k]]+=d;v[k]-=d}else min[k]-=d
        j=next
      }while(p[j])
      do{const k=way[j];p[j]=p[k];j=k}while(j)
    }
    for(let j=1;j<=n;j++){
      const i=src[p[j]-1]
      indices[i]=dst[j-1]
      ordered[i]=end.atoms[indices[i]]
    }
  }
  if(end.atoms.length!==ordered.length)throw Error('pair')
  return {image:{...end,atoms:ordered},indices}
}
export function distances(images){
  const lengths=[]
  images.forEach((image,i)=>{
    const prev=images[i-1]
    lengths.push(i?lengths[i-1]+Math.hypot(...image.atoms.map((a,j)=>
      norm(sub(cart(image.base,a.p),cart(prev.base,prev.atoms[j].p))))):0)
  })
  return lengths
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
  checkSegments(images)
  return {images,variable,same}
}
export function parameters(image,settings){
  const p=sourceCell(image)
  // Keep unwrapped coordinates in the elastic band, bounded ones in Ewald sums.
  p.structure.sites=p.structure.sites.map(([s,v])=>[s,v.map(x=>x-Math.round(x))])
  return {...settings,...p,task:'scf',shift:false}
}
