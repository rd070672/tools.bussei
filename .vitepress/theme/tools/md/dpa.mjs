import {materials} from './presets.mjs'

export const model='DPA-4.1-Max-OAM-PFT'
export function dpaEvaluator(p){
 const {species}=materials[p.material]
 let elements
 return async (r,L,types)=>{
  elements??=Array.from(types,t=>species[t])
  let response
  try{
   response=await fetch('http://127.0.0.1:8765/forces',{
    method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',redirect:'error',
    body:JSON.stringify({model,elements,r:Array.from(r),L}),signal:AbortSignal.timeout(180000)
   })
  }catch(e){
   if(e.name==='TimeoutError')throw Error('DPA の応答が 180 秒を超えました。原子数を減らしてください。')
   throw Error('DPA に接続できません。md_dpa.py を起動し、ブラウザのローカル接続を許可してください。')
  }
  if(!response.ok)throw Error('DPA の計算に失敗しました。Python の出力と原子配置を確認してください。')
  const data=await response.json()
  const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
  if(data.model!==model||!valid(data.force,r.length)||!valid(data.atomEnergy,types.length)||
     !Number.isFinite(data.potential)||!Number.isFinite(data.virial))throw Error('DPA のモデル名または計算結果が不正です。')
  return {...data,force:Float64Array.from(data.force),atomEnergy:Float64Array.from(data.atomEnergy)}
 }
}
