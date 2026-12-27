import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'

export function parseFormula(text,z=1){
  if(!Number.isInteger(z)||z<1||z>20)throw Error('式数 Z は 1～20 の整数で指定してください。')
  const s=text.trim().replace(/[₀-₉]/g,x=>String(x.charCodeAt(0)-8320))
  if(!s||s.length>100||/[^A-Za-z0-9()]/.test(s))throw Error('元素記号と整数で化学式を入力してください。')
  let i=0
  function group(depth){
    const list=[]
    while(i<s.length&&s[i]!==')'){
      let block
      if(s[i]==='('){
        if(depth>=5)throw Error('括弧が多すぎます。')
        i++
        block=group(depth+1)
        if(s[i++]!==')'||!block.length)throw Error('化学式の括弧を確認してください。')
      }else{
        const el=s.slice(i).match(/^[A-Z][a-z]?/)?.[0]
        const id=symbols.indexOf(el)+1
        if(!id||id>99)throw Error('元素記号の大文字・小文字と対応範囲（H～Es）を確認してください。')
        i+=el.length
        block=[id]
      }
      const digits=s.slice(i).match(/^\d+/)?.[0]??''
      if(digits.startsWith('0'))throw Error('原子数には正の整数を使ってください。')
      i+=digits.length
      const mult=Number(digits||1)
      if(list.length+block.length*mult>20)throw Error('セル内の総原子数は 20 以下にしてください。')
      for(let j=0;j<mult;j++)list.push(...block)
    }
    return list
  }
  const atom=group(0)
  if(i!==s.length||!atom.length)throw Error('化学式の括弧を確認してください。')
  if(atom.length*z>20)throw Error('セル内の総原子数は 20 以下にしてください。')
  // Group equivalent sites by element, preserving first appearance.
  const result=[...new Set(atom)].flatMap(id=>Array(atom.filter(x=>x===id).length*z).fill(id))
  return {atom:result,formula:s}
}

// Only property searches interpret a standalone X. Xe remains xenon.
export const hasSubstitution=text=>/X(?![a-z])/.test(text)
export function substitutions(text,z,pool){
  if(!hasSubstitution(text))throw Error('置換する元素を X で指定してください。')
  const fixed=new Set(text.match(/[A-Z][a-z]?/g))
  const plans=[]
  for(const id of new Set(pool)){
    const symbol=symbols[id-1]
    if(fixed.has(symbol))continue
    const plan=parseFormula(text.replace(/X(?![a-z])/g,symbol),z)
    if(plan.atom.some(k=>!pool.includes(k)))throw Error('物性モデルの学習対象外の元素が含まれます。化学式モードをお使いください。')
    plans.push({...plan,z})
  }
  if(!plans.length)throw Error('置換できる元素がありません。')
  return plans
}

export const properties=[
  {label:'バンドギャップ',unit:'eV',value:2,tolerance:.3,step:.1,precision:2},
  {label:'磁気モーメント密度の絶対値',unit:'μB/Å³',value:.08,tolerance:.02,step:.005,precision:4},
  {label:'体積弾性率',unit:'GPa',value:150,tolerance:20,step:5,precision:1},
  {label:'密度',unit:'g/cm³',value:5,tolerance:.5,step:.1,precision:2}
]
export const searchProperties=[...properties,
  {label:'形成エネルギー',unit:'eV/atom',tolerance:.1,precision:3},
  {label:'凸包からの距離',unit:'meV/atom',tolerance:20,precision:1},
  {label:'せん断弾性率',unit:'GPa',tolerance:10,precision:2},
  {label:'ヤング率',unit:'GPa',tolerance:25,precision:2},
  {label:'ポアソン比',unit:'',tolerance:.05,precision:4}
]
export function newTargets(){
  return searchProperties.map(({value,tolerance},key)=>({value,tolerance,key,enabled:key===0,mode:key<4?'center':'bounds',lower:'',upper:''}))
}
const nonnegative=x=>Number.isFinite(x)&&x>=0
export function validTarget(t){
  if(!Number.isInteger(t?.key)||!searchProperties[t.key])return false
  if(t.mode==='bounds'){
    const valid=t.key===4?Number.isFinite:t.key===8?x=>Number.isFinite(x)&&x>=-1&&x<=.5:nonnegative
    return (t.lower!==null||t.upper!==null)&&
      (t.lower===null||valid(t.lower))&&(t.upper===null||valid(t.upper))&&
      (t.lower===null||t.upper===null||t.lower<=t.upper)&&Number.isFinite(t.scale)&&t.scale>0
  }
  return t.key<properties.length&&t.mode==null&&nonnegative(t.value)&&Number.isFinite(t.tolerance)&&t.tolerance>0
}

export function validateTargets(rows,optional=false){
  const active=[]
  for(const row of rows){
    if(!row.enabled)continue
    const {key,value,tolerance}=row
    if(row.mode==='bounds'){
      const lower=row.lower===''?null:row.lower
      const upper=row.upper===''?null:row.upper
      if(lower==null&&upper==null)continue
      // Use the property's default tolerance only to normalize violations across units.
      const t={key,mode:'bounds',lower,upper,scale:searchProperties[key].tolerance}
      if(!validTarget(t))throw Error([searchProperties[key].label,key===8?'ポアソン比は −1～0.5 とし、下限が上限を超えないようにしてください。':key===4?'上下限を数値で入力し、下限が上限を超えないようにしてください。':'下限・上限は 0 以上とし、下限が上限を超えないようにしてください。'].join(' — '))
      active.push(t)
    }else{
      const t={key,value,tolerance}
      if(!validTarget(t))throw Error('目標値は 0 以上、許容幅は正の数にしてください。')
      active.push(t)
    }
  }
  if(!active.length&&!optional)throw Error('物性を選び、目標値と許容幅、または下限・上限のいずれかを入力してください。')
  return active
}

export function targetLabel(t){
  if(t.mode!=='bounds')return t.value+' ± '+t.tolerance
  if(t.lower==null)return '≤ '+t.upper
  if(t.upper==null)return '≥ '+t.lower
  return t.lower+' ≤ x ≤ '+t.upper
}
