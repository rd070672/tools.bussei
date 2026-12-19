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

// Group equivalent fractional planes. Select evenly spaced planes by rank,
// then spread a partial plane over its in-plane coordinates.
function orderedSites(candidates,count,axis){
  if(!count)return []
  const planes=new Map()
  for(const atom of candidates){
    const level=Math.round(atom.p[axis]*1e8)
    if(!planes.has(level))planes.set(level,[])
    planes.get(level).push(atom)
  }
  const layers=[...planes.keys()].sort((a,b)=>a-b).map(k=>planes.get(k))
  const n=layers.length
  const selected=[],used=new Set()
  const target=Math.ceil(count*n/candidates.length)
  const take=i=>{
    const layer=layers[i], left=count-selected.length
    if(left>=layer.length)selected.push(...layer)
    else{
      const u=(axis+1)%3,v=(axis+2)%3
      layer.sort((a,b)=>a.p[u]-b.p[u]||a.p[v]-b.p[v])
      for(let j=0;j<left;j++)selected.push(layer[Math.floor(j*layer.length/left)])
    }
    used.add(i)
  }
  for(let j=0;j<target && selected.length<count;j++)take(Math.floor(j*n/target))
  // Non-equivalent planes can have different multiplicities.
  for(let i=0;selected.length<count;i++)if(!used.has(i))take(i)
  return selected
}

export function withVacancies(model, rates, seed=1, bySite=false, mode='random',axis=2){
  if(!['random','ordered','average'].includes(mode)||![0,1,2].includes(axis))
    throw Error('空孔の配置方法と方向を確認してください。')
  if(mode==='random'&&(!Number.isInteger(seed)||seed<1||seed>999999))
    throw Error('配置番号は 1〜999999 の整数で指定してください。')
  const groups=vacancyGroups(model,bySite)
  const removed=new Set(), occupancies=new Map(), stats=[]
  for(const [key,candidates] of groups){
    const rate=rates.get(key)??0
    if(!Number.isFinite(rate)||rate<0||rate>100)
      throw Error(key+' の欠損率は 0〜100 % で指定してください。')
    const total=candidates.length
    const count=mode==='average'?rate*total/100:Math.round(rate*total/100)
    stats.push({key,rate,total,count})
    if(!count)continue
    if(mode==='average'){
      for(const atom of candidates){
        if(rate===100)removed.add(atom)
        else occupancies.set(atom,(atom.occ??1)*(1-rate/100))
      }
      continue
    }
    if(mode==='ordered'){
      for(const atom of orderedSites(candidates,count,axis))removed.add(atom)
      continue
    }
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
    if(!removed.has(a))remaining.get(a.s).push(occupancies.has(a)?{...a,occ:occupancies.get(a)}:a)
  }
  // Keep input species order for POSCAR even if the first atom was removed.
  const atoms=removed.size||occupancies.size?[...remaining.values()].flat():model.atoms
  return {model:{...model,atoms,vacancies:[...removed],mode,occupancies},stats}
}
