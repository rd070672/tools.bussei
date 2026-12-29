import { disk, cycle, standard, materials, mesh, timing, flipStep, waveform, isCycle } from '../magnetics.mjs'
import { answer, sources } from './guide.mjs'

const names = {Fe:'Fe',Ni:'Ni',Py:'パーマロイ'}
const goals = {
  reversal:'円盤の磁化反転',
  sine:'正弦波で磁歪を調べる',
  static:'一定磁場で磁歪を調べる',
  vortex:'円盤の渦に横磁場をかける',
  edit:'現在の条件を変更'
}
export const starters = [goals.reversal,'磁歪を計算したい',goals.vortex,'今の条件を確認','警告の原因は？']
const options = Object.values(names)
const normalize = s=>s.normalize('NFKC').toLowerCase().replace(/[−–]/g,'-').replace(/[、,]/g,' ').trim()
const num = x=>Number(x.toPrecision(6))
const note = text=>({text})
const prompt = (state,need,text,choices)=>({text,choices,draft:{...state,need}})
const askGoal = d=>prompt(d,'goal','何を計算しますか？ 目的に合わせて材料や寸法を順に確認します。',Object.values(goals).slice(0,4))
const confirm = /^(?:はい[ 　、,]*)?(?:(?:それ|これ|その条件|この条件|その設定|この設定|その内容)で\s*)?(?:お願いします|おねがいします|お願い|反映してください|入力してください|反映する|設定してください|条件を反映|適用してください|適用する)[。!！]*$/
const cancel = /^(?:中止|やめる|取り消し|取消|キャンセル|やり直す|いいえ|やめてください)[。!]*$/

export function validate(p) {
  if(!Object.hasOwn(names,p.material)) throw Error('登録材料を選んでください。')
  const g=mesh(p), time=timing(p)
  if(g.ell && p.t>g.ell) throw Error('膜厚が交換長 '+g.ell.toFixed(2)+' nm を超えます。このツールは厚さ方向が1層です。実試料の厚さを変えずに調べるには、多層計算が必要です。')
  if(g.ell && Math.max(g.dx,g.dy)>g.ell) throw Error('面内セルが交換長を超えます。分割数を増やしてください。')
  if(time.dt>g.limit) throw Error('時間刻みが大きすぎます。上限は '+Math.floor(g.limit*1e5)/1e5+' ps です。')
  return {g,...time}
}

function baseFor(goal,base) {
  if(goal==='edit') return {...base}
  if(goal==='sine') return {...cycle,steps:disk.steps}
  if(goal==='static') return {...standard,elastic:true,boundary:'free',start:'uniform',hy:800,dt:.02,steps:2000,n:24}
  if(goal==='vortex') return {...standard,ly:96,start:'vortex',hy:0,hx:25}
  return {...disk,boundary:'free'}
}

function fieldSummary(p) {
  if(!p.zeeman)return '外部磁場は無効です。'
  const mode=waveform(p),flip=flipStep(p)
  const name={sine:'正弦波',triangle:'三角波',sinc:'Sinc 波（単発）'}[mode]
  const f=p.frequencyGHz??1
  const frequency=(mode==='sinc'?'遮断周波数 ':'周波数 ')+(f===.1?'100 MHz':f+' GHz')
  const drive=isCycle(p)?'x '+name+'・'+frequency+'・振幅 '+p.hx+' mT':
    flip!==null?'x '+(-p.hx)+' → '+p.hx+' mT（'+num(p.dt*flip)+' ps）':'一定磁場 x '+p.hx+' mT'
  return drive+((p.hy||p.hz)?'　y '+p.hy+' / z '+p.hz+' mT':'')
}

