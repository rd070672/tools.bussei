import {norm,supercell} from '../../../../src/public/tools/crystal/cell.mjs'

export function countFor(model,repeats){
 if(!model.base)throw Error('スーパーセルには周期セルの格子ベクトルが必要です。')
 if(repeats.length!==3||repeats.some(x=>!Number.isInteger(x)||x<1||x>20))
  throw Error('各軸に 1～20 の整数を指定してください。')
 const n=repeats.reduce((v,x)=>v*x,model.atoms.length)
 if(n>12000)throw Error('12,000 原子を超えます。倍率を小さくしてください。')
 return n
}

// Exact target only. Among equally large cells, prefer similar vector lengths.
export function factorsFor(model,target){
 const unit=model.atoms.length
 if(!Number.isInteger(target)||target<unit||target>12000||target%unit)
  throw Error(unit+' の整数倍で、12,000 以下の原子数を指定してください。')
 const lengths=model.base.map(norm)
 let best,ratio=Infinity
 for(let a=1;a<=20;a++)for(let b=1;b<=20;b++){
  const c=target/(unit*a*b)
  if(!Number.isInteger(c)||c<1||c>20)continue
  const ns=[a,b,c],size=ns.map((n,i)=>lengths[i]*n)
  const aspect=Math.max(...size)/Math.min(...size)
  if(aspect<ratio){best=ns;ratio=aspect}
 }
 if(!best)throw Error('各軸 1～20 倍の組み合わせで作れる原子数を指定してください。')
 return best
}

export function repeatModel(model,repeats){
 countFor(model,repeats)
 const {base,atoms}=supercell(model,repeats)
 return {base,atoms}
}
