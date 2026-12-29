import hafnia from '../dft/ifc/HfO2.json' with {type:'json'}
import {poscar} from './images.mjs'

function perovskite(pzt,sign){
  const layers=pzt?2:1
  const lengths=pzt?(sign?[4.02,4.12,8.22]:[4.08,4.08,8.16]):[3.91,3.91,4.12]
  const base=lengths.map((a,i)=>lengths.map((_,j)=>i===j?a:0))
  const atoms=[]
  for(let i=0;i<layers;i++){
    const site=(s,x,y,z)=>atoms.push({s,p:[x,y,(i+z)/layers]})
    site('Pb',0,0,.035*sign)
    site(pzt&&!i?'Zr':'Ti',.5,.5,.5+.045*sign)
    site('O',.5,.5,-.025*sign)
    site('O',0,.5,.5-.02*sign)
    site('O',.5,0,.5-.02*sign)
  }
  return {base,atoms}
}
function oxide(reverse){
  // PhononDB mp-685097. Mirror in the first Hf plane. For the
  // near-equatorial O sublattice exchange the two half-cell partners.
  const {a,structure:{A,sites}}=hafnia
  const z0=sites[0][1][2]
  const partner=[0,1,2,3,4,5,7,6,9,8,10,11]
  return {base:A.map(v=>v.map(x=>x*a)),atoms:sites.map(([s,p],i)=>{
    const [x,y,z]=sites[partner[i]][1]
    return {s,p:reverse?[x,y,2*z0-z]:p}
  })}
}
function hydrogen(angle){
  const atoms=[-1,1].map(i=>({s:'H',p:[.5+i*.105*Math.cos(angle),.5+i*.105*Math.sin(angle),.5]}))
  return {base:[[4,0,0],[0,4,0],[0,0,4]],atoms}
}
export const examples=[
  {name:'PZT · 立方晶母相 → 斜方晶',note:'Pb(Zr₀.₅Ti₀.₅)O₃ の擬立方晶を 1×1×2 に拡張し、Zr/Ti を層状に配置。斜方ひずみと c 軸変位を与えたモデルです。8 点の走査に数分以上かかります。',pair:[perovskite(true,0),perovskite(true,1)]},
  {name:'HfO₂ · Pca2₁ の分極反転',note:'Hf の位置を保ち、酸素を c 軸方向に移して鏡映関係にある端点を結びます。8 点の走査に 10 分前後かかります。',pair:[oxide(false),oxide(true)]},
  {name:'PbTiO₃ · 分極反転',note:'正方晶の固定セル内で Pb・Ti と O を逆向きに動かすモデルです。',pair:[perovskite(false,1),perovskite(false,-1)]},
  {name:'H₂ · 分子の回転（軽量）',note:'一辺 4 Å の周期セルで結合長 0.84 Å の分子を 60° 回転。直線補間で縮む結合が緩和される様子を試せます。',pair:[hydrogen(0),hydrogen(Math.PI/3)]}
].map(({name,note,pair},i)=>({name,note,texts:pair.map((p,j)=>poscar(p,['PZT','HfO2','PbTiO3','H2'][i]+' '+(j?'final':'initial')))}))
