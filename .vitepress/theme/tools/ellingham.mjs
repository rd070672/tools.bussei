import {atoms} from './element-input.mjs'
// Gibbs energies per mole of formula units, kJ/mol. JANAF pairs are
// [T/K, delta-f G] from columns 1 and 7, including the 298.15 K anchor.
export const maxTemperature=1200
export const families={
  O:['酸化物','Li2O','Li2O2','BeO','B2O3','CO','CO2','Na2O','Na2O2','NaO2','MgO','Al2O3','SiO2','P4O10','K2O','K2O2','KO2','CaO',
    'TiO','Ti2O3','Ti3O5','Ti4O7','TiO2','VO','V2O3','VO2','V2O5','Cr2O3','FeO','Fe0.947O','Fe3O4','Fe2O3','CoO','Co3O4','Cu2O','CuO',
    'SrO','ZrO2','NbO','NbO2','Nb2O5','MoO2','MoO2.750','MoO2.875','MoO2.889','MoO3','BaO','HfO2','Ta2O5',
    'WO2','WO2.72','WO2.90','WO2.96','WO3','PbO','Pb3O4','PbO2'],
  N:['窒化物','Li3N','Be3N2','BN','Mg3N2','AlN','Si3N4','P3N5','TiN','VN0.465','VN','Cr2N','CrN',
    'Mn4N','Mn3N2','Mn6N5','MnN','Fe4N','Fe2N','ZrN'],
  C:['炭化物','Li2C2','Be2C','B4C','MgC2','Mg2C3','Al4C3','SiC','TiC','Cr3C2','Cr7C3','Cr23C6','Fe3C','ZrC','NbC0.98','TaC'],
  B:['ホウ化物','MgB2','MgB4','TiB','Ti3B4','TiB2','FeB','Fe2B','ZrB2'],
  S:['硫化物','BeS','Na2S','Na2S2','MgS','Al2S3','SiS2','K2S','CaS','Fe0.877S','FeS','FeS2','Ni3S2','NiS','Ni3S4','NiS2','SrS','Mo2S3','MoS2','BaS','PbS']
}
export const productCount=Object.values(families).reduce((n,group)=>n+group.length-1,0)
const elementNames=new Map(atoms.map(a=>[a.name,a.symbol]))
const kinds={酸化:'O',窒化:'N',炭化:'C',ホウ化:'B',硫化:'S'}
const commonNames={
  アルミナ:['Al2O3'],コランダム:['Al2O3'],シリカ:['SiO2'],石英:['SiO2'],マグネシア:['MgO'],カルシア:['CaO'],生石灰:['CaO'],
  チタニア:['TiO2'],ルチル:['TiO2'],ジルコニア:['ZrO2'],ハフニア:['HfO2'],ベリリア:['BeO'],クロミア:['Cr2O3'],
  ウスタイト:['Fe0.947O','FeO'],マグネタイト:['Fe3O4'],磁鉄鉱:['Fe3O4'],四酸化三鉄:['Fe3O4'],ヘマタイト:['Fe2O3'],赤鉄鉱:['Fe2O3'],
  赤さび:['Fe2O3'],黒さび:['Fe3O4'],セメンタイト:['Fe3C'],黄鉄鉱:['FeS2'],一酸化炭素:['CO'],二酸化炭素:['CO2'],
  二酸化ケイ素:['SiO2'],二酸化チタン:['TiO2'],五酸化バナジウム:['V2O5'],三酸化タングステン:['WO3'],五酸化タンタル:['Ta2O5'],二硫化モリブデン:['MoS2'],
  亜酸化銅:['Cu2O'],二ホウ化マグネシウム:['MgB2'],二ホウ化チタン:['TiB2'],二ホウ化ジルコニウム:['ZrB2']
}
// 酸化鉄, 鉄の酸化物 and 鉄酸化物 name every product of that pair.
function namedProducts(query){
  const text=query.replace(/[珪硅]素/g,'ケイ素').replace(/[硼ほ]う?素/g,'ホウ素').replace(/硼化|ほう化/g,'ホウ化').replace(/錆/g,'さび').replace(/シリコン/g,'ケイ素').replace(/アルミ(?!ニウム|ナ)/g,'アルミニウム')
  if(Object.hasOwn(commonNames,text))return commonNames[text]
  const prefix=text.match(/^(酸化|窒化|炭化|ホウ化|硫化)(.+)$/),suffix=text.match(/^(.+?)の?(酸化|窒化|炭化|ホウ化|硫化)物$/)
  const [type,name]=prefix?[prefix[1],prefix[2]]:suffix?[suffix[2],suffix[1]]:[]
  const symbol=elementNames.get(name)
  if(!symbol)return null
  return families[kinds[type]].slice(1).filter(id=>id.match(/^[A-Z][a-z]?/)[0]===symbol)
}
export function filterProducts(term,kind=''){
  const query=term.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
  const named=namedProducts(query)
  const exact=term.trim().normalize('NFKC').match(/^[A-Z][a-z]?$/)
  const pair=query.match(/^([a-z]{1,2})[-‐‑–—−ー]([a-z])$/)
  return Object.entries(families).flatMap(([symbol,[label,...ids]])=>{
    if(kind && symbol!==kind)return []
    const matches=ids.filter(id=>named?named.includes(id):exact?id.match(/[A-Z][a-z]?/g).includes(exact[0]):pair
      ? id.replace(/[\d.]/g,'').toLowerCase()===pair[1]+pair[2]
      : id.toLowerCase().includes(query)||label.includes(query))
    return matches.length?[{symbol,label,ids:matches}]:[]
  })
}
export const presets={
  '鉄の C・O・N':['Fe3C','FeO','Fe4N','Fe2N'],
  'Hf・Zr の酸化物':['HfO2','ZrO2','TiO2','Al2O3','SiO2'],
  'B–N・B–C':['BN','B4C'],
  '硫化物':['FeS','FeS2','NiS','MoS2'],
  '炭化物':['Fe3C','TiC','SiC','Cr3C2','ZrC'],
  '酸化物':['FeO','Cr2O3','Al2O3','MgO','CO','CO2'],
  '窒化物':['Fe4N','Fe2N','CrN','TiN','AlN'],
  'Ti・Zr・Ta の酸化物':['TiO2','ZrO2','Ta2O5','TiO','Ti2O3'],
  '3d 金属の窒化物':['TiN','VN','CrN','Mn4N','Fe4N','Fe2N'],
  'Mn の窒化物':['Mn4N','Mn3N2','Mn6N5','MnN'],
  'Fe・Ti のホウ化物':['FeB','Fe2B','TiB','Ti3B4','TiB2'],
  'チタンの C・O・N':['TiC','TiO2','TiN']
}
export const formula=s=>s.replace(/\d/g,n=>'₀₁₂₃₄₅₆₇₈₉'[n])
const nitrideSource='https://d-nb.info/1365041573/34#page=3'
const borides='https://www.imim.pl/files/archiwum/Vol4_2019/06.pdf#page=3'
const manganese='https://oulurepo.oulu.fi/bitstream/handle/10024/53146/nbnfioulu-202412037033.pdf?sequence=1#page=132'
// Miettinen & Visuri (2024), Table 50. cbcc Mn + N₂, J per mole of formula units.
const mn=(a,b,c,d,n=1)=>[900,manganese,t=>(a+t*(b+c*Math.log(t)+d*t))/(1000*n)]
// Pankratz, Bulletin 672, p. 188. ΔfG° for Hf(s) + O₂(g) → HfO₂(s), kcal/mol at 1 atm.
// Convert kcal to kJ and ideal-gas O₂ to 1 bar. Neglect pressure corrections for solids.
const hafnia='https://pages.uoregon.edu/palandri/gastherm/%210_data/%21refs/%211990-pre/Pankratz%20and%20Mrazek%201982%20-%20Thermodynamic%20Properties%20of%20Elements%20and%20Oxides.pdf#page=196'
const hfRows=[-253.548,-249.053,-244.613,-240.238,-235.912,-231.639,-227.409,-223.220,-219.057,-214.929]
  .map((g,i)=>[300+100*i,g*4.184])