function summary(p) {
  const g=mesh(p), {steps,dt}=timing(p)
  const shape={ellipse:p.lx===p.ly?'円盤':'楕円',box:'長方形',ring:'リング'}[p.shape]
  const start={random:'ランダム（シード '+p.seed+'）',uniform:'一様 +x',vortex:'渦',wall:'180° 磁壁'}[p.start]
  return [
    ['材料',names[p.material]+'　Mₛ '+p.ms+' kA/m'],
    ['交換',p.exchange?'A '+p.A+' pJ/m　交換長 '+g.ell.toFixed(2)+' nm':'無効'],
    ['異方性',p.crystal?(p.anisotropy==='cubic'?'K₁':'Kᵤ')+' '+p.K+' kJ/m³':'無効'],
    ['形状',shape+'　'+[p.lx,p.ly,p.t].join(' × ')+' nm'],
    ['格子',g.nx+' × '+g.ny+' × 1　面内 '+num(g.dx)+' × '+num(g.dy)+' nm'],
    ['初期磁化',start],['減衰','α = '+p.alpha],
    ['外部磁場',fieldSummary(p)],
    ['磁気弾性',p.elastic?({free:'自由膜',film:'基板拘束',fixed:'全ひずみ固定'}[p.boundary])+'　B₁ / B₂ = '+p.B1+' / '+p.B2+' MJ/m³':'無効'],
    ['時間積分',num(dt)+' ps × '+steps+' = '+num(dt*steps)+' ps']
  ]
}
const labels={material:'材料',A:'A (pJ/m)',K:'K (kJ/m³)',ms:'Mₛ (kA/m)',lx:'幅 (nm)',ly:'高さ (nm)',t:'膜厚 (nm)',n:'長辺分割数',dt:'時間刻み上限 (ps)',steps:'ステップ数の入力値',sine:'正弦波',reverse:'磁場反転',switchAt:'切替 (%)',alpha:'α',elastic:'磁気弾性',boundary:'力学的境界',start:'初期磁化',demag:'反磁場',crystal:'結晶異方性',exchange:'交換',zeeman:'外部磁場',shape:'形状',anisotropy:'異方性',seed:'シード',surface:'界面異方性',dmi:'DMI'}
const show=x=>x===true?'有効':x===false?'無効':String(x)

function propose(d,base) {
  const p=baseFor(d.goal,base)
  if(d.mat) Object.assign(p,materials[d.mat],{material:d.mat})
  const supplied=d.values
  Object.assign(p,supplied)
  if(d.field!==undefined) {
    if(!p.zeeman) throw Error('外部磁場が無効です。先に画面で有効にしてください。')
    if(d.goal==='static') p.hy=d.field
    else p.hx=d.field
  }
  if((isCycle(p)||p.reverse)&&p.hx<=0) throw Error('磁場の大きさは正の値で指定してください。')
  if(isCycle(p) && ('steps' in supplied || 'switchAt' in supplied)) throw Error('波形と周波数から計算時間が決まります。切替時点・ステップ数の指定はできません。')
  if('switchAt' in supplied && !p.reverse) throw Error('切替時点は磁場反転の計算で指定します。')
  if(p.elastic && !p.B1 && !p.B2 && d.goal!=='edit') throw Error('この材料の B₁ と B₂ は未指定でゼロです。磁歪の例には Fe または Ni を選んでください。')
  const adjustments=[]
  // n と dt の自動補正は未指定のときだけ行い、反転時刻を保つ。
  let g, problem
  if(supplied.n===undefined) {
    const candidates=[p.n,...[8,16,24,32,40,48,56,64,80,96,128,160,192,224,256].filter(n=>n>p.n)]
    for (const n of candidates) {
      try {
        const trial=mesh({...p,n})
        g=trial
        if(!g.ell || Math.max(g.dx,g.dy)<=g.ell) {
          if(n!==p.n) adjustments.push('交換長に合わせて長辺を '+n+' 分割に調整しました。')
          p.n=n
          break
        }
      } catch(e) { problem=e }
    }
  } else g=mesh(p)
  if(!g) throw problem
  if(g.ell && Math.max(g.dx,g.dy)>g.ell) throw Error('面内セルが交換長を超えます。寸法と分割数を見直してください。')
  if(timing(p).dt>g.limit && supplied.dt===undefined) {
    if(isCycle(p)) p.dt=Math.floor(g.limit*1e5)/1e5
    else {
      if(supplied.steps!==undefined) throw Error('指定のステップ数では時間刻みも指定してください。上限は '+Math.floor(g.limit*1e5)/1e5+' ps です。')
      const duration=p.steps*p.dt
      const next=Math.ceil(duration/g.limit/100)*100
      if(next>20000) throw Error('時間刻みを短くすると2万ステップを超えます。計算時間または格子を見直してください。')
      p.steps=next
      p.dt=duration/next
    }
    adjustments.push('安定条件に合わせて時間刻みを短くしました。')
  }
  validate(p)
  const changes=Object.keys(p).filter(k=>p[k]!==base[k]).map(k=>[labels[k]||k,show(base[k])+' → '+show(p[k])])
  if(!changes.length) return {text:'現在の入力がすでにこの条件です。変更はありません。内容を確認して「計算開始」を押してください。',rows:summary(p)}
  const title=d.goal==='reversal' && p.lx!==p.ly?'楕円の磁化反転':goals[d.goal]
  return {
    text:'「'+title+'」の設定案です。'+(d.goal==='edit'?'現在値を基にしています。':'計算例を基に、指定のない項目にも例示値を使います。')+adjustments.join('')+
      '「それでお願いします」で入力します。計算は開始しません。',
    rows:summary(p),changes,proposal:p,draft:{...d,need:'review'}
  }
}

