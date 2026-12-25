import { norm, cart, dot, reciprocal } from './cell.mjs'
import coefficients from './waasmaier.json' with {type:'json'}

// Waasmaier & Kirfel, neutral atoms, XrayDB 4.6.2. Argument = (sin θ/λ)².
export function formFactor(s,t) {
  const [offset,a,b]=coefficients[s]
  return a.reduce((sum,v,i)=>sum+v*Math.exp(-b[i]*t),offset)
}

const rad=Math.PI/180
export function powder({base,atoms},{wave,low,high,width,size=0,strain=0}) {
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
  if(!(size===0||size>=2&&size<=1e6)||!(strain>=0&&strain<=2))throw Error('結晶子径は 0 または 2～1000000 nm、ひずみは 0～2 % です。')
  // Independent Gaussian contributions (FWHM). Include off-screen tails.
  const breadth=t=>Math.hypot(width,size ? .9*wave/(10*size*Math.cos(t)*rad):0,4*strain/100*Math.tan(t)/rad)
  const pad=3*(size||strain?Math.min(10,breadth(87.5*rad)):width)
  const min=q(Math.max(.01,low-pad)),max=q(Math.min(175,high+pad))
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
    const fwhm=breadth(theta)
    if(angle<low-3*Math.min(10,fwhm)||angle>high+3*Math.min(10,fwhm))continue
    if(fwhm>10)throw Error('半値幅が 10° を超えます。ひずみ・結晶子径・角度を見直してください。')
    peaks.push({angle,hkl,d:1/g,fwhm,intensity:2*sq*lp})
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
  const visible=lines.filter(p=>p.angle>=low-1e-8&&p.angle<=high+1e-8)
  const strongest=(visible.length?visible:lines).reduce((s,p)=>Math.max(s,p.intensity),0)
  if(!strongest)throw Error('指定範囲に反射がありません。角度や波長を変更してください。')
  const step=(high-low)/Math.ceil((high-low)/Math.min(width/6,.02))
  const curve=new Float64Array(Math.round((high-low)/step)+1)
  for(const p of lines){
    p.intensity*=100/strongest
    const center=(p.angle-low)/step, span=3*p.fwhm/step
    for(let i=Math.max(0,Math.floor(center-span));i<=Math.min(curve.length-1,center+span);i++)
      curve[i]+=p.intensity*width/p.fwhm*Math.exp(-4*Math.LN2*((i-center)*step/p.fwhm)**2)
  }
  const scale=curve.reduce((a,b)=>Math.max(a,b),0)
  return {low,high,wave,width,lines:visible,step,curve:curve.map(x=>scale?100*x/scale:0)}
}
