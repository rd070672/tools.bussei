import {calculate,occupations,plan,cutoffRy} from '../dft/scf.mjs'
import {prepareStructure} from '../dft/import.mjs'
import {projector} from '../dft/projection.mjs'
import {frame,angular,spectrum,shells} from './spinor.mjs'

export function settings(raw,{cut,mesh,moment,xc,smear,gaQ3=false}){
  if(!Number.isFinite(cut)||cut<150||cut>4000||!Number.isInteger(mesh)||mesh<1||mesh>8||
    !Number.isFinite(moment)||moment<=0||!Number.isFinite(smear)||smear<.005||smear>.5)throw Error('設定範囲を確認してください。')
  const p={...prepareStructure(raw,false),cut:cutoffRy(cut),mesh,spin:true,fullMesh:true,
    moment,xc,smear,gaQ3,iterations:100,tolerance:1e-6,task:'scf'}
  const {c,mb,nb,pw}=plan(p)
  if(moment>=c.ne)throw Error('初期磁気モーメントは価電子数未満にしてください。')
  if(!c.atoms.some(a=>shells[a.symbol]))throw Error('d 軌道の SOC に対応する元素が必要です。')
  if(mb>300)throw Error('memory')
  if(pw<1.4*nb)throw Error('basis')
  return p
}

// Form <i|ξ L|j> once, preserving complex site amplitudes and cross-spin
// overlaps. The common spherical-wave phase cancels for equal l.
export function matrices({c,n,nb,jobs,levels,states},cut,soc){
  const local=projector(c,cut),blocks=[],size=2*nb
  for(let off=0;off<jobs.length;off+=2){
    const radial=[]
    for(let s=0;s<2;s++){
      const b=jobs[off+s]
      local.project(b.k,b.indices,n,states(b),nb,(band,site,t,l,x,y)=>{
        const xi=shells[c.atoms[site].symbol]?.[2]
        if(!xi)return
        const planes=radial[site]??=[]
        const a=planes[t]??=new Float64Array(size*10)
        const i=(band+s*nb)*10+2*l
        a[i]=x;a[i+1]=y
      })
    }
    const L=angular.map(()=>new Float64Array(2*size*size))
    radial.forEach((planes,site)=>{
      const f=shells[c.atoms[site].symbol][2]*soc/2
      for(const a of planes)for(let i=0;i<size;i++)for(let j=i;j<size;j++){
        const at=(i*size+j)*2
        for(let k=0;k<3;k++)for(const [r,l,t] of angular[k]){
          const x=i*10+r*2,y=j*10+l*2,u=i*10+l*2,v=j*10+r*2
          L[k][at]+=f*t*(a[x+1]*a[y]-a[x]*a[y+1]-a[u+1]*a[v]+a[u]*a[v+1])
          L[k][at+1]+=f*t*(a[x]*a[y]+a[x+1]*a[y+1]-a[u]*a[v]-a[u+1]*a[v+1])
        }
      }
    })
    blocks.push({L,es:levels.slice(off*nb,(off+2)*nb).map(x=>x.e),w:jobs[off].weight})
  }
  return blocks
}
export function diagonalize({L,es,w},axes){
  const n=es.length,nb=n/2,re=new Float64Array(n*n),im=new Float64Array(n*n)
  const [x,y,z]=axes
  for(let i=0;i<n;i++){
    re[i*n+i]=es[i]
    for(let j=i;j<n;j++){
      const at=i*n+j
      for(let k=0;k<3;k++){
        const a=L[k][2*at],b=L[k][2*at+1]
        if(i<nb&&j>=nb){
          re[at]+=a*x[k]+b*y[k];im[at]+=b*x[k]-a*y[k]
        }else{
          const f=i<nb?z[k]:-z[k]
          re[at]+=a*f;im[at]+=b*f
        }
      }
    }
  }
  return spectrum(re,im,n).map((e,i)=>({e,w,err:0,last:i===n-1}))
}
export function frozenSOC(wasm,p,soc,emit=()=>{}){
  let blocks,ne,reference
  const {step,converged}=calculate(wasm,p,emit,null,Infinity,false,Infinity,data=>{
    ne=data.c.ne
    reference=occupations(data.levels,ne,p.smear).sum
    blocks=matrices(data,p.cut,soc)
  })
  if(!converged)throw Error('SCF 未収束です。カットオフ・k 点・スメアリングを調整してください。')
  if(Math.abs(step.moment)<.01)throw Error('磁気モーメントが消失しました。初期値や k 点を変更してください。')
  function shift(m){
    const axes=frame(m)
    const o=occupations(blocks.flatMap(b=>diagonalize(b,axes)),ne,p.smear)
    if(o.tail>=1e-4)throw Error('空バンドが不足しています。スメアリングを下げてください。')
    return o.sum-reference
  }
  return {energy:m=>step.energy+shift(m),shift,step}
}

export function forceScan(wasm,p,path,soc,emit=()=>{}){
  const {energy,step}=frozenSOC(wasm,p,soc,emit)
  const energies=path.map(({m},i)=>{
    emit({stage:'soc',index:i+1})
    return energy(m)
  })
  return {energies,step}
}
