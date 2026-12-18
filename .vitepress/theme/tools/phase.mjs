import { number } from './analysis.mjs'

export const examples={
  agcu:{name:'Ag–Cu（文献の評価式）',b:'Cu',x:25,t:1100,low:300,high:1500},
  solution:{name:'全率固溶型（教材）',b:'B',x:50,t:1300,low:300,high:2100,ta:1000,tb:1700,ha:12,hb:17,solid:0,liquid:0},
  eutectic:{name:'共晶型（教材）',b:'B',x:35,t:900,low:300,high:2100,ta:1200,tb:1500,ha:12,hb:15,solid:24,liquid:0}
}
export function parameters(id,v){
  if(!examples[id])throw Error('系を選択してください。')
  if(id==='agcu')return {id,...examples[id]}
  return {id,...examples[id],ta:number(v.ta,'A の融点',400,2000),tb:number(v.tb,'B の融点',400,2000),
    ha:number(v.ha,'A の融解熱',1,100),hb:number(v.hb,'B の融解熱',1,100),
    solid:number(v.solid,'固相の相互作用',0,80),liquid:number(v.liquid,'液相の相互作用',-80,0)}
}

// Ag first, Cu second. Subtract the linear combination of pure FCC energies
// from both curves. Hayes et al. (1986), agcu.TDB, parameters in J/mol.
function coefficients(p,t){
  if(p.id==='agcu'){
    const a=t<1235.08?11025.293-8.890146*t-1.0322e-20*t**7:11507.972-9.300495*t-1.412186e29/t**9
    const b=t<1358.02?12964.84-9.510243*t-5.83932e-21*t**7:13495.4-9.920463*t-3.64643e29/t**9
    return [a,b,33819.1-8.1236*t,-5601.9+1.32997*t,17534.6-4.45479*t,2251.3-2.6733*t,492.7]
  }
  return [1000*p.ha*(1-t/p.ta),1000*p.hb*(1-t/p.tb),1000*p.solid,0,1000*p.liquid,0,0]
}
const N=2000
const ideal=Float64Array.from({length:N+1},(_,i)=>{
  const x=i/N
  return i===0||i===N?0:8.314462618*(x*Math.log(x)+(1-x)*Math.log1p(-x))
})
// The slopes along the lower convex hull must increase. A skipped interval
// represents a common tangent between the two retained compositions.
export function slice(p,t){
  const [a,b,s0,s1,l0,l1,l2]=coefficients(p,t)
  const g=new Float64Array(N+1),liquid=new Uint8Array(N+1),hull=new Uint16Array(N+1)
  let n=0
  for(let i=0;i<=N;i++){
    const x=i/N,z=1-2*x,q=x*(1-x)
    const s=q*(s0+s1*z),l=(1-x)*a+x*b+q*(l0+z*(l1+z*l2))
    g[i]=t*ideal[i]+Math.min(s,l)
    liquid[i]=l<s?1:0
    while(n>=2){
      const u=hull[n-2],v=hull[n-1]
      if((g[v]-g[u])*(i-v)<(g[i]-g[v])*(v-u))break
      n--
    }
    hull[n++]=i
  }
  const regions=[]
  let start=0
  const point=i=>({x:i*100/N,phase:liquid[i]?'L':'S'})
  function push(i,j,type){
    if(i<j)regions.push({left:point(i),right:point(j),type})
  }
  for(let k=1;k<n;k++){
    const i=hull[k-1],j=hull[k]
    if(j===i+1&&liquid[i]===liquid[j])continue
    push(start,i,liquid[i]?'L':'S')
    push(i,j,liquid[i]===liquid[j]?'SS':'SL')
    start=j
  }
  push(start,N,liquid[N]?'L':'S')
  return regions
}
// Find where liquid first touches the Ag-rich/Cu-rich solid tie line.
// The temperature and all three compositions follow from the same grid.
function agCuInvariant(){
  const p=parameters('agcu')
  let lo=p.low,hi=p.high
  for(let i=0;i<30;i++){
    const mid=(lo+hi)/2
    if(slice(p,mid).some(r=>r.type==='SS'))lo=mid
    else hi=mid
  }
  const [first,second]=slice(p,hi).filter(r=>r.type==='SL')
  return {t:hi,left:first.left.x,liquid:first.right.x,right:second.right.x}
}
export const eutectic=agCuInvariant()
export const labels={L:'液相',S:'固相',SL:'固相＋液相',SS:'固相分離'}
export function equilibrium(p,temperature,composition){
  const t=number(temperature,'温度',p.low,p.high),x=number(composition,'組成',0,100)
  if(p.id==='agcu'&&Math.abs(t-eutectic.t)<1e-5&&x>eutectic.left&&x<eutectic.right){
    return {type:'SLS',phases:[{phase:'S',x:eutectic.left,f:null},
      {phase:'L',x:eutectic.liquid,f:null},{phase:'S',x:eutectic.right,f:null}]}
  }
  const single=phase=>({type:phase,phases:[{phase,x,f:1}]})
  const r=slice(p,t).find(r=>x<=r.right.x)
  const {left,right,type}=r
  const [a,b]=coefficients(p,t)
  if((x===0&&Math.abs(a)<1e-8)||(x===100&&Math.abs(b)<1e-8)||
      (p.id!=='agcu'&&p.ta===p.tb&&t===p.ta&&p.solid===p.liquid)){
    return {type:'SL',phases:[{phase:'S',x,f:null},{phase:'L',x,f:null}]}
  }
  if(x===left.x||type.length===1)return single(left.phase)
  if(x===right.x)return single(right.phase)
  const f=(right.x-x)/(right.x-left.x)
  return {type,phases:[{...left,f},{...right,f:1-f}]}
}

export function diagram(p){
  // Sample cell centres for a fixed 5 K strip, then merge adjacent strips
  // into polygons where they have identical topology.
  const blocks=[]
  for(let t=p.low;t<p.high;t+=5){
    const row=slice(p,t+2.5)
    const previous=blocks.at(-1)
    const key=row.map(r=>r.type+r.left.phase).join(',')
    if(key!==previous?.key)blocks.push({key,bottom:t,rows:[]})
    blocks.at(-1).rows.push(row)
  }
  return blocks
}
