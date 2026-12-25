import { groups } from './groups.mjs'
import { cell, norm, cart, reciprocal, dot as scalar } from './cell.mjs'
import { formFactor } from './powder.mjs'

const rad=Math.PI/180
const dot=(a,b)=>{let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v}
const array=n=>new Float64Array(n)
const lower=(x,t)=>{
  let lo=0,hi=x.length
  while(lo<hi){const m=(lo+hi)>>1;if(x[m]<t)lo=m+1;else hi=m}
  return lo
}
// Small diagonally scaled normal system. Linear coefficients are profiled out
// at every nonlinear trial, including the finite difference evaluations.
function solve(columns,target,lambda=0){
  const norms=columns.map(c=>Math.sqrt(dot(c,c))||1)
  const m=columns.map((a,i)=>[...columns.map((b,j)=>dot(a,b)/norms[i]/norms[j]+(i===j?lambda:0)),dot(a,target)/norms[i]])
  for(let i=0;i<m.length;i++){
    const pivot=m[i][i]
    if(!(pivot>1e-12))return null
    for(let k=i;k<=m.length;k++)m[i][k]/=pivot
    for(let j=0;j<m.length;j++)if(i!==j){
      const f=m[j][i]
      for(let k=i;k<=m.length;k++)m[j][k]-=f*m[i][k]
    }
  }
  return m.map((r,i)=>r.at(-1)/norms[i])
}

