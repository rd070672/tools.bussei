import {det,scale,cross,norm,cart,sub,voronoi} from './polytope.mjs'
// HPKOT representative paths in primitive reciprocal coordinates.
const o=[0,0,0],X=[0,.5,0],M=[.5,.5,0],R=[.5,.5,.5],Z=[0,0,.5],A=[.5,.5,.5]
export const lattices={
 cP:['単純立方（SC）',{Γ:o,X,M,R},'ΓXMΓRX RM'],
 cF:['面心立方（FCC）',{Γ:o,X:[.5,0,.5],U:[.625,.25,.625],K:[.375,.375,.75],L:R,W:[.5,.25,.75]},'ΓXU KΓLWX'],
 cI:['体心立方（BCC）',{Γ:o,H:[.5,-.5,.5],N:Z,P:[.25,.25,.25]},'ΓHNΓPH PN'],
 hP:['六方（HCPなど）',{Γ:o,M:[.5,0,0],K:[1/3,1/3,0],A:Z,L:[.5,0,.5],H:[1/3,1/3,.5]},'ΓMKΓALHA LM HK'],
 tP:['単純正方',{Γ:o,X,M,Z,R:[0,.5,.5],A},'ΓXMΓZRAZ XR MA'],
 oP:['単純斜方',{Γ:o,X:[.5,0,0],S:M,Y:X,Z,U:[.5,0,.5],R,T:[0,.5,.5]},'ΓXSYΓZURTZ XU YT SR']
}
export function zone(type,a,b,c){
 if(!['oP'].includes(type))b=a
 if(type.startsWith('c'))c=a
 if(![a,b,c].every(x=>Number.isFinite(x)&&x>=.1&&x<=1000))throw Error('格子定数は 0.1 ～ 1,000 Å で入力してください。')
 const cell=type==='cF'?[[0,1,1],[1,0,1],[1,1,0]].map(r=>scale(r,a/2)):
  type==='cI'?[[-1,1,1],[1,-1,1],[1,1,-1]].map(r=>scale(r,a/2)):
  [[a,0,0],type==='hP'?[-a/2,a*Math.sqrt(3)/2,0]:[0,b,0],[0,0,c]]
 const basis=cell.map((_,i)=>scale(cross(cell[(i+1)%3],cell[(i+2)%3]),2*Math.PI/det(cell)))
 const neighbors=[]
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)if(i||j||k)neighbors.push(cart(basis,[i,j,k]))
 const poly=voronoi([...neighbors],Array(3).fill(2*Math.max(...basis.map(norm))))
 const [,points,path]=lattices[type]
 const K=Object.fromEntries(Object.entries(points).map(([k,q])=>[k,cart(basis,q)]))
 const segments=[]
 let length=0
 for(const part of path.split(' '))for(let i=1;i<part.length;i++){
  const from=part[i-1],to=part[i],size=norm(sub(K[to],K[from]))
  segments.push({from,to,size,start:length,join:i!==1})
  length+=size
 }
 return {...poly,K,points,cell,basis,neighbors,segments,length,path}
}
export function sample(z,n){
 const rows=[]
 z.segments.forEach(({from,to,size,start,join})=>{
  for(let i=join?1:0;i<=n;i++){
   const q=z.points[from].map((v,j)=>v+(z.points[to][j]-v)*i/n)
   rows.push([from+'-'+to,start+size*i/n,...q,...cart(z.basis,q)])
  }
 })
 return rows
}
