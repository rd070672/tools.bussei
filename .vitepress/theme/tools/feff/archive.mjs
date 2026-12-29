import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate'
import {inputs} from './structure.mjs'
import {table,pathData} from './spectra.mjs'

export function jobFor(model,indices,weights,p,name){
 if(!indices.length||indices.length>32||new Set(indices).size!==indices.length||indices.some(i=>model.atoms[i]?.s!==model.atoms[indices[0]]?.s)||weights.length!==indices.length||weights.some(w=>!(w>0&&Number.isFinite(w))))throw Error('同一元素の異なる1～32サイトと正の重みを指定してください。')
 return {version:1,name,model,p:{...p},sites:indices.map((index,i)=>({index,weight:weights[i],...inputs(model,index,p)}))}
}
export function inputZip(job){
 const files={'job.json':strToU8(JSON.stringify(job))}
 job.sites.forEach((s,i)=>{for(const mode of ['exafs','xanes'])files['site'+i+'/'+mode+'/feff.inp']=strToU8(s[mode])})
 return zipSync(files)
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
   if(read(path+'feff.inp').replaceAll('\r','')!==verified.sites[i][mode])throw Error('構造・条件と FEFF 入力が一致しません。')
   const log=read(path+'feff10.log'),match=log.match(/Convergence reached in\s+(\d+) iterations?/)
   if(!match)throw Error('SCF の収束を確認できません。')
   logs.push(mode.toUpperCase()+' SCF '+match[1]+' 回 · '+[...new Set(log.match(/IEEE_\w+/g)||[])].join(' '))
  }
  // ff2x may omit weak paths even when PRINT produced their feffNNNN.dat.
  const chiText=read(ex+'chi.dat')
  const used=new Set(Array.from(chiText.matchAll(/^#\s+(\d+)\s+[-+\d.]+\s+[-+\d.]+\s+[-+\d.]+\s+\d+\s+/gm),m=>Number(m[1])))
  if(!used.size)throw Error('chi.dat に合算経路の一覧がありません。')
  const paths=Object.keys(files).filter(f=>f.startsWith(ex)&&/^feff\d{4}\.dat$/.test(f.slice(ex.length))).sort().map(key=>({...pathData(read(key)),key,index,used:used.has(Number(key.slice(-8,-4)))}))
  if(paths.filter(p=>p.used).length!==used.size)throw Error('散乱経路データがありません。')
  return {index,weight,paths,log:logs.join(' / '),near:table(read(xn+'xmu.dat'),6),far:table(read(ex+'xmu.dat'),6),chi:table(chiText,2)}
 })
 return {job,sites,bytes}
}
export function save(name,bytes){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([bytes]));a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function exportPlots(plots,conditions){
 const files={'conditions.json':strToU8(JSON.stringify(conditions,null,2))}
 for(const plot of plots)for(const [i,line] of plot.lines.entries()){
  files[plot.id+'-'+(i+1)+'.csv']=strToU8([plot.x+','+line.label+' / '+plot.y,...line.rows.map(([x,y])=>x+','+y)].join('\n'))
 }
 return zipSync(files)
}
