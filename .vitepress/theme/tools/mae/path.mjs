import {cart,det,dot,norm,unit,scale,add,cell,standard,reciprocal,parameters} from '../../../../src/public/tools/crystal/cell.mjs'
import {lattice,materials,transform} from '../dft/crystal.mjs'

export const names={Fe:'Fe · bcc',Co:'Co · hcp',Ni:'Ni · fcc',FeCo:'FeCo（Fe₅₀Co₅₀）· B2',Fe3GeTe2:'Fe₃GeTe₂ · P6₃/mmc',Fe3GaTe2:'Fe₃GaTe₂ · P6₃/mmc',YIG:'YIG · Y₃Fe₅O₁₂'}
const identity=[[1,0,0],[0,1,0],[0,0,1]]
export function example(key){
  // Ordered B2 cell with distinct Fe and Co sites, separate from the DFT page's VCA.
  if(key==='FeCo')return cell(identity.map(v=>scale(v,2.86)),
    [{s:'Fe',p:[0,0,0]},{s:'Co',p:[.5,.5,.5]}],null,names[key])
  if(key==='Fe3GaTe2'){
    // SC-XRD, Table 1, doi:10.1107/S160057672600230X. Idealize both Fe sites as fully occupied.
    const a=4.0794
    return cell([[a,0,0],[-a/2,a*Math.sqrt(.75),0],[0,0,16.09040]],[
      {s:'Fe',p:[0,0,.67296]},{s:'Fe',p:[2/3,1/3,.75]},
      {s:'Ga',p:[1/3,2/3,.75]},{s:'Te',p:[2/3,1/3,.59053]}
    ],standard[193].ops,names[key])
  }
  if(key==='YIG'){
    // Gorbatov et al., Phys. Rev. B 104, 174401 (2021), Table I.
    return cell(identity.map(v=>scale(v,12.376)),[
      {s:'Fe',p:[0,0,0],site:1},{s:'Fe',p:[.375,0,.25],site:2},
      {s:'Y',p:[.125,0,.25],site:3},{s:'O',p:[.9726,.0572,.1492],site:4}
    ],standard[229].ops,names[key])
  }
  if(key==='Co')return cell([[2.507,0,0],[-1.2535,2.507*Math.sqrt(.75),0],[0,0,4.069]],
    [{s:'Co',p:[0,0,0]},{s:'Co',p:[2/3,1/3,.5]}],null,names[key])
  const {A,sites}=lattice(key)
  const base=identity.map(v=>transform(A,v,materials[key][1]))
  return cell(base,sites.map(([s,p])=>({s,p})),null,names[key])
}
export function check(raw){
  const {base,atoms}=raw
  if(!atoms.length||atoms.length>256)throw Error('1〜256 原子のセルを指定してください。')
  if(atoms.some(a=>(a.occ??1)!==1))throw Error('部分占有は全占有の規則配置に置き換えてください。')
  const dual=reciprocal(base)
  if(Math.abs(det(base))<atoms.length||dual.some(v=>norm(v)>1))throw Error('セル体積または格子ベクトルの傾きを確認してください。')
  return raw
}
// Direct indices. For hexagonal directions use a3 = −a1 − a2.
export const paths={
  cubic:{name:'立方晶 · 基本',indices:[[1,0,0],[0,0,1],[1,1,1]]},
  diagonal:{name:'立方晶 · 面対角',indices:[[1,0,0],[1,1,0],[1,1,1]]},
  hex:{name:'六方晶 · c 軸と底面',indices:[[0,0,0,1],[1,0,-1,0],[1,1,-2,0]]},
  tetragonal:{name:'正方晶 · c 軸と底面',indices:[[0,0,1],[1,0,0],[1,1,0]]},
  axes:{name:'実格子の三軸',indices:[[1,0,0],[0,1,0],[0,0,1]]}
}
// Infer a conventional setting from the metric only. Do not infer a point
// group or impose a fitting symmetry on arbitrary user-provided structures.
export function suggestedPath(base,conventional=false){
  if(conventional)return 'cubic'
  const [a,b,c,alpha,beta,gamma]=parameters(base)
  const equal=(x,y)=>Math.abs(x-y)<1e-4*Math.max(x,y)
  if(equal(alpha,90)&&equal(beta,90)&&equal(a,b)){
    if(equal(gamma,120)||equal(gamma,60))return 'hex'
    if(equal(gamma,90))return equal(b,c)?'cubic':'tetragonal'
  }
  return 'axes'
}
export function route(base,count,kind=suggestedPath(base),conventional=false){
  if(!Number.isInteger(count)||count<4||count>181)throw Error('点数は 4〜181 の整数で指定してください。')
  const {indices}=paths[kind]
  const labels=indices.map(v=>'['+v.join('').replace('-','−')+']')
  const axes=conventional?identity:base
  if(kind==='hex'&&suggestedPath(axes)!=='hex')throw Error('六方晶の格子が必要です。')
  const sign=dot(axes[0],axes[1])>0?-1:1
  const vertices=indices.map(v=>{
    const [u,w,t,z]=v
    return unit(cart(axes,v.length===4?[u-t,sign*(w-t),z]:v))
  })
  vertices.push(vertices[0])
  const angles=vertices.slice(1).map((v,i)=>Math.acos(Math.max(-1,Math.min(1,dot(vertices[i],v)))))
  if(angles.some(x=>Math.sin(x)<1e-8))throw Error('磁化方向を定義できません。格子を確認してください。')
  const steps=[1,1,1]
  for(let i=4;i<count;i++){
    const lengths=angles.map((a,j)=>a/steps[j])
    steps[lengths.indexOf(Math.max(...lengths))]++
  }
  const rows=[]
  let arc=0
  angles.forEach((a,i)=>{
    for(let j=0;j<steps[i];j++){
      const t=j*a/steps[i]
      const m=j?unit(add(scale(vertices[i],Math.sin(a-t)),scale(vertices[i+1],Math.sin(t)))):vertices[i]
      rows.push({m,angle:(arc+t)*180/Math.PI,label:j?'':labels[i]})
    }
    arc+=a
  })
  return [...rows,{m:vertices[0],angle:arc*180/Math.PI,label:labels[0]}]
}

