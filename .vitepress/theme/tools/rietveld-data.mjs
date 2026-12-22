// Source files are fetched only on demand. No user data is transmitted.
const auto = {repo:'xpclove/autofp', ref:'a81888f834ca62f1c71cb5763b7542864da8877d',
  paper:'https://doi.org/10.1107/S1600576715015125', credit:'Cui ほか（2015）・AutoFP', wave:1.54056}
export const samples = [
  {
    id:'lab6', name:'LaB₆', label:'六ホウ化ランタン', group:'Pm-3m', system:'立方晶',
    repo:'AdvancedPhotonSource/GSAS-II-tutorials', ref:'a9218206342c50ea89ae6442d4edc5760cad08b4',
    path:'MDtutorials/CWInstDemo/data/LaB6_Jan2018.raw', credit:'GSAS-II ・装置関数の決定',
    paper:'https://advancedphotonsource.github.io/GSAS-II-tutorials/CWInstDemo/FindProfParamCW.html',
    hash:'6482abcac512d5779ec80b25f0a61b9e40e9b99bee7b792e1a6f120e48abf93b',
    wave:1.54060, instrument:'Bruker RAW 1.01 ・ 10〜70°', range:[15,70], n:3040,
    initial:{a:4.15689,zero:0,W:.009,V:-.01,U:.014,eta:.5,B:.4,pos:.1975},
    coord:'B の x', sites:[['La',0,0,0],['B','pos',.5,.5]],
    tip:'30.4°付近の 110 反射と高角側の反射を拡大し、二重線の間隔を比べます。'
  },
  {
    ...auto,id:'y2o3',name:'Y₂O₃',label:'酸化イットリウム',group:'Ia-3',system:'立方晶',
    path:'example/Y2O3/Y2O3.dat',hash:'d16e4fc45bddd4b5f62dbd18deff5c1902928d5dc3468909c87ac003a5844e08',
    instrument:'Siemens D5000 ・ 3〜150°',range:[20,100],n:7351,
    initial:{a:10.60796,zero:0,W:.009,V:-.009,U:.008,eta:.45,B:.4,pos:.9673},
    coord:'Y2 の x',sites:[['Y',.25,.25,.25],['Y','pos',0,.25],['O',.3915,.1538,.38]],
    tip:'29°付近の 222 反射を確認し、Y2 サイトの座標を動かしたときの弱い反射の変化を調べます。'
  },
  {
    ...auto,id:'dsmo',name:'Dy₀.₅Sr₀.₅MnO₃',label:'ペロブスカイト型マンガン酸化物',group:'Pbnm',system:'斜方晶',
    path:'example/dsmo/dsmo.dat',hash:'06fc4ebe613493bf687f6e51ea567824e4d5730ac9a323e9239e2fdd5c3822a2',
    instrument:'Rigaku D/MAX 2550 ・ 室温 ・ 10〜120°',range:[16,100],n:5501,
    initial:{a:5.402,b:5.415,c:7.628,zero:0,W:.026,V:-.035,U:.075,eta:.55,B:.4,pos:.02575},
    coord:'Dy・Sr の y',sites:[['Mn',0,.5,0],['Dy',-.00269,'pos',.25,.5],['Sr',-.00269,'pos',.25,.5],
      ['O',.54275,-.01293,.25],['O',.26767,.27736,.03511]],
    tip:'33.1°付近で 200、020、112 の重なりを確認します。Dy と Sr は同じ位置を半分ずつ占めます。'
  }
]
export const sourceUrl = s=>'https://github.com/'+s.repo+'/blob/'+s.ref+'/'+s.path

export function decodeExample(s,bytes) {
  const x=[], y=[]
  if(s.id==='lab6'){
    // Single-range RAW 1.01 with a 40-byte supplementary header, this file only.
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const start=v.getFloat64(728,true), step=v.getFloat64(888,true)
    const n=v.getUint32(716,true), offset=712+v.getUint32(712,true)+40
    if(n!==s.n || offset+4*n!==bytes.length || start!==10 || step!==.0197448)
      throw Error('LaB₆ の測定ヘッダーが一致しません。')
    for(let i=0;i<n;i++){
      x.push(start+i*step)
      y.push(v.getFloat32(offset+4*i,true))
    }
  }else{
    for(const row of new TextDecoder().decode(bytes).trim().split(/\r?\n/)){
      const [angle,intensity]=row.trim().split(/\s+/).map(Number)
      x.push(angle)
      y.push(intensity)
    }
  }
  if(x.length!==s.n || x.some((t,i)=>!Number.isFinite(t)||!(y[i]>0)||!Number.isFinite(y[i])||(i&&t<=x[i-1])))
    throw Error('測定点の並び、点数または強度が不正です。')
  return {x,y}
}
export async function verifyExample(sample,bytes){
  const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  if(Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')!==sample.hash)
    throw Error('原本と不一致')
  return decodeExample(sample,bytes)
}
export async function fetchExample(sample, signal) {
  const {repo,path,ref}=sample
  const urls=['https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+ref,
              'https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+path]
  for(const [i,url] of urls.entries()){
    try {
      const timeout=new AbortController()
      const abort=()=>timeout.abort()
      signal.addEventListener('abort',abort,{once:true})
      const timer=setTimeout(abort,15000)
      let bytes
      try{
        const response=await fetch(url,{signal:timeout.signal,credentials:'omit'})
        if(!response.ok)throw Error(String(response.status))
        bytes=i?new Uint8Array(await response.arrayBuffer())
          :Uint8Array.from(atob((await response.json()).content),ch=>ch.charCodeAt(0))
      }finally{ clearTimeout(timer); signal.removeEventListener('abort',abort) }
      if(signal.aborted)throw Error('中止')
      return {...await verifyExample(sample,bytes),via:i?'GitHub Raw':'GitHub API'}
    }catch(e){
      if(signal.aborted)throw e
      if(i)throw Error('実測データを取得・照合できませんでした。接続を確認し、再取得してください。')
    }
  }
}
