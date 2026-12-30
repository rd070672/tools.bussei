import {downloadResult} from '../../measure.mjs'
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate'
import {inputs} from './structure.mjs'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import {table,pathData,origin} from './spectra.mjs'

export function jobFor(model,indices,weights,p,name){
 if(indices.some(i=>!Number.isInteger(i)||!model.atoms[i])||!Number.isFinite(weights.reduce((s,w)=>s+w,0))||!indices.length||indices.length>32||new Set(indices).size!==indices.length||indices.some(i=>model.atoms[i]?.s!==model.atoms[indices[0]]?.s)||weights.length!==indices.length||weights.some(w=>!(w>0&&Number.isFinite(w))))throw Error('同一元素の異なる1～32サイトと正の重みを指定してください。')
 return {version:1,name,model,p:{...p},sites:indices.map((index,i)=>({index,weight:weights[i],...inputs(model,index,p)}))}
}
export function inputZip(job){
 const files={'job.json':strToU8(JSON.stringify(job))}
 job.sites.forEach((s,i)=>{for(const mode of ['exafs','xanes'])files['site'+i+'/'+mode+'/feff.inp']=strToU8(s[mode])})
 return zipSync(files)
}
function matchesInput(actual,expected){
 if(actual===expected)return true
 // Math.hypot can order equidistant neighbours differently across JS engines.
 // Keep all cards and the absorber fixed. Compare complete scatterer rows, including duplicates.
 if(actual.length!==expected.length)return false
 const a=actual.split('\n'),b=expected.split('\n')
 const first=b.indexOf('ATOMS')+2,end=b.lastIndexOf('END')
 if(a.length!==b.length||first<2||end<=first)return false
 if(!b.every((row,i)=>(i>=first&&i<end)||a[i]===row))return false
 const rows=b.slice(first,end).sort()
 return a.slice(first,end).sort().every((row,i)=>row===rows[i])
}
export function readZip(bytes){
 let size=0
 const files=unzipSync(bytes,{filter:f=>{
  if((size+=f.originalSize)>80000000||f.name.includes('..'))throw Error('ZIP の展開サイズまたはファイル名を確認してください。')
  return true
 }})
 function read(path){
  if(!Object.hasOwn(files,path))throw Error('ZIP 内に '+path+' がありません。')
  return strFromU8(files[path])
 }
 const job=JSON.parse(read('job.json'))
 if(job.version!==1||!Array.isArray(job.model?.atoms)||!job.model.atoms.length||job.model.atoms.length>12000||!Array.isArray(job.sites)||!job.sites.length||job.sites.length>32)throw Error('Tools の FEFF10 結果 ZIP を指定してください。')
 const verified=jobFor(job.model,job.sites.map(a=>a.index),job.sites.map(a=>a.weight),job.p,job.name)
 const sites=job.sites.map(({index,weight},i)=>{
  const dir='site'+i+'/',ex=dir+'exafs/',xn=dir+'xanes/'
  const logs=[]
  for(const mode of ['exafs','xanes']){
   const path=dir+mode+'/'
   if(!matchesInput(read(path+'feff.inp').replaceAll('\r',''),verified.sites[i][mode]))throw Error('構造・条件と FEFF 入力が一致しません。')
   const log=read(path+'feff10.log'),match=log.match(/Convergence reached in\s+(\d+) iterations?/)
   if(!match)throw Error('SCF の収束を確認できません。')
   logs.push(mode.toUpperCase()+' SCF '+match[1]+' 回 · '+[...new Set(log.match(/IEEE_\w+/g)||[])].join(' '))
  }
  // ff2x may omit weak paths even when PRINT produced their feffNNNN.dat.
  const chiText=read(ex+'chi.dat')
  const absorber=job.model.atoms[index].s
  function checkHeader(text){
   const m=text.match(/Abs\s+Z=\s*(\d+).*?\s(K|L[123])\s+shell/i)
   if(!m||symbols[Number(m[1])-1]!==absorber||m[2].toUpperCase()!==job.p.edge)throw Error('出力の吸収元素・吸収端が入力と一致しません。')
  }
  const nearText=read(xn+'xmu.dat'),farText=read(ex+'xmu.dat')
  for(const text of [chiText,nearText,farText])checkHeader(text)
  const near=table(nearText,6),far=table(farText,6),chi=table(chiText,2)
  if(!/^#\s*FMS\s+rfms=/m.test(nearText)||Math.abs(origin(near)-origin(far))>.002||
    far.length!==chi.length||chi.some(([k,y],i)=>Math.abs(far[i][2]-k)>.00051||Math.abs(far[i][5]-y)>1e-5*Math.max(1,Math.abs(y))))
   throw Error('XANES、EXAFS の xmu.dat と chi.dat の対応を確認してください。')
  const used=new Map(Array.from(chiText.matchAll(/^#\s+(\d+)\s+[-+\d.]+\s+[-+\d.]+\s+([-+\d.]+)\s+(\d+)\s+([\d.]+)/gm),m=>[Number(m[1]),m.slice(2).map(Number)]))
  if(!used.size)throw Error('chi.dat に合算経路の一覧がありません。')
  const paths=Object.keys(files).filter(f=>f.startsWith(ex)&&/^feff\d{4}\.dat$/.test(f.slice(ex.length))).sort().map(key=>{
   const text=read(key),id=Number(key.slice(-8,-4)),path=pathData(text)
   checkHeader(text)
   const entry=used.get(id)
   // Path in the header counts written paths. The filename retains FEFF's original index.
   if(path.vertices[0].s!==absorber||
     entry&&(Math.abs(entry[0]-path.deg)>.006||entry[1]!==path.legs||Math.abs(entry[2]-path.r)>.00011))
    throw Error('経路番号・縮重度・脚数・半経路長が一致しません。')
   return {...path,key,index,used:!!entry}
  })
  if(paths.filter(p=>p.used).length!==used.size)throw Error('散乱経路データがありません。')
  return {index,weight,paths,log:logs.join(' / '),near,far,chi}
 })
 return {job,sites,bytes}
}
export function save(name,bytes){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([bytes]));downloadResult(a)
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function exportPlots(plots,conditions){
 const files={'conditions.json':strToU8(JSON.stringify(conditions,null,2))}
 for(const plot of plots)for(const [i,line] of plot.lines.entries()){
  const label='"'+(line.label+' / '+plot.y).replaceAll('"','""')+'"'
  files[plot.id+'-'+(i+1)+'.csv']=strToU8([plot.x+','+label,...line.rows.map(([x,y])=>x+','+y)].join('\n'))
 }
 return zipSync(files)
}