const identity=[[1,0,0],[0,1,0],[0,0,1]]
export function sitesOf(sample,pos){
  const ops=groups.find(g=>g.hm===sample.group).ops
  // Expand each asymmetric site separately to allow coincident Dy and Sr.
  return sample.sites.map(([s,...coords])=>{
    const p=coords.slice(0,3).map(t=>t==='pos'?pos:t)
    const atoms=cell(identity,[{s,p}],ops).atoms
    return {s,occ:coords[3]??1,points:atoms.map(a=>a.p)}
  })
}
// Imported cells contain expanded fractional coordinates. Only Friedel pairs
// are guaranteed to be equivalent. Keep the full complex structure factor.
function importedLines(sample,hi){
  const {base,sites,wave}=sample,dual=reciprocal(base)
  const qmax=2*Math.sin((hi+5)*rad/2)*1.03/wave
  const limits=base.map(v=>Math.floor(norm(v)*qmax+1e-9))
  const size=limits.reduce((n,v)=>n*(2*v+1),1)
  if(!Number.isFinite(size)||size>150000||size*sites.length>12000000)
    throw Error('反射数が多いため、セルを小さくするか解析角度の上限を下げてください。')
  const [H,K,L]=limits,lines=[]
  for(let h=0;h<=H;h++)for(let k=h?-K:0;k<=K;k++)for(let l=h||k?-L:1;l<=L;l++){
    const index=[h,k,l],q=norm(cart(dual,index))
    if(q>qmax)continue
    const terms=new Map()
    for(const [s,x,y,z,occ=1] of sites){
      if(!terms.has(s))terms.set(s,[s,0,0])
      const sum=terms.get(s),phase=2*Math.PI*scalar([x,y,z],index)
      sum[1]+=occ*Math.cos(phase)
      sum[2]+=occ*Math.sin(phase)
    }
    const sums=[...terms.values()].filter(([,x,y])=>Math.hypot(x,y)>1e-7)
    if(sums.length)lines.push({h,k,l,m:2,sums,q0:q})
  }
  return lines
}
function reflections(sample,hi){
  if(sample.base)return importedLines(sample,hi)
  const {initial,wave}=sample
  const qmax=2*Math.sin((hi+5)*rad/2)/wave
  const limits=['a','b','c'].map(k=>Math.floor((initial[k]??initial.a)*1.03*qmax))
  const out=[]
  // These three centrosymmetric Laue groups contain all sign changes.
  // Enumerate permutations explicitly, even for the cubic m-3 group.
  for(let h=0;h<=limits[0];h++)for(let k=0;k<=limits[1];k++)for(let l=0;l<=limits[2];l++){
    if(h+k+l)out.push({h,k,l,m:(h?2:1)*(k?2:1)*(l?2:1)})
  }
  return out
}
function structure(sample,refs,pos){
  if(sample.base)return refs
  const sites=sitesOf(sample,pos)
  return refs.map(({h,k,l,m})=>{
    const sums=sites.map(({s,points,occ})=>[s,occ*points.reduce((v,[x,y,z])=>v+Math.cos(2*Math.PI*(h*x+k*y+l*z)),0)])
    return {h,k,l,m,sums}
  }).filter(r=>r.sums.some(([,v])=>Math.abs(v)>1e-7))
}
const gauss=Math.sqrt(4*Math.LN2/Math.PI)
function pattern(s,p,x,lines,ratio){
  const profile=array(x.length), ticks=[]
  const {a,b=a,c=a,zero,U,V,W,eta,B}=p
  for(const {h,k,l,m,sums,q0} of lines){
    const q2=q0?(q0*s.initial.a/a)**2:(h/a)**2+(k/b)**2+(l/c)**2
    const t=q2/4, sin=Math.sqrt(t)*s.wave
    if(sin>=1)continue
    const center=2*Math.asin(sin)/rad+zero
    if(center>x.at(-1)+5||center<x[0]-6)continue
    const f=sums.reduce((v,[el,sf])=>v+sf*formFactor(el,t),0)
    const imaginary=q0?sums.reduce((v,[el,,im])=>v+im*formFactor(el,t),0):0
    const intensity=m*(f*f+imaginary*imaginary)*Math.exp(-2*B*t)
    if(intensity<1e-9)continue
    for(let j=0;j<=(ratio?1:0);j++){
      const sn=j?Math.sqrt(t)*1.54439:sin
      if(sn>=1)continue
      const angle=j?2*Math.asin(sn)/rad+zero:center
      const cs=Math.sqrt(1-sn*sn), tan=sn/cs
      const H=Math.sqrt(W+V*tan+U*tan*tan)
      if(!(H>=.02 && H<=2))return null
      // APS profiles were integrated with polarization correction (pyFAI header).
      const polarization=p.H?1:1+(1-2*sn*sn)**2
      const area=intensity*(j?ratio:1)*polarization/(sn*sn*cs)
      if(!j&&angle>=x[0]&&angle<=x.at(-1))ticks.push({h,k,l,angle,H,area,d:1/Math.sqrt(q2)})
      const span=Math.min(5,30*H)
      const stop=lower(x,angle+span)
      for(let i=lower(x,angle-span);i<stop;i++){
        const u2=4*((x[i]-angle)/H)**2
        profile[i]+=area/H*((1-eta)*gauss*Math.exp(-Math.LN2*u2)+eta*2/Math.PI/(1+u2))
      }
    }
  }
  return {profile,ticks}
}
function packTicks(ticks,group){
  const map=new Map()
  for(const r of ticks){
    const hkl=[r.h,r.k,r.l]
    if(['Pm-3m','Im-3m','Fm-3m'].includes(group))hkl.sort((a,b)=>b-a)
    // Ia-3 has cyclic permutations, not arbitrary swaps of h, k and l.
    const key=(group==='Ia-3'?[hkl,[r.k,r.l,r.h],[r.l,r.h,r.k]].sort(([a,b],[c,d])=>c-a||d-b)[0]:hkl).join(' ')
    if(!map.has(key))map.set(key,{...r,hkl:key});else map.get(key).area+=r.area
  }
  return [...map.values()].sort((a,b)=>a.angle-b.angle)
}
const limits={zero:[-.6,.6],eta:[0,1],B:[0,4],W:[.0004,1],V:[-1,1],U:[0,1]}
function bounds(s,k){
  const v=s.initial[k]
  if(k==='pos')return [v-.03,v+.03]
  if(k==='H'||k==='HAu')return [.02,.4]
  if(k==='W'&&s.base)return [.0004,4]
  return limits[k]??[v*.98,v*1.02]
}
const delta={zero:.0001,eta:.0001,B:.0001,pos:.00001,W:.000001,V:.000001,U:.000001}
// Profile the linear terms at every grid point, on the same data as the local fit.
// Sweep one group at a time to avoid a Cartesian product of all parameters.
function searchStart(s,params,free,initial,fit,progress){
  const axes=['a','b','c'].filter(k=>free.includes(k))
  const groups=[]
  if(axes.length>1)groups.push([axes,40])
  for(const k of [...axes,'aAu','zero','W','H','HAu','U','V','eta','B','pos']){
    if(free.includes(k))groups.push([[k],k==='zero'?24:axes.includes(k)||k==='aAu'?40:8])
  }
  const total=1+groups.reduce((n,[,steps])=>n+steps+1,0)
  let seed=params,best=initial,attempted=0,valid=0
  function consider(candidate){
    const trial=fit(candidate)
    if(trial){
      valid++
      if(!best||trial.ss<best.ss){best=trial;seed=candidate}
    }
    attempted++
    if(attempted===1||attempted%4===0||attempted===total)progress({stage:'grid',attempted,total})
  }
  const defaults={...params}
  for(const k of free)defaults[k]=s.initial[k]
  consider(defaults)
  for(const [keys,steps] of groups){
    const base=best?seed:defaults
    for(let i=0;i<=steps;i++){
      const candidate={...base}
      for(const k of keys){
        const [lo,hi]=bounds(s,k)
        // Widths span orders of magnitude. Include both bounds exactly.
        candidate[k]=i===steps?hi:['W','H','HAu'].includes(k)
          ?lo*(hi/lo)**(i/steps):lo+(hi-lo)*(i/steps)
      }
      consider(candidate)
    }
  }
  return {seed,best,attempted,valid}
}

