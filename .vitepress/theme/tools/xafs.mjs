import elam from './elam.json' with {type:'json'}
import energies from './xray-data.json' with {type:'json'}
import { weights } from './weights.mjs'
import { positive,number } from './analysis.mjs'

// Elam photoabsorption and coherent/incoherent scattering tables, XrayDB 4.6.2.
// Entries are logarithms of energies (eV), mass coefficients (cm²/g) and spline data.
const edges=Object.fromEntries(energies.map(([s,e])=>[s,e]))
export function composition(text) {
  const str=text.trim().replace(/\s/g,'').replace(/[₀-₉]/g,s=>String(s.charCodeAt(0)-8320))
  if(!str || str.length>180) throw Error('化学式を入力してください。')
  let i=0
  function group(depth) {
    if(depth>8)throw Error('括弧の数を減らしてください。')
    const mass={}
    while(i<str.length && str[i]!==')'){
      let part
      if(str[i]==='('){
        i++
        part=group(depth+1)
        if(str[i++]!==')')throw Error('化学式の括弧を確認してください。')
      }else{
        const s=str.slice(i).match(/^[A-Z][a-z]?/)?.[0]
        if(!s||!elam[s]||!weights[s])throw Error('元素記号と係数を確認してください。水和物は原子数を合算します。')
        i+=s.length
        part={[s]:weights[s]}
      }
      const count=str.slice(i).match(/^(?:\d+(?:\.\d+)?|\.\d+)/)?.[0]
      if(count)i+=count.length
      const n=positive(count??1,'化学式の係数')
      for(const [s,v] of Object.entries(part))mass[s]=(mass[s]??0)+n*v
    }
    if(!Object.keys(mass).length)throw Error('化学式を確認してください。')
    return mass
  }
  const mass=group(0)
  if(i!==str.length)throw Error('化学式の括弧を確認してください。')
  const total=positive(Object.values(mass).reduce((a,b)=>a+b,0),'式量')
  return Object.fromEntries(Object.entries(mass).map(([s,m])=>[s,m/total]))
}

// For a selected edge use both tabulated limits, avoiding interpolation through the jump.
function knot(s,E) {
  const [x,y]=elam[s]
  return x.findIndex((t,i)=>t===x[i+1] && y[i+1]>y[i] && Math.abs(t-Math.log(E))<0.0001)
}
export function edgeOptions(s) {
  return ['K','L3','L2','L1'].filter(k=>{
    const E=edges[s]?.[k]
    return E>=500 && E<=120000 && knot(s,E)>=0
  })
}
function spline(t,x,y,d2){
  const j=x.findIndex(v=>v>t),i=j-1
  if(i<0)throw Error('エネルギーが数値表の範囲外です。')
  const h=x[j]-x[i],a=(x[j]-t)/h,b=1-a
  return Math.exp(a*y[i]+b*y[j]+((a**3-a)*d2[i]+(b**3-b)*d2[j])*h*h/6)
}
export function attenuation(s,E,side) {
  const [x,y,d,X,co,c2,inc,i2]=elam[s], t=Math.log(E)
  const i=side===undefined?-1:knot(s,E)
  if(side!==undefined&&i<0)throw Error('この吸収端には数値表がありません。')
  const photo=i<0?spline(t,x,y,d):Math.exp(y[i+side])
  return photo+spline(t,X,co,c2)+spline(t,X,inc,i2)
}
const rays=Object.fromEntries(energies.map(([s,,r])=>[s,r]))
export function fluorescenceLine(target,edge) {
  const [id,label]={K:['Ka1','Kα₁'],L3:['La1','Lα₁'],L2:['Lb1','Lβ₁']}[edge]??[]
  const energy=rays[target]?.[id]
  return energy && energy<edges[target][edge]?{energy,label}:null
}

export function thickness(v) {
  const {target,edge}=v
  const mass=composition(v.formula)
  if(!Object.keys(mass).some(s=>edgeOptions(s).length))throw Error('この組成には 500〜120,000 eV で計算できる K・L 吸収端がありません。')
  if(!mass[target]||!edgeOptions(target).includes(edge))throw Error('対象元素と吸収端を選んでください。')
  const E=edges[target][edge]
  const area=Math.PI*(positive(v.diameter,'直径')/20)**2
  const density=positive(v.density,'試料密度')
  const packing=number(v.packing??100,'充填率',0,100)/100
  if(!packing)throw Error('充填率は 0 % より大きく、100 % 以下にしてください。')
  const diluent=composition('BN')
  const coefficient=(fractions,energy,side)=>Object.entries(fractions)
    .reduce((sum,[s,x])=>sum+x*attenuation(s,energy,s===target?side:undefined),0)
  const above=coefficient(mass,E,1),below=coefficient(mass,E,0),aBN=coefficient(diluent,E)
  const common={E,above,below}
  // Areal masses in g/cm², densities in g/cm³. Packing applies to the combined solid volume.
  function mixed(m,bn) {
    const solid=m/density*1e4
    const total=(solid+(bn?bn/positive(v.bnDensity??2.1,'BN 密度')*1e4:0))/packing
    return {...common,m,bn,total,solid,rows:[
      [bn?'混合ペレットの推定厚さ':'試料の推定厚さ',total,'µm'],
      ...(bn||packing<1?[['試料単体の等価厚さ',solid,'µm']]:[]),
      ['試料の秤量値',m*area*1000,'mg'],['BN の秤量値',bn*area*1000,'mg'],
      ['総質量',(m+bn)*area*1000,'mg'],[target+' '+edge+' 端',E,'eV']
    ]}
  }
  if(v.mode==='fluorescence') {
    const line=positive(v.line,'蛍光X線エネルギー')
    if(line<100 || line>=E)throw Error('蛍光線は 100 eV 以上、吸収端より低いエネルギーで指定してください。')
    const fraction=number(v.percent,'BN の質量分率',0,100)/100
    const f=number(v.signal,'目標蛍光強度比',0,100)/100
    if(fraction===1||f===0||f===1)throw Error('BN は 100 % 未満、目標蛍光強度比は 0 % より大きく 100 % 未満にしてください。')
    function sine(x) {
      const a=number(x,'試料面からの角度',0,90)
      if(!a)throw Error('角度は 0° より大きく 90° 以下にしてください。')
      return Math.sin(a*Math.PI/180)
    }
    const incident=(1-fraction)*above+fraction*aBN
    const outgoing=(1-fraction)*coefficient(mass,line)+fraction*coefficient(diluent,line)
    const k=incident/sine(v.incidence)+outgoing/sine(v.exit)
    const tau=-Math.log1p(-f),massArea=tau/k
    const result=mixed(massArea*(1-fraction),massArea*fraction)
    result.rows.push(['蛍光線',line,'eV'],['有効減弱係数',k,'cm²/g'],
      ['各層の蛍光寄与が表面の 1/e になる深さ',result.total/tau,'µm'],['薄膜近似に対する蛍光強度',100*f/tau,'%'])
    return {...result,k,tau}
  }
  const bn=number(v.bn,'BN の質量',0)/1000/area
  const cap=positive(v.cap,'総吸収の目安'),jump=positive(v.step,'目標ステップ')
  const m=jump/(above-below),mu=m*above+bn*aBN
  const result=mixed(m,bn)
  result.rows.push(['吸収端ステップ Δμt',jump],['吸収端直後の μt',mu],['吸収端直後の透過率',Math.exp(-mu)*100,'%'])
  return {...result,jump,mu,limited:mu>cap,bnMax:(cap-m*above)/aBN*area*1000}
}
