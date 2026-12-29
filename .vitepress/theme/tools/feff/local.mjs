export async function request(endpoint,data,key){
 let response
 try{
  response=await fetch('http://127.0.0.1:18745/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
 }catch{throw Error('同じ PC で feff-local.py を起動し、ブラウザにローカル接続を許可してください。接続できない場合は ZIP 方式を利用できます。')}
 if(!response.ok)throw Error(response.status===403?'起動時に表示されたキーを確認してください。':(await response.json()).error)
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
 if(state.status!=='done')throw Error(state.step)
 notify('計算結果を読み込み中')
 const bytes=await request('result',{id},key)
 if(signal.aborted)throw cancelled()
 return bytes
}