const models={
  HfO2:[maxTemperature,hafnia,t=>interpolate(hfRows,t)+0.008314462618*t*Math.log(1.01325)],
  Mn4N:mn(-118985,173.9562,-19.41763,0.0307283),
  Mn3N2:mn(-395247,620.2885,-50.26978,0.0472275,2), // Mn₆N₄ in the source
  Mn6N5:mn(-470074,767.0955,-59.19433,0.0474883),
  MnN:mn(-61188,143.438,-10.1369,0.0075814),
  // Miettinen et al. (2019), Table 2. bcc Fe or hcp Ti and β-rhombohedral B.
  FeB:[1100,borides,t=>-70.300+0.012*t],
  Fe2B:[1100,borides,t=>-78.783+0.010398*t],
  TiB:[1100,borides,t=>-163+0.004*t],
  Ti3B4:[1100,borides,t=>-644+0.025*t],
  TiB2:[1100,borides,t=>-287+0.005*t],
  Fe4N:[900,nitrideSource,t=>-17.25+0.0586*t],
  Fe2N:[900,nitrideSource,t=>-6.23+0.0446*t],
  Fe3C:[1100,'https://doi.org/10.1016/j.calphad.2010.01.004',cementite]
}

// Inden–Hillert–Jarl term in J/mol, evaluated per formula unit.
function magnetic(t,tc,beta,p) {
  const u=t/tc, a=518/1125+11692/15975*(1/p-1)
  const g=u<1?1-(79/(140*p*u)+474/497*(1/p-1)*(u**3/6+u**9/135+u**15/600))/a
    :-(u**(-5)/10+u**(-15)/315+u**(-25)/1500)/a
  return 8.314462618*t*Math.log1p(beta)*g
}
// Hallstedt et al. (2010), GFECEM, GHSERFE and GHSERCC at ambient pressure.
// Stay below the alpha/gamma transition of pure iron.
function cementite(t) {
  const tl=t*Math.log(t)
  const graphite=t<350?-988.25091-7.39898691*t+1.76583*tl-0.01706952*t*t
    :-17368.441+170.73*t-24.3*tl-4.723e-4*t*t+2562600/t-2.643e8/t**2+1.2e10/t**3
  const iron=1225.7+124.134*t-23.5143*tl-0.00439752*t*t-5.8927e-8*t**3+77359/t+magnetic(t,1043,2.22,0.4)
  const carbide=-10195.860754+690.949887637*t-118.47637*tl-0.0007*t*t+590527/t+magnetic(t,485,1.008,0.28)
  return (carbide-3*iron-graphite)/1000
}