// Local linearization of the profiled residual. Each derivative includes
// refitting background and scale. Do not regularize a singular covariance.
export function precision(jac,variance){
  const n=jac.length
  if(!n||!Number.isFinite(variance)||variance<=0)return null
  const norm=jac.map(v=>Math.sqrt(dot(v,v)))
  if(norm.some(v=>!v))return null
  const m=jac.map((a,i)=>[...jac.map((b,j)=>dot(a,b)/norm[i]/norm[j]),...jac.map((_,j)=>+(i===j))])
  for(let i=0;i<n;i++){
    const pivot=m[i][i]
    if(!(pivot>1e-9))return null
    for(let k=i;k<2*n;k++)m[i][k]/=pivot
    for(let j=0;j<n;j++)if(j!==i){
      const f=m[j][i]
      for(let k=i;k<2*n;k++)m[j][k]-=f*m[i][k]
    }
  }
  const sd=m.map((r,i)=>Math.sqrt(variance*r[i+n])/norm[i])
  const corr=m.map((r,i)=>r.slice(n).map((x,j)=>x/Math.sqrt(m[i][n+i]*m[j][n+j])))
  return {sd,corr}
}
export function refine({sample:s,data,low,high,degree,ratio,params,free,steps,weight,auto=false},progress=()=>{}){
  const {x:allX,y:allY}=data
  const au=s.calibrant
  if(au && (ratio!==0||weight!=='equal'))throw Error('APS の実測例は単色・等重みで解析してください。')
  if(!(low>=3&&high<=150&&high-low>=10&&low>=allX[0]-1e-6&&high<=allX.at(-1)+1e-6))
    throw Error('測定範囲内で 10° 以上の解析区間を指定してください。')
  if(!Number.isInteger(degree)||degree<0||degree>8||!Number.isInteger(steps)||steps<(auto?1:0)||steps>80||![0,.5].includes(ratio))
    throw Error('背景次数、反復回数、線源の設定を確認してください。')
  const first=lower(allX,low-1e-8),end=lower(allX,high+1e-8)
  const x=allX.slice(first,end), y=allY.slice(first,end),n=x.length
  if(n<100)throw Error('区間内に100点以上必要です。')
  const w=Float64Array.from(y,v=>weight==='equal'?1:1/Math.sqrt(Math.max(1,v)))
  const wy=w.map((v,i)=>y[i]*v)
  const bg=[w],z=Float64Array.from(x,t=>2*(t-x[0])/(x.at(-1)-x[0])-1)
  if(degree)bg.push(w.map((v,i)=>v*z[i]))
  for(let j=2;j<=degree;j++)bg.push(bg[j-1].map((v,i)=>2*z[i]*v-bg[j-2][i]))
  const refs=reflections(s,high)
  const auLines=au&&structure(au,reflections(au,high))
  // For the small angular span of the DAC scans use a constant width
  // for each phase. Zero offset and displacement factors stay fixed.
  const fixed=(p,a,H)=>({a,H,eta:p.eta,U:0,V:0,W:H*H,B:.4,zero:0})
  let cachedPos,cachedLines
  function fit(p){
    if(!cachedLines||p.pos!==cachedPos){
      cachedLines=structure(s,refs,p.pos)
      cachedPos=p.pos
    }
    const model=pattern(s,au?fixed(p,p.a,p.H):p,x,cachedLines,ratio)
    if(!model||!model.ticks.length)return null
    const columns=[...bg]
    const gold=au&&pattern(au,fixed(p,p.aAu,p.HAu),x,auLines,0)
    if(au){
      if(!gold?.ticks.length)return null
      columns.push(gold.profile.map((v,i)=>v*w[i]))
    }
    columns.push(model.profile.map((v,i)=>v*w[i]))
    const coeff=solve(columns,wy)
    if(!coeff||!(coeff.at(-1)>0)||(au&&!(coeff.at(-2)>0)))return null
    const error=wy.slice()
    for(let j=0;j<columns.length;j++)for(let i=0;i<n;i++)error[i]-=coeff[j]*columns[j][i]
    return {error,ss:dot(error,error),coeff,ticks:model.ticks,gold}
  }
  for(const k of Object.keys(s.initial)){
    const [min,max]=bounds(s,k)
    if(!Number.isFinite(params[k])||params[k]<min||params[k]>max)throw Error(k+' の入力範囲は '+(+min.toFixed(6))+' 〜 '+(+max.toFixed(6))+' です。')
  }
  const initial=fit(params)
  const total=dot(wy,wy)
  const run=(seed,start,stage)=>optimize(s,free,steps,seed,start,fit,total,
    update=>progress({...update,stage}))
  const standard=initial&&run(params,initial,'standard')
  let selected=standard,search
  if(auto&&free.length){
    const {seed,best,attempted,valid}=searchStart(s,params,free,initial,fit,progress)
    if(best){
      const alternative=best===initial?standard:run(seed,best,'alternative')
      if(!standard||alternative.best.ss<standard.best.ss)selected=alternative
      search={method:'coordinate-grid',attempted,valid,seed,
        standardRwp:standard?.history.at(-1)??null,alternativeRwp:alternative.history.at(-1),
        selected:selected===standard?'standard':'alternative'}
    }
  }
  if(!selected)throw Error('半値幅が 0.02〜2° を外れたか、正のスケールを求められません。解析範囲と初期値を見直してください。')
  const {p,best,history,status}=selected
  const diff=Array.from(best.error,(v,i)=>v/w[i])
  const calc=y.map((v,i)=>v-diff[i])
  const background=y.map((_,i)=>bg.reduce((v,c,j)=>v+c[i]*best.coeff[j],0)/w[i])
  const rp=100*diff.reduce((v,t)=>v+Math.abs(t),0)/y.reduce((v,t)=>v+Math.abs(t),0)
  const atLimit=free.filter(k=>bounds(s,k).some(v=>Math.abs(p[k]-v)<1e-9))
  let ticks=packTicks(best.ticks,s.group)
  let calibrant
  if(au){
    calibrant=Array.from(best.gold.profile,v=>v*best.coeff.at(-2))
    const scaleTicks=(list,phase,scale)=>list.map(t=>({...t,phase,area:t.area*scale}))
    ticks=[...scaleTicks(ticks,s.name,best.coeff.at(-1)),
      ...scaleTicks(packTicks(best.gold.ticks,au.group),'Au',best.coeff.at(-2))].sort((a,b)=>a.angle-b.angle)
  }
  const dof=n-free.length-best.coeff.length
  let uncertainty=null
  if(free.length&&dof>0&&!atLimit.length){
    const jac=free.map(k=>{
      const d=delta[k]??.000005,[lo,hi]=bounds(s,k)
      const a=p[k]-d>=lo?fit({...p,[k]:p[k]-d}):null
      const b=p[k]+d<=hi?fit({...p,[k]:p[k]+d}):null
      if(!a&&!b)return array(n)
      return (a||best).error.map((v,i)=>(v-(b||best).error[i])/(a&&b?2*d:d))
    })
    const stats=precision(jac,best.ss/dof)
    if(stats)uncertainty={...stats,keys:free,dof}
  }
  return {x,y,calc,diff,background,calibrant,history,p,atLimit,status,rp,coeff:best.coeff,ticks,search,uncertainty,refined:free.length}
}

