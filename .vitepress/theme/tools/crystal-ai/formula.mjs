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

export const properties=[
  {label:'バンドギャップ',unit:'eV',value:2,tolerance:.3,step:.1,precision:2},
  {label:'磁気モーメント密度の絶対値',unit:'μB/Å³',value:.08,tolerance:.02,step:.005,precision:4},
  {label:'体積弾性率',unit:'GPa',value:150,tolerance:20,step:5,precision:1},
  {label:'密度',unit:'g/cm³',value:5,tolerance:.5,step:.1,precision:2}
]
export function newTargets(){
  return properties.map(({value,tolerance},key)=>({value,tolerance,key,enabled:key===0}))
}
export function validateTargets(rows){
  const active=rows.filter(x=>x.enabled).map(({key,value,tolerance})=>({key,value,tolerance}))
  if(!active.length)throw Error('目標物性を選択してください。')
  if(active.some(t=>!Number.isFinite(t.value)||t.value<0||!Number.isFinite(t.tolerance)||t.tolerance<=0))throw Error('目標値は 0 以上、許容幅は正の数にしてください。')
  return active
}