function parse(q,d) {
  let found=false
  const vals=d.values
  if(/コバルト|合金|フェライト|酸化|鋼|磁石|永久磁|多層|積層|熱揺|熱ゆら|温度|界面|dmi|垂直|面直|リング|長方形|矩形|基板|固定ひずみ|z\s*方向|周波数掃引|電流|しない|以外|ではなく|じゃなく|未登録|未知|やめて|変更せず|変えず/.test(q))
    throw Error('その材料や条件は自動入力の対象外です。対応する単層の計算例を選んでください。')
  const mats=new Set()
  let rest=q.replace(/パーマロイ|\b(?:py|ni-?fe|permalloy)\b|ニッケル|\bni\b|鉄|\bfe\b/g,m=>{
    mats.add(/パーマロイ|py|ni-?fe|permalloy/.test(m)?'Py':/ニッケル|ni/.test(m)?'Ni':'Fe')
    return ' '
  })
  if(mats.size>1) throw Error('一度に設定する材料を一つに絞ってください。')
  if(mats.size){d.mat=[...mats][0];found=true}
  const mode=/磁化反転|磁場反転|反転(?:させ|を|したい)|スイッチング/.test(q)?'reversal':
    /渦|ボルテックス/.test(q)?'vortex':/正弦波|交流磁場|1\s*ghz|動的ヒステリシス/.test(q)?'sine':
    /一定磁場|静磁場/.test(q)?'static':/磁歪|磁気弾性/.test(q)?'strain':null
  if(mode) {
    if(d.goal && d.goal!=='strain' && d.goal!==mode) throw Error('計算の目的を変更するときは、一度「最初から」を選んでください。')
    if(mode==='reversal' && /磁歪|磁気弾性|渦|正弦波/.test(q)) throw Error('反転と磁歪・渦・正弦波を組み合わせる設定は、画面で個別に確認してください。')
    d.goal=mode;found=true
  }
  if(!d.goal && /現在の条件を変更|今の条件|変え|変更|修正|調整|設定して|入力して|にして/.test(q)) d.goal='edit'
  if(!d.goal && /ヒステリシス|磁化曲線/.test(q)) d.goal='loop'
  if(/y\s*方向/.test(q) && d.goal!=='static' || /x\s*方向/.test(q) && d.goal==='static')
    throw Error('反転・正弦波・渦では x 方向、一定磁場の磁歪例では y 方向を指定してください。')
  rest=rest.replace(/[xy]\s*方向/g,'')
  const seen=new Set()
  function set(k,x) {
    if(seen.has(k) || !Number.isFinite(x)) throw Error('各項目につき値を一つずつ指定してください。')
    seen.add(k);found=true
    if(k==='field') d.field=x
    else vals[k]=x
  }
  rest=rest.replace(/(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)\s*(?:[×x]\s*(\d+(?:\.\d+)?)\s*)?nm/g,(_,x,y,t)=>{
    set('lx',+x);set('ly',+y);if(t)set('t',+t);return ' '
  })
  const bindings=[
    ['diameter','直径|径','nm'],['lx','幅|長辺の長さ','nm'],['ly','高さ|短辺の長さ','nm'],['t','膜厚|厚さ|厚み','nm'],
    ['n','長辺分割数|分割数|分割',''],['dt','時間刻み|dt','ps'],['steps','ステップ数',''],
    ['switchAt','切替時点|切り替え時点|切替','%'],['alpha','α|減衰定数|alpha',''],['seed','シード値|シード','']
  ]
  for (const [k,label,unit] of bindings) {
    const re=new RegExp('(?:'+label+')\\s*(?:を|は|が|=|:)?\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+))\\s*'+unit,'g')
    rest=rest.replace(re,(_,v)=>{
      if(k==='diameter'){set('lx',+v);set('ly',+v)}
      else set(k,+v)
      return ' '
    })
  }
  rest=rest.replace(/([+-]?\d+(?:\.\d+)?)\s*nm\s*の?(?:円盤|円板|円形|ディスク|直径)/g,(_,v)=>{set('lx',+v);set('ly',+v);return ' '})
    .replace(/([+-]?\d+(?:\.\d+)?)\s*nm\s*の?(?:膜厚|厚さ|厚み)/g,(_,v)=>{set('t',+v);return ' '})
    .replace(/([+-]?\d+)\s*分割/g,(_,v)=>{set('n',+v);return ' '})
    .replace(/([+-]?\d+)\s*ステップ/g,(_,v)=>{set('steps',+v);return ' '})
    .replace(/([+-]?(?:\d+\.?\d*|\.\d+))\s*(mt|t)\b/g,(_,v,u)=>{set('field',Number(v)*(u==='t'?1000:1));return ' '})
    .replace(/(?:^|[^\d.])1\s*ghz\b/g,' ')
  if(d.need==='size' && /^(\d+(?:\.\d+)?)\s*nm[。 ]*$/.test(rest.trim())) {
    const x=parseFloat(rest)
    if(vals.lx && vals.ly) set('t',x)
    else {set('lx',x);set('ly',x)}
    rest=''
  }
  if(/[a-z\dαμ%]|倍|半分|マイクロメートル|ナノメートル|乱数|無効|オフ|なしに|ゼロに|逆向き|反対向き/.test(rest))
    throw Error('未対応の材料・指定または単位があります。材料は Fe、Ni、パーマロイ、寸法は nm、磁場は mT または T で指定してください。')
  return found
}

