export async function request(endpoint,data,key){
 let response
 try{
  response=await fetch('http://127.0.0.1:18745/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
 }catch{throw Error('同じ PC で feff-local.py を起動し、ブラウザにローカル接続を許可してください。接続できない場合は ZIP 方式を利用できます。')}
 if(!response.ok)throw Error(response.status===403?'起動時に表示されたキーを確認してください。':(await response.json()).error)
 return endpoint==='result'?new Uint8Array(await response.arrayBuffer()):response.json()
}
export async function launch(job,key,notify,signal){
 let state=await request('start',job,key)
 const {id}=state
 while(state.status==='running'){
  if(signal.aborted){await request('cancel',{id},key);throw Error('計算を中止しました。')}
  notify(state.step||'起動中')
  await new Promise(r=>setTimeout(r,1500))
  state=await request('status',{id},key)
 }
 if(state.status!=='done')throw Error(state.step)
 return request('result',{id},key)
}