function interpolate(rows,t) {
  const i=rows.findIndex(([temp])=>temp>=t)
  if(i<0) return null
  const [x,y]=rows[i]
  if(x===t) return y
  if(i===0) return null
  const [a,b]=rows[i-1]
  return b+(y-b)*(t-a)/(x-a)
}
export function reaction(table,id) {
  const [,m,x,kind,y]=id.match(/^([A-Z][a-z]?)(\d*(?:\.\d+)?)([CONBS])(\d*(?:\.\d+)?)$/)
  const [limit,url,model]=models[id]??[Math.min(maxTemperature,table[id][1].at(-1)[0]),'https://janaf.nist.gov/tables/'+table[id][0]+'.html',t=>interpolate(table[id][1],t)]
  const metal=m==='C'?'C（黒鉛）':m
  const molecular=kind==='O'||kind==='N'
  const reactant=molecular?kind+'₂':kind==='B'?'B（β）':kind==='S'?'S（基準相）':'C（黒鉛）'
  const coeff=molecular?2:1
  const count=Number(y||1)
  const gas=id==='CO'||id==='CO2'
  const product=formula(id)+(gas?' (g)':'')
  const source=url===hafnia?'Pankratz':url===manganese?'Miettinen・Visuri':url===borides?'Miettinen ほか'
    :url===nitrideSource?'Duta ほか':id==='Fe3C'?'Hallstedt ほか':'JANAF'
  const ratio=count===coeff?'':Number.isInteger(count)&&count%coeff?count+'/'+coeff+' ':count/coeff+' '
  return {id,kind,limit,url,product,source,
    equation:(x||'')+metal+' + '+ratio+reactant+' → '+product,
    value(t,basis='atom') {
      if(!Number.isFinite(t)||t<300||t>limit) return null
      const g=model(t)
      if(g==null) return null
      return g*(basis==='gas'?coeff:1)/count
    }
  }
}
export const unit=(kind,basis)=>basis==='gas'&&(kind==='N'||kind==='O')?kind+'₂':kind
export function compare(rows,basis,temp,reference) {
  const base=rows.find(r=>r.id===reference)
  const value=base?.value(temp,basis)
  return rows.map(r=>{
    const g=r.value(temp,basis)
    const delta=g!=null && value!=null && r.kind===base.kind ? g-value : null
    return {...r,g,delta}
  })
}
export function csv(rows,basis,temp) {
  const temps=Array.from({length:1+(maxTemperature-300)/10},(_,i)=>300+10*i)
  if(Number.isFinite(temp)&&temp>=300&&temp<=maxTemperature&&!temps.includes(temp))temps.push(temp)
  temps.sort((a,b)=>a-b)
  const header=['T (K)',...rows.map(r=>r.id+' (kJ/mol '+unit(r.kind,basis)+')')]
  return [header,...temps.map(t=>[t,...rows.map(r=>r.value(t,basis)?.toFixed(4)??'')])]
    .map(r=>r.join(',')).join('\r\n')
}
export function series(rows,basis) {
  return rows.map(r=>({...r,points:Array.from({length:1+(r.limit-300)/10},(_,i)=>{
    const t=300+10*i
    return [t,r.value(t,basis)]
  })}))
}
export function bounds(lines) {
  const ys=lines.flatMap(r=>r.points.map(p=>p[1]))
  const min=Math.min(...ys),max=Math.max(...ys)
  const padding=Math.max(1,(max-min)*0.07)
  const step=[1,2,5,10,20,25,50,100,200,250,500].find(n=>n>=(max-min+2*padding)/7)
  const low=Math.floor((min-padding)/step)*step,high=Math.ceil((max+padding)/step)*step
  return {low,high,ticks:Array.from({length:1+(high-low)/step},(_,i)=>low+step*i)}
}
