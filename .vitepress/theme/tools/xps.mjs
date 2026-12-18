// Numeric keys in binding.json index the columns of LBNL Table 1-1,
// starting from 0. Positive tabulated energies below Al Kα, in eV.
export const orbitals=[
  '1s','2s','2p₁/₂','2p₃/₂','3s','3p₁/₂','3p₃/₂','3d₃/₂','3d₅/₂',
  '4s','4p₁/₂','4p₃/₂','4d₃/₂','4d₅/₂','4f₅/₂','4f₇/₂',
  '5s','5p₁/₂','5p₃/₂','5d₃/₂','5d₅/₂','6s','6p₁/₂','6p₃/₂'
]
const p='2p₃/₂',d='3d₅/₂',f='4f₇/₂'
// Selected reference positions from the element-specific Thermo Fisher XPS tables.
// Each entry includes the source path, orbital, then [state, eV, optional upper limit].
const states={
  B:['metalloid/boron','1s',['単体',187.2],['ZrB₂',187.8],['Li₂B₄O₇',192.5]],
  C:['non-metal/carbon','1s',['金属炭化物',283],['C–C',284.8],['C–O–C',286],['O–C=O',288.5]],
  N:['non-metal/nitrogen','1s',['金属窒化物',397],['Si₃N₄',398],['C–NH₂',400]],
  O:['non-metal/oxygen','1s',['金属酸化物',529,530],['Al₂O₃',531.1],['C=O',531.5,532],['SiO₂',532.9]],
  Si:['metalloid/silicon','2p',['単体',99.4],['Si₃N₄',101.7],['SiO₂',103.5]],
  P:['non-metal/phosphorus','2p',['金属リン化物',128.5],['金属リン酸塩',133]],
  S:['non-metal/sulfur',p,['金属硫化物',161.5],['R–SH',164],['金属硫酸塩',169]],
  Ti:['titanium',p,['金属',454.1],['TiN',454.9],['SrTiO₃',458.4],['TiO₂',458.5]],
  V:['vanadium',p,['金属',512.3],['V(II)',513.6],['V(IV)',516.4]],
  Cr:['chromium',p,['金属',574.3],['Cr(III) 酸化物',576],['Cr(VI) 酸化物',580]],
  Mn:['manganese',p,['金属',638.7],['MnO',641.4],['Mn₂O₃',641.4],['MnO₂',641.8]],
  Fe:['iron',p,['金属',706.7],['FeO',709.6],['FeCl₂',710.4],['Fe₂O₃',710.8]],
  Co:['cobalt',p,['金属',778.2],['CoO',779.7],['Co₃O₄',779.7]],
  Ni:['nickel',p,['金属',852.6],['NiO',853.7],['Ni(OH)₂',855.6]],
  Cu:['copper',p,['金属',933],['Cu₂O',933],['CuO',933.5]],
  Zn:['zinc',p,['金属',1021.7],['ZnO',1022]],
  Zr:['zirconium',d,['金属',178.9],['ZrO₂',182.3]],
  Mo:['molybdenum',d,['金属',228],['MoO₂',229.5],['MoO₃',233.1]],
  Ag:['silver',d,['AgBr',367.5],['金属',368.2]],
  Hf:['hafnium',f,['金属',14.3],['HfO₂',18.3]],
  W:['tungsten',f,['金属',31.6],['WS₂',32.4],['WO₂',33.1],['WO₃',36.1]],
  Pt:['platinum',f,['金属',71],['PtO',72.4],['PtO₂',74.9]],
  Au:['gold',f,['金属',84]]
}
export function references(symbol) {
  const [path,orbital,...rows]=states[symbol]??[]
  const base='https://www.thermofisher.com/us/en/home/materials-science/learning-center/periodic-table/'
  return {
    url:path && base+(path.includes('/')?'':'transition-metal/')+path+'.html',
    orbital,rows:rows.map(([name,low,high=low])=>({name,low,high,orbital}))
  }
}
export const gasReference=s=>['H','He','N','O','F','Ne','Cl','Ar','Kr','Xe','Rn'].includes(s)
export function levels(table,symbol,energy) {
  return Object.entries(table[symbol]??{}).filter(([,v])=>v<energy)
    .map(([i,v])=>({orbital:orbitals[i],low:v,high:v,name:gasReference(symbol)?'気体・真空準位基準':'単体表'})).sort((a,b)=>b.low-a.low)
}
export function search(atoms,value,tolerance,photon) {
  if(!Number.isFinite(value)||value<=0||value>=photon||!Number.isFinite(tolerance)||tolerance<0||tolerance>10) return null
  return atoms.filter(a=>a.z>2).flatMap(({symbol,z,lines,chemical})=>[...lines,...chemical.rows]
    .map(r=>({...r,symbol,z,delta:Math.max(r.low-value,value-r.high,0)})))
    .filter(r=>r.delta<=tolerance+1e-9)
    .sort((a,b)=>a.delta-b.delta || a.z-b.z)
}
