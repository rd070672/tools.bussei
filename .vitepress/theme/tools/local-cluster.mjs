import {diff,trackedPosition} from './trajectory.mjs'
import {poscar} from './neb/images.mjs'

const axes=[0,1,2]
const round=x=>Number(x.toFixed(8))
export function recordedTimes(frames){
  if(!frames.every(({time},i)=>Number.isFinite(time)&&(!i||time>frames[i-1].time)))return null
  return frames.map(f=>round(f.time*1000))
}
export function selectFrames(frames,{start,interval,pair,unit,spacing},recorded=recordedTimes(frames)){
  const fs=unit==='fs'
  if(fs&&!recorded&&!(Number.isFinite(spacing)&&spacing>0))throw Error('保存間隔を fs で入力してください。')
  const times=recorded||(spacing>0?frames.map((_,i)=>round(i*spacing)):null)
  function find(value){
    if(!Number.isFinite(value))throw Error('開始位置を指定してください。')
    if(!fs){
      if(!Number.isInteger(value)||!frames[value])throw Error('フレームは 0 ～ '+(frames.length-1)+' の整数で指定してください。')
      return value
    }
    const i=times.findIndex(t=>Math.abs(t-value)<1e-7)
    if(i>=0)return i
    const after=times.findIndex(t=>t>value)
    const near=after<0?[times.at(-1)]:times.slice(Math.max(0,after-1),after+1)
    throw Error(round(value)+' fs の記録がありません。近い保存時刻は '+near.join(' / ')+' fs です。')
  }
  const indices=[find(start)]
  if(pair){
    if(!Number.isFinite(interval)||interval<=0)throw Error('間隔は正の値にしてください。')
    indices.push(find(start+interval))
    if(indices[1]<=indices[0])throw Error('異なる2時刻を指定してください。')
  }
  return indices.map(i=>({i,time:times?.[i]}))
}

// Initial neighbours use one nearest periodic image per atom ID. Follow that
// same image through all saved frames, even if it exits the selection sphere.
function relativePosition(frames,i,start,end,manual){
  const first=frames[start],atom=first.atoms[i]
  let before=atom.r,box=first.L||manual
  const shift=[0,0,0]
  for(let k=start+1;k<=end;k++){
    const frame=frames[k],next=frame.atoms[i],cell=frame.L||manual
    if(next?.key!==atom.key||next.el!==atom.el)throw Error('原子 ID と元素の対応を確認してください。')
    if(cell&&!frame.unwrapped){
      for(const d of axes)shift[d]-=Math.round(next.r[d]/cell[d]-before[d]/box[d])
    }
    before=next.r;box=cell
  }
  return before.map((v,d)=>v+(box?shift[d]*box[d]:0))
}
export function shellRadii(frame,center,manual){
  const L=frame.L||manual
  const distances=frame.atoms.map(a=>Math.hypot(...diff(a.r,frame.atoms[center].r,L)))
    .filter(d=>d>0&&d<Math.min(20,L?Math.min(...L)/2:Infinity)).sort((a,b)=>a-b)
  // Estimate local shells using gaps in the ranked distances, not a bulk RDF.
  const boundaries=[]
  for(let i=1;i<distances.length&&boundaries.length<3;i++){
    const mid=(distances[i]+distances[i-1])/2
    if(mid>3*distances[0])break
    if(distances[i]-distances[i-1]>=.28)boundaries.push(Number(mid.toFixed(3)))
  }
  return boundaries
}
function travel(frames,j,manual){
  const images=[0,0,0]
  let last=trackedPosition(frames[0],null,manual,j,images)
  return i=>{
    const next=trackedPosition(frames[i],frames[i-1],manual,j,images)
    const dr=Math.hypot(...next.map((x,k)=>x-last[k]))
    last=next
    return dr
  }
}
// Keep at most 20 candidates, even on long trajectories.
export function jumps(frames,threshold,manual){
  const hits=[]
  if(!(threshold>0)||frames.length<2)return hits
  const distances=frames[0].atoms.map((_,j)=>travel(frames,j,manual))
  for(let i=1;i<frames.length;i++){
    frames[i].atoms.forEach((a,j)=>{
      const dr=distances[j](i)
      if(dr<threshold||hits.length===20&&dr<=hits[19].dr)return
      hits.push({i,atom:j,dr,key:a.key,el:a.el})
      hits.sort((a,b)=>b.dr-a.dr)
      if(hits.length>20)hits.pop()
    })
  }
  return hits
}
export function localEvents(frames,center,cut,manual){
  if(!(cut>0)||frames.length<2||!frames[0].atoms[center])return []
  const distance=travel(frames,center,manual)
  let previous=new Set()
  const events=[]
  frames.forEach(({atoms,L},i)=>{
    const near=new Set()
    atoms.forEach((a,j)=>{
      if(j!==center&&Math.hypot(...diff(a.r,atoms[center].r,L||manual))<=cut)near.add(a.key)
    })
    if(i){
      const added=[...near].filter(id=>!previous.has(id)),lost=[...previous].filter(id=>!near.has(id))
      const dr=distance(i)
      events.push({i,added,lost,before:previous.size,after:near.size,dr})
    }
    previous=near
  })
  return events
}
// The vacuum box in the DFT export must never contribute periodic FEFF images.
export function finiteCluster(result,view){
  const {members,positions,metadata,labels,texts}=result
  const index=members.findIndex(a=>a.key===metadata.center)
  const lines=members.map(({el},j)=>[el,...positions[view][j]].join(' '))
  return {text:[members.length,texts[view].split('\n')[0],...lines].join('\n'),index,caption:labels[view]}
}

