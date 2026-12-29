import {number,positive} from './analysis.mjs'
export function kinetics(v){
 const iso=v.iso,raw=v.data.trim().split(/\r?\n/).filter(s=>s.trim())
 if(raw.length>5001)throw Error('5,000行以内にしてください。')
 const points=[]
 let skipped=0,early=false,highest=0
 for(const [i,line] of raw.entries()){
  const parts=line.trim().split(/\s*[,;\t]\s*|[ \u3000]+/).map(x=>x.replace(/^"(.*)"$/,'$1'))
  if(parts.length!==2)throw Error((i+1)+'行目を2列にしてください。')
  if(!i&&parts.every(x=>/[a-zA-Zぁ-龥β]/.test(x)&&!Number.isFinite(Number(x))))continue
  const a=(iso?number:positive)(parts[0],(i+1)+'行目の'+(iso?'時間':'昇温速度'))
  const b=number(parts[1],(i+1)+'行目の第2列')
  if(iso){
   const f=b/(v.percent?100:1)
   if(a<0)throw Error('時間は0以上にしてください。')
   highest=Math.max(highest,b)
   if(f<0||f>1)throw Error('結晶化率の単位と範囲を確認してください。')
   // ln t is undefined at t = 0. Curves with initial nuclei start above 0%.
   if(a===0&&f>0)early=true
   if(a===0||f===0||f===1){skipped++;continue}
   points.push([Math.log(a),Math.log(-Math.log1p(-f)),a,b])
  }else{
   const T=positive(b+(v.celsius?273.15:0),'絶対温度')
   points.push([1000/T,Math.log(a)-2*Math.log(T),a,b])
  }
 }
 if(points.length+skipped>5000)throw Error('5,000行以内にしてください。')
 const available=points.length
 if(v.lo!==''&&v.lo!=null||v.hi!==''&&v.hi!=null){
  const lo=v.lo===''||v.lo==null?-Infinity:+v.lo,hi=v.hi===''||v.hi==null?Infinity:+v.hi
  if(!(lo<hi))throw Error('回帰範囲の下限と上限を確認してください。')
  for(let i=points.length-1;i>=0;i--)if(points[i][2]<lo||points[i][2]>hi)points.splice(i,1)
 }
 const n=points.length
 if(n<3||new Set(points.map(p=>p[2])).size<3)throw Error('異なる'+(iso?'時間で0%と100%を除いた':'昇温速度で')+'3点以上を入力してください。')
 const avg=j=>points.reduce((s,p)=>s+p[j],0)/n
 const x=avg(0),y=avg(1)
 const sum=f=>points.reduce((s,[u,w])=>s+f(u,w),0)
 const xx=sum(u=>(u-x)**2),yy=sum((u,w)=>(w-y)**2)
 if(!(xx>0&&yy>0))throw Error('横軸と縦軸の両方に変化が必要です。')
 const slope=sum((u,w)=>(u-x)*(w-y))/xx,b=y-slope*x
 if(iso?slope<=0:slope>=0)throw Error(iso?'結晶化率の増加を確認してください。':'傾きが負になりません。同じ反応のピークを選んでください。')
 const fit=u=>b+slope*u
 const ss=sum((u,w)=>(w-fit(u))**2)
 const se=Math.sqrt(ss/(n-2)/xx)
 // Two-sided Student t 95%, tabulated for small samples.
 const df=n-2
 const t=[0,12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.16,2.145,2.131,2.12,2.11,2.101,2.093,2.086,2.08,2.074,2.069,2.064,2.06,2.056,2.052,2.048,2.045,2.042][df]??1.959964+2.37227/df+2.8225/df**2
 const interval=[slope-t*se,slope+t*se].map(x=>iso?x:-8.314462618*x).sort((a,b)=>a-b)
 const residuals=points.map(([u,v])=>[u,v-fit(u)]).sort((a,b)=>a[0]-b[0])
 const k=Math.exp(b/slope),unit=v.minutes?'min':'s'
 const rows=iso?[['Avrami 指数 n',slope,''],['速度定数 k',k,unit+'⁻¹'],['半結晶化時間',Math.log(2)**(1/slope)/k,unit],['n の標準誤差',se,'']]:
 [['見かけの活性化エネルギー',-slope*8.314462618,'kJ/mol'],['標準誤差',se*8.314462618,'kJ/mol']]
 rows.push(['決定係数 R²',1-ss/yy,''],['傾き',slope,''],['切片',b,''],['回帰に使用',n,'点'])
 const bounds=j=>[Math.min(...points.map(p=>p[j])),Math.max(...points.map(p=>p[j]))]
 const [lo,hi]=bounds(0),[a,z]=bounds(1),bottom=Math.min(a,fit(lo),fit(hi)),top=Math.max(z,fit(lo),fit(hi))
 // 0.04–0.92 read as percent gives a plausible fit with a wrong rate constant.
 const suspect=iso&&v.percent&&highest<=1
 return {rows,suspect,interval,residuals,available,points,fit,skipped,early,lo,hi,bottom,top,X:q=>83+397*(q-lo)/(hi-lo),Y:q=>241-212*(q-bottom)/(top-bottom)}
}
