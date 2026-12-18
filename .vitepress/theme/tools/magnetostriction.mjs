import { number } from './analysis.mjs'

export const crystals={
  cubic:{text:'立方晶', c:[11,12,44], b:['b₁','b₂'], l:['λ₁₀₀','λ₁₁₁'],
    stiffness:[243,146,116],coupling:[-3.4,7.8]},
  hex:{text:'六方晶', c:[11,12,13,33,44], b:['b₂₁','b₂₂','b₃','b₄'], l:['λᵅ¹˒²','λᵅ²˒²','λᵞ˒²','λᵋ˒²'],
    stiffness:[310,165,105,350,80],coupling:[-20,35,24,-10]},
  tet:{text:'正方晶', c:[11,12,13,33,44,66], b:['b₂₁','b₂₂','b₃','b₄','b₃′'], l:['λᵅ¹˒²','λᵅ²˒²','λᵞ˒²','λᵋ˒²','λᵟ˒²'],
    stiffness:[260,130,110,240,90,80],coupling:[-6,9,5,-3,7]}
}

function direction(s) {
  const v=s.trim().replaceAll('−','-').split(/\s*,\s*|\s+/).map(x=>number(x,'方向成分'))
  const d=v.length===3 ? Math.hypot(...v) : 0
  if(v.length!==3 || !Number.isFinite(d) || !d) throw Error('方向はゼロベクトル以外の3成分を空白で区切ります。')
  return v.map(x=>x/d)
}

// Engineering shear strains in Voigt order. C in GPa, b in MJ/m³, λ in ppm.
export function convert(system, stiffness, input, inverse=false) {
  const spec=crystals[system]
  const c=Object.fromEntries(spec.c.map((k,i)=>[k,number(stiffness[i],'C'+k)]))
  const values=(inverse?spec.l:spec.b).map((name,i)=>number(input[i],name))
  const d=c[11]-c[12],s=c[11]+c[12],D=s*c[33]-2*c[13]**2
  const cubic=system==='cubic'
  if(!(d>0 && c[44]>0 && (cubic ? s+c[12]>0 : s>0 && D>0 && (system==='hex'||c[66]>0))))
    throw Error('弾性行列が正定値になりません。Cᵢⱼ の組み合わせを確認してください。')
  const [a,b,p,q,r]=values
  let converted
  if(cubic) converted=inverse
    ? [-1.5*d*a/1000,-3*c[44]*b/1000]
    : [-2000*a/(3*d),-1000*b/(3*c[44])]
  else {
    converted=inverse ? [-(s*a+c[13]*b)/1000,-(2*c[13]*a+c[33]*b)/1000,-d*p/1000,-2*c[44]*q/1000]
      : [1000*(-a*c[33]+b*c[13])/D,1000*(2*c[13]*a-s*b)/D,-1000*p/d,-500*q/c[44]]
    if(system==='tet') converted.push(inverse ? -2*c[66]*r/1000 : -500*r/c[66])
  }
  return {b:inverse?converted:values,l:inverse?values:converted}
}

export function magnetostriction({system,stiffness,input,inverse,magnet,axis}) {
  const {b,l}=convert(system,stiffness,input,inverse)
  const [x,y,z]=direction(magnet),[u,v,w]=direction(axis)
  const X=x*x-1/3,Y=y*y-1/3,Z=z*z-1/3
  let stress, strain
  if(system==='cubic') {
    stress=[b[0]*X,b[0]*Y,b[0]*Z,b[1]*y*z,b[1]*x*z,b[1]*x*y]
    strain=[1.5*l[0]*X,1.5*l[0]*Y,1.5*l[0]*Z,3*l[1]*y*z,3*l[1]*x*z,3*l[1]*x*y]
  } else {
    const h=(X-Y)/2
    stress=[b[0]*Z+b[2]*h,b[0]*Z-b[2]*h,b[1]*Z,b[3]*y*z,b[3]*x*z,(b[4]??b[2])*x*y]
    strain=[l[0]*Z+l[2]*h,l[0]*Z-l[2]*h,l[1]*Z,2*l[3]*y*z,2*l[3]*x*z,2*(l[4]??l[2])*x*y]
  }
  const dot=a=>a.reduce((s,value,i)=>s+value*strain[i],0)
  const elongation=dot([u*u,v*v,w*w,v*w,u*w,u*v])
  const energy=dot(stress)
  const spec=crystals[system]
  const rows=[['測定方向の磁歪 ΔL/L',elongation,'ppm'],
    ...(inverse?spec.b:spec.l).map((name,i)=>[name,inverse?b[i]:l[i],inverse?'MJ/m³':'ppm']),
    ['磁気弾性エネルギー密度',energy,'J/m³'],['弾性エネルギー密度',-energy/2,'J/m³'],
    ['緩和によるエネルギー密度変化',energy/2,'J/m³']]
  return {rows,b,l,strain,energy,elongation}
}