function prepare(q,base,previous) {
  const d={...previous,values:{...previous?.values}}
  if(d.goal==='loop')delete d.goal
  if(!parse(q,d) && d.goal && !/現在の条件を調整/.test(q)) {
    if(d.need==='material') return prompt(d,'material','材料を選んでください。未登録材料の定数を推定して入力することはできません。',options)
    return prompt(d,d.need,'変更したい値を項目名と一緒に指定してください。例「膜厚を 2 nm に」「分割数を 32 に」。', ['やり直す'])
  }
  if(!d.goal) return askGoal(d)
  if(d.goal==='loop') return prompt(d,'goal','この画面では 1 GHz の正弦波による動的ヒステリシスを1周期計算できます。準静的な磁化曲線とは区別が必要です。動的な計算にしますか？',['動的ヒステリシス','キャンセル'])
  if(d.goal==='strain') return prompt(d,'goal','自由膜の磁歪を調べます。磁場はどちらにしますか？',['正弦波 1 GHz','一定磁場'])
  if(d.goal!=='edit') {
    const elastic=d.goal==='sine'||d.goal==='static'
    if(!d.mat || (elastic && d.mat==='Py')) return prompt(d,'material',
      elastic?'自由膜の材料を選んでください。パーマロイの磁気弾性係数は未指定でゼロです。':'どの材料で計算しますか？',elastic?['Fe','Ni']:options)
    const ex=baseFor(d.goal,base)
    const v=d.values
    if(v.lx==null || v.ly==null || v.t==null) {
      const missing=v.lx!=null && v.ly!=null?'膜厚を指定してください。例「膜厚 3 nm」':
        v.t!=null?'面内寸法を指定してください。例「直径 96 nm」':'試料の寸法は？ 例「直径 96 nm、膜厚 3 nm」または「36 × 24 × 3 nm」'
      const dims={lx:v.lx??ex.lx,ly:v.ly??ex.ly,t:v.t??(d.mat==='Fe'?3:ex.t)}
      return prompt(d,'size',missing+' 候補の未指定部分には例示値を使います。',[''+dims.lx+' × '+dims.ly+' × '+dims.t+' nm'])
    }
    if(d.field==null) {
      const field=d.goal==='static'?ex.hy:ex.hx
      const drive=d.goal==='reversal'?'x 方向に負から正へ反転する磁場の大きさ':d.goal==='sine'?'x 方向の正弦波の振幅':d.goal==='static'?'y 方向の一定磁場':'渦にかける x 方向の一定磁場'
      return prompt(d,'field',drive+'を指定してください。候補は計算例の値です。',[field+' mT','100 mT'])
    }
  }
  try { return propose(d,base) }
  catch(e) {return prompt(d,'fix',e.message+' 条件を修正するか、やり直してください。',['やり直す'])}
}

