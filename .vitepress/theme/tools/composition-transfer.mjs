import {weights} from './weights.mjs'
import {elements,binary} from './mixing.mjs'

export function validateComposition(rows){
 if(!Array.isArray(rows)||rows.length<2||rows.length>8)throw Error('組成を引き継げるのは 2〜8 元系です。')
 const seen=new Set()
 let total=0
 for(const [s,x] of rows){
  if(!elements.includes(s)||!Object.hasOwn(weights,s))throw Error(s+' は両ツールに共通する収録元素ではありません。')
  if(seen.has(s)||!Number.isFinite(x)||x<0)throw Error('元素と組成を確認してください。')
  for(const other of seen)binary(s,other)
  seen.add(s)
  total+=x
 }
 if(!(total>0&&Number.isFinite(total)))throw Error('組成の合計を確認してください。')
 return rows.map(([s,x])=>[s,100*(x/total)])
}

export function transfer(target,rows){
 const normalized=validateComposition(rows)
 const tab=window.open('about:blank','_blank')
 if(!tab)throw Error('別タブを開けません。ポップアップ設定を確認してください。')
 try{
  tab.opener=null
  tab.sessionStorage.setItem('bussei:'+target+':at',JSON.stringify(normalized))
  tab.location.replace((document.documentElement.lang==='en'?'/en':'')+'/tools/'+target+'?from=alloy')
 }catch{tab.close();throw Error('組成の引き継ぎに失敗しました。ブラウザの保存設定を確認してください。')}
}
export function receive(target){
 if(new URLSearchParams(location.search).get('from')!=='alloy')return
 const key='bussei:'+target+':at'
 const raw=sessionStorage.getItem(key)
 sessionStorage.removeItem(key)
 if(!raw)throw Error('引き継ぎデータがありません。初期例を表示しています。')
 return validateComposition(JSON.parse(raw))
}
