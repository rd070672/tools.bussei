import {init,prepare,random,shuffle,swap,countsByShell} from './sqs.mjs'

export const binaryPresets=[
 ['Fe','Si',20,'bcc',2.87,3], ['Cu','Ni',50,'fcc',3.56,3],
 ['Fe','Cr',25,'bcc',2.87,4], ['Mg','Zn',12.5,'hcp',3.21,4],
 ['Si','Ge',50,'diamond',5.54,2]
]
export function example(i=0,seed=42){
 const [A,B,percent,kind,a,n]=binaryPresets[i]
 return {A,B,percent,kind,a,nx:n,ny:n,nz:n,ratio:Math.sqrt(8/3),seed}
}
export function binaryModel(input){
 const {A,B,percent}=input
 if(!/^[A-Z][a-z]?$/.test(A)||!/^[A-Z][a-z]?$/.test(B)||A===B)throw Error('異なる元素記号を2つ入力してください。例　Fe、Si')
 if(!Number.isFinite(percent)||percent<=0||percent>=100)throw Error('B の組成は 0 より大きく 100 未満の at.% で指定してください。')
 const p={...init(),...input,elements:A+' '+B,parts:(100-percent)+' '+percent,shells:1}
 const {g,links}=prepare(p)
 // AB counts each bond once, from an A site towards a B site.
 const z=links[0].zc,ideal=z*g.counts[0]*g.counts[1]/g.n
 const minor=Math.min(...g.counts)/g.n
 let lower=-minor/(1-minor)
 // Every close-packed nearest-neighbor bond belongs to two tetrahedra, each with at
 // most 0, 3 or 4 unlike edges for 0, 1 or 2 minority atoms.
 if(z===12&&['fcc','hcp'].includes(input.kind))lower=Math.max(lower,1-(4*minor<=1?12*minor:2+4*minor)/6/(2*minor*(1-minor)))
 return {g,links,ideal,lower}
}
export function sampleFive(model,seed){
 const {g,links,ideal}=model
 return Array.from({length:5},(_,i)=>{
  const s=(seed-1+i)%100+1
  const atoms=shuffle(g,random(s)),ab=countsByShell(g,links,atoms)[0][1]
  return {seed:s,atoms,ab,alpha:1-ab/ideal}
 })
}
export function targetOne(input,target){
 const {g,links,ideal,lower}=binaryModel(input)
 if(!Number.isFinite(target)||target< -1||target>1)throw Error('目標 α は −1 ～ 1 の数値で指定してください。')
 const rng=random(input.seed)
 const atoms=shuffle(g,rng),pairs=countsByShell(g,links,atoms)
 const desired=ideal*(1-target)
 // z*N_B = 2*BB + AB, hence accessible counts have the same parity.
 const parity=links[0].zc*g.counts[1]%2
 const most=Math.floor(ideal*(1-lower)+1e-9)
 const closest=Math.min(most-(most-parity&1),Math.max(parity,parity+2*Math.round((desired-parity)/2)))
 const floor=Math.abs(closest-desired)
 let cost=Math.abs(pairs[0][1]-desired),best=cost,chosen=atoms.slice(),ab=pairs[0][1]
 const attempts=Math.min(50000,Math.max(6000,80*g.n))
 for(let step=0;step<attempts&&best>floor+1e-10;step++){
  const i=Math.floor(rng()*g.n)
  let j
  do{j=Math.floor(rng()*g.n)}while(atoms[i]===atoms[j])
  swap(g,links,pairs,atoms,i,j)
  const next=Math.abs(pairs[0][1]-desired)
  const temperature=links[0].zc*.35*.001**(step/attempts)
  if(next<=cost||rng()<Math.exp((cost-next)/temperature)){
   cost=next
   if(cost<best){best=cost;chosen=atoms.slice();ab=pairs[0][1]}
  }else swap(g,links,pairs,atoms,i,j)
 }
 return {atoms:chosen,ab,alpha:1-ab/ideal,seed:input.seed,target,nearest:best<=floor+1e-10}
}
