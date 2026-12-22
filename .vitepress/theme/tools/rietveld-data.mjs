// Source files are fetched only on demand. No user data is transmitted.
const auto = {repo:'xpclove/autofp', ref:'a81888f834ca62f1c71cb5763b7542864da8877d',
  paper:'https://doi.org/10.1107/S1600576715015125', credit:'Cui ほか（2015）・AutoFP', wave:1.54056}
const aps = {
  paper:'https://doi.org/10.1029/2020JB020660', credit:'Lv et al. (2020) · APS 13-BM-C',
  instrument:'APS 13-BM-C · 300 K · P2 · 0.434 Å',system:'立方晶',
  n:1608,range:[9,19.2],wave:.434,
  calibrant:{group:'Fm-3m',sites:[['Au',0,0,0]],initial:{a:4.072},wave:.434}
}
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
  },
  {
    ...aps,id:'fe',name:'α-Fe',label:'鉄（bcc）',group:'Im-3m',
    archive:'Fe_XRD.zip',path:'MSU2_P2_C3_D1w_021.xy',
    archiveHash:'88262e295d0a5197af85c67daa25642551df1b9cfd8e0bb089cbc2df884d990d',
    hash:'795e8975f267539e393c5196372ab4f16fa15405baa30d7c9372be9a58e6b576',
    initial:{a:2.866,H:.08,eta:.4,aAu:4.078,HAu:.08},sites:[['Fe',0,0,0]],
    tip:'12.32° 付近の Fe 110 と低角側の Au 200 を拡大し、17.46° 付近の Fe 200 も確認します。'
  },
  {
    ...aps,id:'fe4n',name:'γ′-Fe₄N',label:'窒化鉄（逆ペロブスカイト型）',group:'Pm-3m',
    archive:'Fe4N_XRD.zip',path:'MSU2_P2_C2_D1w_020.xy',
    archiveHash:'5ccf477073c14334e95f4eca0118d821a1b635e4da5aafe0edf2beef558f8a54',
    hash:'c357e84d6c09ff140b50606d25bb2febe29d3a17adf03039156ba2a351222f8c',
    initial:{a:3.795,H:.09,eta:.4,aAu:4.078,HAu:.08},
    sites:[['Fe',0,0,0],['Fe',.5,.5,0],['N',.5,.5,.5]],
    tip:'11.38° の 111 と 13.15° の 200 が窒化鉄の主な反射です。10.59° の最強線は圧力校正用の Au 111 です。'
  }
]
export const sourceUrl = s=>s.archive?'https://doi.org/10.5281/zenodo.3959348':'https://github.com/'+s.repo+'/blob/'+s.ref+'/'+s.path

// Local Cu Kα imports are separate from the pre-integrated high-pressure runs.
export function localModel(s){
  if(!s.archive)return s
  return {id:s.id,name:s.name,group:s.group,sites:s.sites,wave:1.54056,range:[20,100],
    initial:{a:s.id==='fe'?2.866:3.795,zero:0,W:.018,V:-.01,U:.016,eta:.5,B:.4}}
}
export function initialSettings(s){
  const {initial,range}=s
  return {low:range[0],high:range[1],degree:s.archive?2:6,steps:30,ratio:s.archive?0:.5,
    weight:s.archive?'equal':'counts',params:{...initial},
    free:Object.keys(initial).filter(k=>!['pos','B'].includes(k))}
}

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
      if(s.archive && row.startsWith('#'))continue
      const [angle,intensity]=row.trim().split(/\s+/).map(Number)
      x.push(angle)
      y.push(intensity)
    }
  }
  if(x.length!==s.n || x.some((t,i)=>!Number.isFinite(t)||(!s.archive&&y[i]<=0)||!Number.isFinite(y[i])||(i&&t<=x[i-1])))
    throw Error('測定点の並び、点数または強度が不正です。')
  return {x,y}
}
async function digest(bytes){
  const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')
}
// Only read the known, checksum-verified, single-disk Zenodo archives.
export async function fromArchive(s,bytes){
  if(await digest(bytes)!==s.archiveHash)throw Error('原本と不一致')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const short=offset=>view.getUint16(offset,true), int=offset=>view.getUint32(offset,true)
  for(let offset=0;int(offset)===0x04034b50;){
    const name=offset+30, end=name+short(offset+26)
    const data=end+short(offset+28), next=data+int(offset+18)
    if(new TextDecoder().decode(bytes.subarray(name,end))===s.path && short(offset+8)===8){
      const file=new Blob([bytes.subarray(data,next)]).stream()
      return new Uint8Array(await new Response(file.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
    }
    offset=next
  }
  throw Error('原本と不一致')
}
export async function verifyExample(sample,bytes){
  if(await digest(bytes)!==sample.hash)
    throw Error('原本と不一致')
  return decodeExample(sample,bytes)
}
export async function fetchExample(sample, signal) {
  const {repo,path,ref}=sample
  const urls=sample.archive?['https://zenodo.org/api/records/3959348/files/'+sample.archive+'/content',
    '/data/rietveld/'+path]:['https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+ref,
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
        bytes=i||sample.archive?new Uint8Array(await response.arrayBuffer())
          :Uint8Array.from(atob((await response.json()).content),ch=>ch.charCodeAt(0))
      }finally{ clearTimeout(timer); signal.removeEventListener('abort',abort) }
      if(signal.aborted)throw Error('中止')
      if(sample.archive&&!i)bytes=await fromArchive(sample,bytes)
      const via=sample.archive?(i?'Bussei · Zenodo':'Zenodo API'):(i?'GitHub Raw':'GitHub API')
      return {...await verifyExample(sample,bytes),via}
    }catch(e){
      if(signal.aborted)throw e
      if(i)throw Error('実測データを取得・照合できませんでした。接続を確認し、再取得してください。')
    }
  }
}