export function analyze(path,energies,base,model){
  if(energies.length!==path.length||!energies.every(Number.isFinite))throw Error('全点のエネルギーが必要です。')
  const volume=Math.abs(det(base)), min=Math.min(...energies)
  const rows=path.map((p,i)=>({...p,energy:energies[i],delta:(energies[i]-min)*1e6,
    relative:(energies[i]-energies[0])*1e6}))
  const span=Math.max(...rows.map(r=>r.delta))
  // 1 µeV / Å³ = 160.2176634 kJ / m³. Omit the repeated endpoint from fits.
  const factor=160.2176634/volume
  const data=rows.slice(0,-1)
  const result={rows,volume,span,density:span*factor,closure:rows.at(-1).relative,
    low:energies.indexOf(min),high:energies.indexOf(Math.max(...energies))}
  if(model==='none')return result
  const axis=unit(base[2])
  const xs=data.map(({m:[x,y,z]})=>model==='cubic'?x*x*y*y+y*y*z*z+z*z*x*x:1-dot(axis,[x,y,z])**2)
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
  const ys=data.map(r=>r.relative*factor)
  const x0=mean(xs),y0=mean(ys),den=mean(xs.map(x=>(x-x0)**2))
  if(den<1e-12)return result
  const k=mean(xs.map((x,i)=>(x-x0)*(ys[i]-y0)))/den
  const rms=Math.sqrt(mean(xs.map((x,i)=>(y0+k*(x-x0)-ys[i])**2)))
  return {...result,k,rms}
}
export function csv(result){
  const start=result.rows[0].label.slice(1,-1)
  return ['index,direction,arc_deg,mx,my,mz,total_eV_cell,E_minus_min_ueV_cell,E_minus_'+start+'_ueV_cell,volume_A3',
    ...result.rows.map(({label,angle,m,energy,delta,relative},i)=>[i+1,label,angle,...m,energy,delta,relative,result.volume].join(','))].join('\n')
}