function optimize(s,free,steps,p,best,fit,total,progress){
  const n=best.error.length
  const rwp=()=>100*Math.sqrt(best.ss/total)
  const history=[rwp()]
  let lambda=.01, status=free.length&&steps?'反復上限':'線形項のみ'
  for(let iteration=0;iteration<steps&&free.length;iteration++){
    const jac=free.map(k=>{
      let d=delta[k]??.000005
      if(p[k]+d>bounds(s,k)[1])d=-d
      let trial=fit({...p,[k]:p[k]+d})
      if(!trial){d=-d;trial=fit({...p,[k]:p[k]+d})}
      return trial?best.error.map((v,i)=>(v-trial.error[i])/d):array(n)
    })
    const previous=best.ss
    for(let attempt=0;attempt<10;attempt++){
      const change=solve(jac,best.error,lambda)
      if(!change)break
      const next={...p}
      free.forEach((k,j)=>{
        const [min,max]=bounds(s,k)
        next[k]=Math.max(min,Math.min(max,p[k]+change[j]))
      })
      const trial=fit(next)
      if(trial&&trial.ss<best.ss){
        best=trial;p=next;lambda=Math.max(1e-8,lambda/3)
        break
      }
      lambda*=5
    }
    if(best.ss===previous){status='改善停止';break}
    history.push(rwp())
    progress({iteration:iteration+1,rwp:rwp()})
    if(previous-best.ss<1e-7*previous){status='残差変化が微小';break}
  }
  return {p,best,history,status}
}