export function extractCluster(frames,selection,{center,radius,gap,limit,manual,region='initial',include=[],exclude=[],active=null}){
  const first=selection[0].i,last=selection.at(-1).i
  const frame=frames[first],atom=frame.atoms[center],L=frame.L||manual
  if(!atom)throw Error('中心原子を選択してください。')
  if(!(Number.isFinite(radius)&&radius>0&&radius<=20))throw Error('半径を 0 Å より大きく 20 Å 以下にしてください。')
  if(!(Number.isFinite(gap)&&gap>=2&&gap<=20))throw Error('周期像の間隔は 2 ～ 20 Å で指定してください。')
  if(L&&(L.length!==3||!L.every(x=>Number.isFinite(x)&&x>0)))throw Error('周期セルの3辺を確認してください。')
  const endFrame=frames[last],endL=endFrame.L||manual
  if(L&&radius>=Math.min(...L,...endL)/2)throw Error('半径を周期セルの最短辺の半分未満にしてください。')
  if(active!=null&&!(Number.isFinite(active)&&active>0&&active<=radius))throw Error('可動半径は 0 Å より大きく切り出し半径以下にしてください。')
  const required=new Set([atom.key,...include]),omit=new Set(exclude)
  const keys=new Set(frame.atoms.map(a=>a.key))
  for(const id of [...required,...omit]){
    if(!keys.has(id))throw Error('原子 ID を確認してください　'+id)
    if(required.has(id)&&omit.has(id))throw Error('中心・追加原子は除外できません　#'+id)
  }
  const neighbors=[],distances=new Map()
  frame.atoms.forEach(({el,key,r},i)=>{
    const start=diff(r,atom.r,L),distance=Math.hypot(...start)
    const end=Math.hypot(...diff(endFrame.atoms[i].r,endFrame.atoms[center].r,endL))
    const rank=region==='union'?Math.min(distance,end):distance
    distances.set(key,{end,rank})
    if((rank<=radius||required.has(key))&&!omit.has(key))neighbors.push({i,key,el,start,distance})
  })
  neighbors.sort((a,b)=>Number(required.has(b.key))-Number(required.has(a.key))||
    distances.get(a.key).rank-distances.get(b.key).rank||a.key-b.key)
  const count=neighbors.length
  if(limit!=null&&(!Number.isInteger(limit)||limit<1||limit>24))throw Error('原子数の上限は 1 ～ 24 の整数です。')
  if(limit!=null&&limit<required.size)throw Error('中心と追加原子の数が上限を超えます。')
  const members=neighbors.slice(0,limit??count)
  const mobile=members.map(a=>active==null||Math.min(a.distance,distances.get(a.key).end)<=active)
  if(members.some(a=>!/^[A-Z][a-z]?$/.test(a.el)))throw Error('元素記号が必要です。数値の type には element 列を指定してください。')
  const positions=[members.map(a=>a.start)]
  if(selection.length===2){
    const origin=relativePosition(frames,center,first,last,manual)
    const finalBox=frames[last].L||manual
    positions.push(members.map(({i,start,key,distance})=>{
      const end=relativePosition(frames,i,first,last,manual)
      const initial=frame.atoms[i].r
      return end.map((x,d)=>{
        let image=L?Math.round((initial[d]-atom.r[d]-start[d])/L[d]):0
        if(L&&region==='union'&&distances.get(key).end<=radius){
          // For incoming atoms, follow the image that is close at the end
          // backwards. The initial nearest image may lie on the opposite side.
          const nearest=Math.round((x-origin[d])/finalBox[d])
          if(nearest!==image&&distance<=radius)throw Error('両端で近い周期像が変わります。時間差を短くしてください。')
          image=nearest
          start[d]=initial[d]-atom.r[d]-image*L[d]
        }
        return x-origin[d]-image*(finalBox?.[d]||0)
      })
    }))
  }
  const fixed=members.filter((a,j)=>!mobile[j])
  if(fixed.length&&positions.length===2){
    // Remove rigid translation measured by the outer atoms before pinning them.
    const shift=axes.map(d=>members.reduce((v,a,j)=>mobile[j]?v:v+positions[1][j][d]-a.start[d],0)/fixed.length)
    positions[1]=positions[1].map((r,j)=>mobile[j]?r.map((x,d)=>x-shift[d]):positions[0][j])
  }
  // One orthogonal box for both endpoints. Keep each displacement shorter
  // than half a box length so NEB interpolation preserves the chosen image.
  const all=positions.flat(),lo=axes.map(d=>Math.min(...all.map(r=>r[d])))
  const hi=axes.map(d=>Math.max(...all.map(r=>r[d])))
  const lengths=axes.map(d=>Math.max(hi[d]-lo[d],
    ...positions[0].map((r,j)=>2*Math.abs(positions.at(-1)[j][d]-r[d])))+gap)
  const base=lengths.map((x,i)=>axes.map(j=>i===j?x:0))
  const images=positions.map(points=>({base,atoms:points.map((r,j)=>({
    s:members[j].el,key:members[j].key,p:r.map((x,d)=>.5+(x-(lo[d]+hi[d])/2)/lengths[d])
  }))}))
  const labels=selection.map(({i,time})=>(frame.sample?'GST225':'MD')+' F'+i+
    (time==null?'':' ('+time+' fs)')+' · '+atom.el+' #'+atom.key+' · '+radius+' Å')
  const texts=images.map((image,i)=>{
    const lines=poscar(image,labels[i]).trimEnd().split('\n')
    const species=lines[5].split(' ')
    const ordered=species.flatMap(s=>image.atoms.filter(a=>a.s===s))
    ordered.forEach(({key},j)=>{lines[8+j]+=' ! ID '+key})
    if(frame.sample)lines[0]+=' | Mocanu & Konstantinou, 2018 · doi:10.17863/CAM.26412 · CC BY-SA 4.0 · local subset'
    return lines.join('\n')+'\n'
  })
  const ids=[...new Set(members.map(a=>a.el))].flatMap(s=>members.filter(a=>a.el===s).map(a=>a.key))
  const metadata={ids,fixed:fixed.map(a=>a.key),center:atom.key,selection,region,radius,active,gap,include,exclude,limit}
  return {count,members,images,lengths,texts,labels,positions,mobile,metadata,distances}
}
