import {random,sites} from './grid.mjs'
import {spin,alloy,summarize} from './thermal.mjs'
import {grains} from './grains.mjs'
import {kinetic} from './kinetic.mjs'
import {percolation} from './perc.mjs'
import {mc,mcControls,mcField,mcOptions,thermal,vector} from './models.mjs'

const solvers={spin,alloy,grain:grains,kinetic,perc:percolation}
export function checkMC(p){
 if(!Object.hasOwn(mc,p.mode)||!Object.hasOwn(mc[p.mode][1],p.model))throw Error('Invalid model')
 for(const k of mcControls(p).flat()){
  const [label,lo,hi,step]=mcField(p,k),v=p[k]
  if(mcOptions[k]?(!Object.hasOwn(mcOptions[k],v)||Array.isArray(lo)&&!lo.includes(v)):!Number.isFinite(v)||v<lo||v>hi||step===1&&!Number.isInteger(v))
   throw Error(label+(hi?' ('+lo+' – '+hi+')':''))
 }
 if(p.mode==='grain'&&p.model==='recryst'&&p.nuclei>=p.n*p.h)throw Error('再結晶核数を格子点数未満にしてください。')
 if(sites(p)>65536)throw Error('格子点は合計65,536点までです。')
 if(p.lattice==='honey'&&(p.n%2||p.h%2))throw Error('蜂の巣格子は縦・横とも偶数にしてください。')
 if(p.model==='ternary'&&p.b+p.cc>=100)throw Error('B と C の合計を100%未満にしてください。')
 if(p.method==='wolff'&&(p.model!=='ferro'||p.field||p.lattice==='square'&&p.j2||p.j<=0))throw Error('Wolff 法はゼロ磁場、J₁ > 0、J₂ = 0 の強磁性 Ising に使用します。')
 if(p.mode==='grain'&&p.grains>p.n*p.h)throw Error('初期粒数が格子点数を超えています。')
 if(p.mode==='kinetic'&&mcControls(p)[0].includes('atoms')&&p.atoms>=p.n*p.h)throw Error('粒子数を格子点数より少なくしてください。')
 if(p.imported&&p.imported.length!==p.n*p.h)throw Error('読み込んだ配列と格子サイズが一致しません。')
}
export function correlation(p,frame){
 const {n,h}=p,a=frame.data,spin=p.mode==='spin',N=a.length
 const b=Float64Array.from(a,x=>spin?x:Number(x===1))
 if(!spin){
  const avg=b.reduce((s,v)=>s+v,0)/N
  for(let i=0;i<N;i++)b[i]-=avg
 }
 const corr=[]
 for(let r=0;r<n;r++){
  let sum=0,num=0
  for(let i=0;i<N;i++){
   const x=i%n
   if(x+r>=n&&p.bc==='open')continue
   const j=i-x+(x+r)%n
   sum+=b[i]*b[j]+(frame.x?frame.x[i]*frame.x[j]+frame.y[i]*frame.y[j]:0)
   num++
  }
  corr.push(sum/num)
 }
 const structure=[]
 for(let k=0;k<=n/2;k++){
  let sum=0
  for(let i=0;i<n;i++)sum+=corr[i]*Math.cos(2*Math.PI*k*i/n)*(p.bc==='open'&&i?2*(1-i/n):1)
  structure.push([k/n,sum])
 }
 return {corr:corr.slice(0,Math.floor(n/2)+1).map((v,i)=>[i,v]),structure}
}
export function monteCarlo(p,checkpoint){
 checkMC(p)
 const rng=random(p.seed),N=sites(p),start=checkpoint?.step||0
 const model=solvers[p.mode](p,rng,checkpoint?.state)
 if(checkpoint)rng.restore(checkpoint.rng)
 const ramp=thermal(p)&&p.schedule==='ramp',burn=Math.floor(p.steps*p.warm/100)
 const samples=[],stride=Math.ceil(p.steps/80),measure=Math.ceil(p.steps/3000)
 let step=start,accepted=0,block=0,T=p.temp
 function frame(observed){
  return {step,stats:{...(observed??model.observe()),...(thermal(p)||p.mode==='grain'?{accept:block?accepted/block:0}:{}),...(thermal(p)?{T}:{})},...model.snapshot()}
 }
 function advance(){
  let observed
  const batch=p.mode==='perc'&&step===start?1:stride
  for(let i=0;i<batch&&step<start+p.steps;i++){
   step++
   T=ramp?p.temp+(p.end-p.temp)*(step-start)/p.steps:p.temp
   const v=model.step(T);accepted+=v;block++
   if(thermal(p)&&!ramp&&step-start>burn&&(step-start)%measure===0){
    observed=model.observe()
    samples.push({...observed,accept:v})
   }else observed=null
  }
  const f=frame(observed);accepted=0;block=0
  return f
 }
 function finish(last){
  const metrics=samples.length?summarize(p,samples,N):last.stats
  const warnings=[]
  if(samples.length&&!metrics.err)warnings.push('測定量に変動がありません。統計誤差を判断するには初期状態やシードを変えて比較してください。')
  if(samples.length&&metrics.ess<50)warnings.push('有効サンプル数が50未満です。計算を延長し、別のシードでも比較してください。')
  if(samples.length&&p.mode==='alloy'&&(!metrics.fraction||metrics.fraction===1))warnings.push('単一成分では短範囲規則度を評価できません。')
  if(p.mode==='perc'&&last.stats.residual>1e-6)warnings.push('抵抗網の反復が未収束です。')
  if(!Object.values(metrics).every(Number.isFinite))throw Error('Non-finite result')
  return {metrics,warnings,measure,...model.extra?.(),...(thermal(p)?correlation(p,last):{}),checkpoint:{step,rng:rng.state(),state:model.save()}}
 }
 return {frame,advance,finish,done:()=>step>=start+p.steps}
}
export function computeMC(p,progress=()=>{},checkpoint=null,brief=false){
 const engine=monteCarlo(p,checkpoint),frames=brief||p.mode==='perc'?[]:[engine.frame()]
 let last
 while(!engine.done()){
  last=engine.advance()
  if(!brief)frames.push(last)
  progress((last.step-(checkpoint?.step||0))/p.steps,last)
 }
 return {...engine.finish(last),frames}
}
export function readNpy(buffer,resize=false){
 const bytes=new Uint8Array(buffer)
 const bad=()=>{throw Error('2 次元の int32 NPY（C 順、リトルエンディアン）を選んでください。')}
 if(bytes[0]!==147||String.fromCharCode(...bytes.slice(1,6))!=='NUMPY'||bytes[6]!==1)bad()
 const off=10+bytes[8]+256*bytes[9],head=new TextDecoder().decode(bytes.slice(10,off))
 const shape=head.match(/'shape':\s*\((\d+),\s*(\d+),?\)/)
 if(!shape||!/'descr':\s*'<i4'/.test(head)||!/'fortran_order':\s*False/.test(head)||off%4)bad()
 const height=+shape[1],width=+shape[2]
 if(height<8||width<8||height>2048||width>2048||off+width*height*4!==bytes.length)bad()
 const ratio=Math.min(1,192/Math.max(height,width))
 const h=Math.round(height*ratio),n=Math.round(width*ratio)
 if(h<8||n<8)throw Error('縮小後の短辺が 8 格子未満です。縦横比を調整してください。')
 if(ratio<1&&!resize)throw Object.assign(Error(width+' × '+height+' を '+n+' × '+h+' に縮小できます。最近傍法では小さな粒や粒界が消える場合があります。'),{resize:true})
 const raw=new Int32Array(buffer,off)
 const labels=new Map(),imported=Array.from({length:n*h},(_,i)=>{
  const x=Math.floor((i%n+.5)*width/n),y=Math.floor((Math.floor(i/n)+.5)*height/h)
  const v=raw[x+y*width]
  if(v<=0)return -1
  if(!labels.has(v))labels.set(v,labels.size+1)
  return labels.get(v)
 })
 if(labels.size<2||labels.size>1500)throw Error('正の粒番号が 2 ～ 1,500 種類の配列を指定してください。')
 return {n,h,imported,grains:labels.size}
}
