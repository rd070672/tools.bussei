import { standard, dot } from './cell.mjs'

export const ternaries = [
  ['正方晶 BaTiO₃',99,[3.9905,4.0412],[['Ba',0,0,0],['Ti',.5,.5,.476],['O',.5,.5,.043],['O',.5,0,.533]]],
  ['立方晶 KTaO₃',221,[3.9885],[['K',0,0,0],['Ta',.5,.5,.5],['O',.5,.5,0]]],
  ['フルホイスラー型 Co₂MnSi',225,[5.6585],[['Co',.25,.25,.25],['Mn',0,0,0],['Si',.5,.5,.5]]],
  ['ハーフホイスラー型 NiMnSb',216,[5.913],[['Ni',.25,.25,.25],['Mn',0,0,0],['Sb',.5,.5,.5]]],
  ['逆ペロブスカイト型 Mn₃GaN',221,[3.898],[['Mn',.5,.5,0],['Ga',0,0,0],['N',.5,.5,.5]]]
]

// Only use tabulated positions with the matching setting and species.
export function suggest(g,names) {
  const same = (...symbols) => names.length===symbols.length && symbols.every(s=>names.includes(s))
  let example
  if (g === standard[g.n-1]) {
    for (const [name,n,lengths,sites,description] of ternaries) {
      if(g.n===n && same(...new Set(sites.map(([s])=>s))))
        return {sites,lengths,note:name+' の配置例です。'+(description??'')}
    }
    if(g.n===194 && names.length===1) example=[[names[0],1/3,2/3,.25]]
    if(g.n===225 && names.length===2) example=[[names[0],0,0,0],[names[1],.5,.5,.5]]
    if(g.n===216 && names.length===2) example=[[names[0],0,0,0],[names[1],.25,.25,.25]]
    if(g.n===221 && same('Sr','Ti','O')) example=[['Sr',0,0,0],['Ti',.5,.5,.5],['O',.5,.5,0]]
    if(g.n===136 && same('Ti','O')) example=[['Ti',0,0,0],['O',.305,.305,0]]
  }
  if(example) return {sites:example,note:'構造型に基づく配置例です。実際の組成・座標を確認してください。'}

  // Prefer simple special positions. Never assign two species to the same symmetry orbit.
  const sites=[], used=new Set()
  const key=v=>v.map(x=>((Math.round(x*1e6)%1e6)+1e6)%1e6).join(',')
  function place(p){
    if(used.has(key(p)))return
    for(const op of g.ops)used.add(key([0,1,2].map(i=>dot(op.slice(3*i,3*i+3),p)+op[9+i]/12)))
    sites.push([names[sites.length],...p])
  }
  for(const p of [[0,0,0],[.5,.5,.5],[.25,.25,.25],[.5,0,0],[0,.5,0],[0,0,.5],[.5,.5,0],[1/3,2/3,.25],[0,0,.25],[.25,.25,0],[.125,.125,.125]]){
    if(sites.length===names.length) break
    place(p)
  }
  for(let i=1;sites.length<names.length;i++) place([i/53,i/61,i/71])
  return {sites,note:'対称性を確認するための仮配置です。組成比・原子間距離・構造の安定性は未検証です。'}
}