function explain(text,base,previous) {
  if(/^(?:今の|現在の|設定した)?(?:外部磁場|入力磁場|印加磁場|磁場の波形|周波数|遮断周波数|振幅|波形|外部磁場の振幅)(?:は|の値は)?[？?。]*$/.test(text.trim()))
    return note(fieldSummary(base))
  if(/今の条件|現在の条件|この条件|この設定|警告|今の設定|入力値を確認/.test(text) && !/交換長|異方性|飽和磁化|交換定数/.test(text)) {
    const rows=summary(base)
    try {validate(base)} catch(e){return {text:e.message,rows,choices:['現在の条件を調整して']}}
    return {text:'現在の設定は入力範囲と格子・時間刻みの判定を満たします。結果の収束は格子と時間刻みを変えて確認してください。',rows}
  }
  if(!base.exchange && /交換長|分割|格子|セル/.test(text)) return note('交換相互作用が無効です。交換長を使った格子の判定には、交換相互作用を有効にしてください。')
  const a=answer(text,base,previous)
  if(a.kind==='field'&&!/mT は/.test(a.title))return note(fieldSummary(base))
  if(a.kind==='time'&&isCycle(base)&&waveform(base)!=='sine'){
    const span=waveform(base)==='sinc'?'Sinc 波の単発パルスに':'三角波の 1 周期に'
    a.text=a.text.replace(/正弦波では1周期に/g,span)
  }
  const refs=a.refs.map(k=>sources[k])
  if(a.first) refs.push([a.first.site+' · '+a.first.title,a.first.url])
  return {text:[a.first?'資料の抜粋（現在の条件とは異なる場合があります）':null,a.title,a.formula,a.text,a.warning].filter(Boolean).join('\n'),refs,topic:a.topic,choices:a.suggestions}
}

// 確認は独立した一発話に限る。確認後の反映は親コンポーネントが再検査する。
export function turn(input,base,previous={}) {
  const q=normalize(input)
  if(cancel.test(q)) return {...note('案を取り消しました。設定は変更していません。'),choices:starters}
  if(confirm.test(q)) return previous.proposal ? {action:'apply'} : note('反映できる設定案はまだありません。計算したい内容を教えてください。')
  if(/^(元に戻す|もとに戻す|入力を戻す)[。!]*$/.test(q)) return {action:'undo'}
  const intent=/計算したい|計算して|シミュレーションしたい|シミュレート|見たい|調べたい|調べる|観察したい|試したい|設定して|設定したい|入力して|変えて|変えたい|変更して|変更したい|修正して|調整して|にして|円盤の磁化反転|反転させたい|横磁場をかける/.test(q)
  const question=/なぜ|なに|何です|教えて|とは|いくつ|理由|大丈夫|警告|どっち|どうなる|どうなり|できますか/.test(q)
  try {
    if(!question && (intent || previous.draft)) return prepare(q,base,previous.draft)
    return explain(input,base,previous)
  } catch(e) {return note(e.message+' 入力は変更していません。')}
}
