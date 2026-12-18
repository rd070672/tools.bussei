import { number, positive } from './analysis.mjs'

export function resonance({geometry,meff,byFrequency,field,frequency,gamma}) {
  const g=positive(gamma,'|γ|/2π'), m=number(meff,'有効磁化')
  let b,f
  if (byFrequency) {
    f=positive(frequency,'周波数')
    const r=f/g
    const h=Math.hypot(m,2*r)
    // 正の有効磁化で低周波のときは差の桁落ちを避ける。
    b=geometry==='in' ? (m>0 ? 2*r*r/(h+m) : (h-m)/2) : r+m
    if (b<0) throw Error('この周波数は垂直飽和の正磁場側の範囲外です。')
  } else {
    b=number(field,'磁場',0)/1000
    if (geometry==='in' ? b<=0||b+m<=0 : b<=m)
      throw Error('飽和状態で共鳴できるように磁場を大きくしてください。')
    f=g*(geometry==='in'? Math.sqrt(b*(b+m)) : b-m)
  }
  const pair=[['共鳴磁場 μ₀Hᵣ',b*1000,'mT'],['共鳴周波数',f,'GHz']]
  return {rows:byFrequency ? pair : pair.reverse()}
}

export function damping({data,shape,unit,gamma}) {
  const g=positive(gamma,'|γ|/2π')
  const factor=({pp:Math.sqrt(3),half:2,full:1})[shape]*(unit==='Oe'?0.1:1)
  const lines=data.trim().split(/\r?\n/)
  if (lines.length<2 || lines.length>2000) throw Error('2〜2,000 行のデータを入力してください。')
  const points=lines.map((line,i)=>{
    const parts=line.trim().split(/\s*,\s*|\s+/)
    const msg=(i+1)+' 行目'
    if (parts.length!==2) throw Error(msg+'を周波数と線幅の2列にしてください。')
    return [positive(parts[0],msg+'の周波数'),positive(parts[1],msg+'の線幅')*factor]
  }).sort((a,b)=>a[0]-b[0])
  const n=points.length, sum=fn=>points.reduce((s,[x,y])=>s+fn(x,y),0)
  const mx=sum(x=>x)/n,my=sum((x,y)=>y)/n
  const xx=sum(x=>(x-mx)**2), yy=sum((x,y)=>(y-my)**2)
  if (!(points[0][0]<points[n-1][0])) throw Error('異なる周波数を2点以上入力してください。')
  const slope=sum((x,y)=>(x-mx)*(y-my))/xx, offset=my-slope*mx
  const residual=sum((x,y)=>(y-offset-slope*x)**2)
  const alpha=slope*g/2000
  const fit=x=>offset+slope*x
  const frequencies=new Set(points.map(([x])=>x)).size
  const rows=[['有効ダンピング定数 α',alpha],['不均一線幅 W₀（半値全幅）',offset,'mT'],['傾き',slope,'mT/GHz'],
    ['決定係数 R²',frequencies<3?'判定保留':points.every(p=>p[1]===points[0][1])?'定義なし':1-residual/yy],['測定点数',n,'点']]
  if(frequencies>2) rows.push(['α の標準誤差',g/2000*Math.sqrt(residual/(n-2)/xx)])
  return {rows,points,fit,alpha,offset,frequencies}
}
