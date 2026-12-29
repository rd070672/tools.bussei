import {parse} from '../../../../src/public/tools/crystal/parse.mjs'
import {cart,reciprocal,norm,sub,element,symbols} from '../../../../src/public/tools/crystal/cell.mjs'

const diag=(a,b=a,c=a)=>[[a,0,0],[0,b,0],[0,0,c]]
const site=(s,...p)=>({s,p})
export const defaults={cluster:8,scf:4.5,fms:7,rpath:6,kmax:16,edge:'K',hole:'FSR',polarization:'',quad:true}
export const presets=[
 {id:'fe',name:'bcc Fe',sites:[0],weights:[1],info:'Im3̅m · a = 2.863036 Å'},
 {id:'fgt',name:'Fe₃GaTe₂',sites:[0,4],weights:[4,2],info:'P6₃/mmc · Fe1 と Fe2 を 4 : 2 で平均 · 理想占有'},
 {id:'gst',name:'fcc GST225',sites:[0,1,2],weights:[1,1,1],info:'岩塩型 · Ge 72 / Sb 72 / Te 180 / 空孔 36 · Ge 3点の標本平均'}
]
export function example(id){
 if(id==='fe')return {base:diag(2.863036),atoms:[site('Fe',0,0,0),site('Fe',.5,.5,.5)]}
 if(id==='fgt'){
  const a=4.0794,u=1/3,v=2/3
  return {base:[[a,0,0],[-a/2,a*Math.sqrt(3)/2,0],[0,0,16.0904]],atoms:[
   ...[.67296,.32704,.17296,.82704].map(z=>site('Fe',0,0,z)),
   site('Fe',v,u,.75),site('Fe',u,v,.25),site('Ga',u,v,.75),site('Ga',v,u,.25),
   site('Te',v,u,.59053),site('Te',u,v,.40947),site('Te',u,v,.09053),site('Te',v,u,.90947)]}
 }
 if(id!=='gst')throw Error('構造例を選択してください。')
 // 3 x 3 x 5 conventional rocksalt cells. Shuffle actual cation sites, including vacancies.
 let seed=225
 const cations=[],atoms=[]
 for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<10;k++){
  const p=[i/6,j/6,k/10]
  if((i+j+k)%2)cations.push(p)
  else atoms.push({s:'Te',p})
 }
 for(let i=cations.length-1;i>0;i--){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  const j=Math.floor((i+1)*seed/4294967296)
  ;[cations[i],cations[j]]=[cations[j],cations[i]]
 }
 return {base:diag(18.06,18.06,30.1),atoms:[...cations.slice(0,144).map((p,i)=>({s:i<72?'Ge':'Sb',p})),...atoms]}
}
export function readModel(text){
 if(!text||text.length>1000000)throw Error('1 MB 以内の構造ファイルを選んでください。')
 const rows=text.trim().split(/\r?\n/)
 // Finite clusters have no implicit vacuum cell or periodic replicas.
 if(/^\d+$/.test(rows[0])&&!/Lattice\s*=/i.test(rows[1]||'')){
  if(rows.length!==Number(rows[0])+2||rows.length<3||rows.length>12002||/\bpbc\s*=\s*["']?(t|1)/i.test(rows[1]))throw Error('非周期 XYZ は1フレーム、周期系は Lattice 付きで指定してください。')
  if(/Properties=/i.test(rows[1])&&!/Properties=["']?species:S:1:pos:R:3/i.test(rows[1]))throw Error('XYZ は元素、x、y、z の順に指定してください。')
  return {base:null,atoms:rows.slice(2).map(line=>{
   const [s,...v]=line.trim().split(/\s+/),p=v.slice(0,3).map(Number)
   if(p.length!==3||!p.every(Number.isFinite))throw Error('XYZ の直交座標を確認してください。')
   return {s:element(s),p}
  })}
 }
 const {base,atoms}=parse(text)
 if(!atoms.length||atoms.some(a=>!symbols.includes(a.s)||a.occ!=null&&a.occ!==1))throw Error('元素記号と全占有の原子配置が必要です。部分占有は具体的な配置に展開してください。')
 return {base,atoms}
}
export function cluster({atoms,base},index,radius){
 if(!Array.isArray(atoms)||!atoms.length||atoms.length>12000||atoms.some(a=>!symbols.includes(a.s)||!Array.isArray(a.p)||a.p.length!==3||a.p.some(t=>!Number.isFinite(t)||Math.abs(t)>1e8)))throw Error('元素と3次元の座標を確認してください。')
 const center=atoms[index]
 if(!center||!(radius>=2&&radius<=15))throw Error('吸収サイトと半径（2～15 Å）を確認してください。')
 const reach=base?reciprocal(base).map(v=>radius*norm(v)+1e-7):[0,0,0]
 if(reach.some(r=>!Number.isFinite(r)||r>60))throw Error('格子間隔が小さすぎます。')
 const list=[]
 for(const [i,{p,s}] of atoms.entries()){
  const d=sub(p,center.p)
  const lo=reach.map((r,j)=>base?Math.ceil(-r-d[j]):0),hi=reach.map((r,j)=>base?Math.floor(r-d[j]):0)
  for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){
   const v=base?cart(base,[d[0]+x,d[1]+y,d[2]+z]):d,r=norm(v)
   if(r>radius+1e-7)continue
   if(r<.35&&(i!==index||x||y||z))throw Error('吸収原子に重なる原子があります。')
   list.push({s,v,r,i})
   if(list.length>1000)throw Error('クラスターが1,000原子を超えました。半径を小さくしてください。')
  }
 }
 return list.sort((a,b)=>a.r-b.r)
}
export function inputs(model,index,p){
 const a=cluster(model,index,p.cluster)
 if(a.length<2)throw Error('クラスターに散乱原子がありません。')
 const types=[a[0].s,...new Set(a.slice(1).map(t=>t.s))]
 if(types.length>12||types.some(s=>!symbols.includes(s)||symbols.indexOf(s)>=98))throw Error('ポテンシャル数または原子番号が上限を超えています。')
 if(!['K','L1','L2','L3'].includes(p.edge)||!['FSR','RPA','NONE'].includes(p.hole))throw Error('吸収端または内殻正孔を確認してください。')
 if(![p.scf,p.fms,p.cluster,p.rpath,p.kmax].every(Number.isFinite)||Math.min(p.scf,p.fms,p.rpath)<1||Math.max(p.scf,p.fms,p.rpath)>p.cluster||p.kmax<5||p.kmax>20)throw Error('各半径は 1 Å 以上、クラスター半径以下。最大 k は 5～20 Å⁻¹ です。')
 const pol=p.polarization.trim().split(/[\s,]+/).map(Number)
 if(p.polarization&&(pol.length!==3||!pol.every(Number.isFinite)||norm(pol)<1e-8))throw Error('偏光は非零の直交3成分で指定してください。')
 const start=['TITLE Bussei XAFS '+a[0].s+' site '+(index+1),'CONTROL 1 1 1 1 1 1']
 const cards=['EDGE '+p.edge,'COREHOLE '+p.hole,'S02 1.0','SCF '+p.scf+' 0 30 0.2 1']
 if(p.polarization)cards.push('POLARIZATION '+pol.map(x=>(x/norm(pol)).toFixed(8)).join(' '))
 const tail=['POTENTIALS',...types.map((s,i)=>[i,symbols.indexOf(s)+1,s,-1,-1,i?a.slice(1).filter(b=>b.s===s).length:.0001,0].join(' ')),
  'ATOMS',...a.map(({s,v},i)=>[...v.map(x=>x.toFixed(7)),i?types.indexOf(s,1):0,s].join(' ')),'END','']
 return {
  xanes:[...start,'PRINT 1 0 0 0 0 0',...cards,'FMS '+p.fms+' 0','XANES 6.0 0.05 0.2','RPATH 1.0',...p.quad?['MULTIPOLE 2 0']:[],...tail].join('\n'),
  exafs:[...start,'PRINT 1 0 0 0 0 3',...cards,'RPATH '+p.rpath,'EXAFS '+p.kmax,...tail].join('\n')
 }
}
