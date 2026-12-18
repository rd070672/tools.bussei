// Work on the selected cell before adding any display-only copies on its faces.
export function vacancyGroups(model, bySite=false) {
  const groups=new Map()
  const split=new Set()
  if(bySite){
    const first=new Map()
    for(const {s,site} of model.atoms){
      if(!site)continue
      if(!first.has(s))first.set(s,site)
      else if(first.get(s)!==site)split.add(s)
    }
  }
  for(const a of model.atoms){
    const key=split.has(a.s)?a.s+a.site:a.s
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(a)
  }
  return groups
}

// Separate reproducible random streams keep a change in one element's rate
// from moving the vacancies of another element. Mulberry32, 32-bit state.
function randomStream(seed,key){
  for(const ch of key)seed=Math.imul(seed^ch.charCodeAt(0),16777619)
  return ()=>{
    seed=(seed+0x6d2b79f5)|0
    let t=Math.imul(seed^(seed>>>15),1|seed)
    t^=t+Math.imul(t^(t>>>7),61|t)
    return ((t^(t>>>14))>>>0)/4294967296
  }
}

export function withVacancies(model, rates, seed=1, bySite=false){
  if(!Number.isInteger(seed)||seed<1||seed>999999)
    throw Error('配置番号は 1〜999999 の整数で指定してください。')
  const groups=vacancyGroups(model,bySite)
  const removed=new Set(), stats=[]
  for(const [key,candidates] of groups){
    const rate=rates.get(key)??0
    if(!Number.isFinite(rate)||rate<0||rate>100)
      throw Error(key+' の欠損率は 0〜100 % で指定してください。')
    const total=candidates.length
    const count=Math.round(rate*total/100)
    stats.push({key,rate,total,count})
    const random=randomStream(seed,key)
    // Partial Fisher–Yates shuffle, sampling without replacement.
    for(let i=0;i<count;i++){
      const j=i+Math.floor(random()*(total-i))
      removed.add(candidates[j])
      candidates[j]=candidates[i]
    }
  }
  if(removed.size===model.atoms.length)
    throw Error('すべての原子がなくなります。欠損率を下げるか、セルを大きくしてください。')

  const remaining=new Map()
  for(const a of model.atoms){
    if(!remaining.has(a.s))remaining.set(a.s,[])
    if(!removed.has(a))remaining.get(a.s).push(a)
  }
  // Keep input species order for POSCAR even if the first atom was removed.
  const atoms=removed.size?[...remaining.values()].flat():model.atoms
  return {model:{...model,atoms,vacancies:[...removed]},stats}
}
