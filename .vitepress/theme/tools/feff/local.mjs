// feff-local.py reports in English. Translate what the page can show.
const messages=[
 [/^FEFF10 is busy$/,()=>'別の FEFF10 計算が実行中です。終わるまで待つか、中止してください。'],
 [/^Job expired$/,()=>'この計算は feff-local.py に残っていません。計算を開始し直してください。'],
 [/^Invalid key$/,()=>'起動時に表示されたキーを確認してください。'],
 [/^Cancelled or timed out$/,()=>'計算が中止されたか、1つの工程が60分を超えました。'],
 [/^SCF convergence not confirmed/,()=>'SCF の収束を確認できません。原子の配置と SCF 半径を確認してください。'],
 [/^Missing (EXAFS output|xmu\.dat)$/,()=>'FEFF10 の出力ファイルがありません。構造と計算条件を確認してください。'],
 [/^(exafs|xanes): (\S+) failed \((-?\d+)\)$/,m=>'FEFF10 の '+m[2]+' が異常終了しました（'+m[1].toUpperCase()+'、終了コード '+m[3]+'）。構造と計算条件を確認してください。'],
 [/^(1 to 32 sites per job|Invalid input size|Unexpected FEFF card|Invalid cluster|Invalid potential|Invalid ATOMS block|Job size)$/,m=>'FEFF10 の入力を確認してください（'+m[0]+'）。']
]
export function localMessage(text){
 // A failed step reads "1/1  EXAFS  ·  pot  <reason>".
 const [,step,reason]=String(text??'').match(/^(\d+\/\d+ {2}\w+ {2}· {2}\S+) {2}([\s\S]+)$/)??[null,'',String(text??'')]
 for(const [pattern,write] of messages){
  const m=reason.trim().match(pattern)
  if(m)return write(m)+(step?' '+step:'')
 }
 return text||'FEFF10 の計算に失敗しました。'
}
export async function request(endpoint,data,key){
 let response
 try{
  response=await fetch('http://127.0.0.1:18745/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
 }catch{throw Error('同じ PC で feff-local.py を起動し、ブラウザにローカル接続を許可してください。接続できない場合は ZIP 方式を利用できます。')}
 if(!response.ok)throw Error(response.status===403?'起動時に表示されたキーを確認してください。':localMessage((await response.json()).error))
 return endpoint==='result'?new Uint8Array(await response.arrayBuffer()):response.json()
}
export async function launch(job,key,notify,signal){
 const cancelled=()=>Error('計算を中止しました。')
 if(signal.aborted)throw cancelled()
 let state=await request('start',job,key)
 const {id}=state
 while(state.status==='running'){
  if(!signal.aborted){
   notify(state.step||'起動中',state.info)
   await new Promise(resolve=>{
    function finish(){clearTimeout(timer);signal.removeEventListener('abort',finish);resolve()}
    const timer=setTimeout(finish,1500)
    if(signal.aborted)finish()
    else signal.addEventListener('abort',finish,{once:true})
   })
  }
  if(signal.aborted){await request('cancel',{id},key);throw cancelled()}
  state=await request('status',{id},key)
 }
 if(signal.aborted)throw cancelled()
 if(state.status!=='done')throw Error(localMessage(state.step))
 notify('計算結果を読み込み中')
 const bytes=await request('result',{id},key)
 if(signal.aborted)throw cancelled()
 return bytes
}
