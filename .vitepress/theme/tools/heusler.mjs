import {init,prepare,random,shuffle,countsByShell,evaluate} from './sqs.mjs'

export function heuslerModel(input){
 const {a,nx,ny,nz,seed}=input
 if(![nx,ny,nz].every(n=>Number.isInteger(n)&&n>=1&&n<=8))
  throw Error('反復数は各方向 1～8 の整数で指定してください。')
 if(!Number.isFinite(a)||a<1||a>30)throw Error('格子定数は 1～30 Å で指定してください。')
 // The conventional L2₁ cell contains 2×2×2 bcc cells of edge a/2.
 return prepare({...init(),kind:'bcc',a:a/2,nx:2*nx,ny:2*ny,nz:2*nz,
  elements:'Co Mn Al',parts:'2 1 1',shells:2,seed})
}

export function heuslerOrder({g,links},order,seed){
 // Body centres (8c) are Co. Corner parity separates Mn (4a) and Al (4b).
 const [nx,ny]=g.tiles
 const atoms=new Uint8Array(g.n)
 if(order==='A2')atoms.set(shuffle(g,random(seed)))
 else if(order==='B2'){
  const mixed=shuffle({counts:[0,...g.counts.slice(1)]},random(seed))
  mixed.forEach((s,i)=>{atoms[2*i]=s})
 }else if(order==='L21'){
  for(let i=0;i<g.n/2;i++){
   const x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/(nx*ny))
   atoms[2*i]=1+(x+y+z)%2
  }
 }else throw Error('配置を選択してください。')
 const counts=countsByShell(g,links,atoms)
 const {shells}=evaluate(g,links,counts)
 const pairs=shells[0].pairs.filter(p=>p.i!==p.j).map(({i,j})=>({
  name:g.names[i]+'–'+g.names[j],
  values:shells.map(shell=>shell.pairs.find(p=>p.i===i&&p.j===j).alpha)
 }))
 return {atoms,pairs,seed}
}
