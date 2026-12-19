import { norm, cart, dot, reciprocal } from './cell.mjs'
import coefficients from './waasmaier.json' with {type:'json'}

// Waasmaier & Kirfel, neutral atoms, XrayDB 4.6.2. Argument = (sin θ/λ)².
export function formFactor(s,t) {
  const [offset,a,b]=coefficients[s]
  return a.reduce((sum,v,i)=>sum+v*Math.exp(-b[i]*t),offset)
}

const rad=Math.PI/180
export function powder({base,atoms},{wave,low,high,width}) {
  if(!(wave>=0.2 && wave<=5 && low>=1 && high<=175 && high-low>=1 && width>=.02 && width<=3))
    throw Error('波長は 0.2〜5 Å、2θ は 1〜175°（幅 1° 以上）、半値全幅は 0.02〜3° です。')
  const groups=new Map()
  for(const a of atoms) {
    if (!coefficients[a.s])throw Error(a.s+' の散乱因子がありません。対応範囲は H〜Cf です。')
    if(!groups.has(a.s))groups.set(a.s,[])
    groups.get(a.s).push(a)
  }
  const reciprocalBase=reciprocal(base)
  const q=t=>2*Math.sin(t*rad/2)/wave
  const min=q(low),max=q(high)
  // |h_i| = |g·a_i| ≤ |g| |a_i|, also valid for oblique cells.
  const limits=base.map(v=>Math.floor(norm(v)*max+1e-9))
  const box=limits.reduce((n,k)=>n*(2*k+1),1)
  if(box>500000 || box*atoms.length>45000000)
    throw Error('計算量が大きいため、原始胞に切り替えるか、2θ の上限またはセルの大きさを下げてください。')
  const [H,K,L]=limits
  const peaks=[]
  // One Friedel mate per pair. Double both integrated intensity and count.
  for(let h=0;h<=H;h++)for(let k=h?-K:0;k<=K;k++)for(let l=h||k?-L:1;l<=L;l++){
    const hkl=[h,k,l],g=norm(cart(reciprocalBase,hkl))
    if(g<min-1e-10||g>max+1e-10)continue
    let real=0,imag=0
    for(const [s,positions] of groups){
      const f=formFactor(s,g*g/4)
      for(const {p,occ=1} of positions){
        const phase=2*Math.PI*dot(p,hkl)
        real+=occ*f*Math.cos(phase)
        imag+=occ*f*Math.sin(phase)
      }
    }
    const sq=real**2+imag**2
    if(sq<1e-16*atoms.length**2)continue
    const theta=Math.asin(wave*g/2), angle=2*theta/rad
    const lp=(1+Math.cos(2*theta)**2)/(Math.sin(theta)**2*Math.cos(theta))
    peaks.push({angle,hkl,d:1/g,intensity:2*sq*lp})
  }
  peaks.sort((a,b)=>a.angle-b.angle)
  const lines=[]
  for(const p of peaks){
    const last=lines.at(-1)
    if(!last || p.angle-last.angle>1e-5)lines.push({...p,count:2})
    else{
      last.intensity+=p.intensity
      last.count+=2
      // Prefer a conventional positive representative when the line is degenerate.
      const [h,k,l]=p.hkl, [a,b,c]=last.hkl
      if(p.hkl.every(v=>v>=0) && (last.hkl.some(v=>v<0)||h>a||h===a&&(k>b||k===b&&l>c)))last.hkl=p.hkl
    }
  }
  const strongest=lines.reduce((s,p)=>Math.max(s,p.intensity),0)
  if(!strongest)throw Error('指定範囲に反射がありません。角度や波長を変更してください。')
  const step=(high-low)/Math.ceil((high-low)/Math.min(width/6,.02))
  const curve=new Float64Array(Math.round((high-low)/step)+1)
  for(const p of lines){
    p.intensity*=100/strongest
    const center=(p.angle-low)/step, span=3*width/step
    for(let i=Math.max(0,Math.floor(center-span));i<=Math.min(curve.length-1,center+span);i++)
      curve[i]+=p.intensity*Math.exp(-4*Math.LN2*((i-center)*step/width)**2)
  }
  const scale=curve.reduce((a,b)=>Math.max(a,b),0)
  return {low,high,wave,width,lines,step,curve:curve.map(x=>100*x/scale)}
}
