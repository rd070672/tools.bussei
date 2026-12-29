import { groups, groupName, basis, numeric, element, det, fraction, scale, cell, limit } from './cell.mjs'

function tokens(text) {
  const out=[]
  let multiline=false
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith(';')){
      if(multiline)out.push({v:'',key:''})
      multiline=!multiline
      continue
    }
    if(multiline)continue
    const re=/'(.*?)'(?=\s|$)|"(.*?)"(?=\s|$)|\S+/g
    for(const match of line.matchAll(re)){
      if(match[0].startsWith('#'))break
      const v=match[1]??match[2]??match[0]
      const key=match[1]!=null||match[2]!=null?'':v.startsWith('_')?v.toLowerCase().replaceAll('.','_'):v.toLowerCase()
      if(key.startsWith('data_')&&out.some(t=>t.key.startsWith('data_')))throw Error('複数ブロックの CIF は1構造ずつ読み込んでください。')
      out.push({v,key})
      if(out.length>400000)throw Error('CIF のデータ項目が多すぎます。')
    }
  }
  if(multiline)throw Error('CIF の複数行テキストを確認してください。')
  return out
}
function dataCIF(text) {
  const t=tokens(text), fields=new Map()
  let i=0
  while(i<t.length){
    const {key}=t[i++]
    if(key==='loop_'){
      const tags=[]
      while(t[i]?.key.startsWith('_'))tags.push(t[i++].key)
      if(!tags.length)throw Error('CIF のループ項目がありません。')
      const values=tags.map(()=>[])
      let j=0
      while(i<t.length&&!/^(?:_|loop_$|stop_$|data_|save_)/.test(t[i].key)){
        values[j++%tags.length].push(t[i++].v)
      }
      if(j%tags.length)throw Error('CIF のループの列数が一致しません。')
      tags.forEach((tag,k)=>fields.set(tag,values[k]))
    }else if(key.startsWith('_') && i<t.length)fields.set(key,[t[i++].v])
  }
  return fields
}

// Parse linear combinations such as "-x+y+1/3" without executing the file as code.
export function parseOperation(s) {
  const terms=s.toLowerCase().replace(/\s/g,'').replace(/−/g,'-').split(',')
  const op=Array(12).fill(0)
  if(terms.length!==3)throw Error('対称操作の成分数を確認してください。')
  for(let i=0;i<3;i++){
    const parts=terms[i].match(/[+-]?[^+-]+/g)
    if(!parts||parts.join('')!==terms[i])throw Error('対称操作の式を確認してください。')
    for(const part of parts){
      const m=part.match(/^([+-]?)([xyz])$/)
      if(m)op[i*3+'xyz'.indexOf(m[2])]+=m[1]==='-'?-1:1
      else op[9+i]+=12*numeric(part)
    }
  }
  if(Math.abs(det([op.slice(0,3),op.slice(3,6),op.slice(6,9)]))!==1)throw Error('対称操作の回転部分が不正です。')
  return op
}
const normalize = s => s.toLowerCase().replace(/[\s_]/g,'').replace(/−/g,'-')
function identify(get) {
  const number=get('_space_group_it_number')||get('_symmetry_int_tables_number')
  const hall=get('_space_group_name_hall')||get('_symmetry_space_group_name_hall')
  const name=get('_space_group_name_h-m_alt')||get('_symmetry_space_group_name_h-m')||get('_space_group_name_h-m_full')
  const setting=get('_space_group_it_coordinate_system_code')
  let choices=groups
  if(hall)choices=groups.filter(g=>g.hall.toLowerCase()===hall.trim().replace(/\s+/g,' ').toLowerCase())
  else if(name){
    const [symbol,choice]=normalize(name).split(':')
    choices=groups.filter(g=>[g.hm,g.full].some(n=>normalize(n)===symbol))
    if(choice)choices=choices.filter(g=>normalize(g.choice)===choice)
  }
  if(number)choices=choices.filter(g=>g.n===Number(number))
  if(setting&&!hall)choices=choices.filter(g=>normalize(g.choice)===normalize(setting))
  if(!hall&&!name&&!number)return null
  return choices[0]??false
}
export function cif(text) {
  const data=dataCIF(text)
  const get=k=>{const s=data.get(k)?.[0];return ['.','?'].includes(s)?undefined:s}
  const params=['length_a','length_b','length_c','angle_alpha','angle_beta','angle_gamma'].map(x=>get('_cell_'+x))
  if(!params.every(Boolean))throw Error('CIF の格子長と角度が不足しています。')
  if([...data.keys()].some(k=>k.startsWith('_space_group_symop_magn')))throw Error('磁気 CIF は通常の結晶 CIF に変換してから読み込んでください。')
  const base=basis(params)
  const labels=data.get('_atom_site_label')
  const names=data.get('_atom_site_type_symbol')??labels
  const cartesian=!data.has('_atom_site_fract_x')&&data.has('_atom_site_cartn_x')
  const coords=['x','y','z'].map(c=>data.get('_atom_site_'+(cartesian?'cartn_':'fract_')+c))
  if(!names?.length||coords.some(c=>c?.length!==names.length))throw Error('CIF の元素と原子座標 x, y, z が必要です。')
  if(cartesian&&[...data.keys()].some(k=>/^_atom_sites_(?:cartn|fract)_transf_/.test(k)))
    throw Error('座標変換行列を含む CIF は分率座標に変換してください。')
  const occ=data.get('_atom_site_occupancy')
  const sites=names.map((name,i)=>{
    const occupancy=occ?numeric(occ[i]):1
    if(!(occupancy>0&&occupancy<=1))throw Error('CIF の占有率は 0 より大きく 1 以下で指定してください。')
    const raw=(['.','?'].includes(name)?labels?.[i]:name)?.match(/^[A-Za-z]{1,2}/)?.[0]??''
    const p=coords.map(c=>numeric(c[i]))
    return {s:element(raw),occ:occupancy,p:cartesian?fraction(base,p):p}
  })
  const explicit=data.get('_space_group_symop_operation_xyz')??data.get('_symmetry_equiv_pos_as_xyz')
  const group=identify(get)
  if(!explicit && group===false)throw Error('空間群を特定できません。対称操作を含む CIF を使用してください。')
  if(explicit && (!explicit.length||explicit.length>384))throw Error('対称操作の数を確認してください。')
  const ops=explicit?explicit.map(parseOperation):group?.ops
  const info=explicit?'CIF に記載された対称操作を使用。':group?'空間群の表から等価位置を展開。':'対称性の指定がないため P1 として表示。'
  return cell(base,sites,ops,group?'CIF · '+groupName(group):'CIF',info)
}

export function poscar(text) {
  const lines=text.replace(/\r/g,'').split('\n').slice(1).map(l=>l.split(/[!#]/)[0].trim()).filter(Boolean)
  let i=0
  function row(){
    if(i>=lines.length)throw Error('POSCAR の行が不足しています。')
    return lines[i++].split(/\s+/)
  }
  const factors=row().map(numeric)
  let base=[0,1,2].map(()=>row().slice(0,3).map(numeric))
  if(base.some(v=>v.length!==3))throw Error('格子ベクトルは各3成分で指定してください。')
  if(factors.length===1&&factors[0]<0)factors[0]=Math.cbrt(-factors[0]/Math.abs(det(base)))
  if(![1,3].includes(factors.length)||factors.some(v=>!(v>0)))throw Error('POSCAR の倍率を確認してください。')
  const resize=v=>factors.length===1?scale(v,factors[0]):v.map((x,j)=>x*factors[j])
  base=base.map(resize)
  const names=row(), old=names.every(s=>/^\d+$/.test(s))
  const counts=(old?names:row()).map(numeric)
  if(counts.length!==names.length||counts.some(v=>!Number.isInteger(v)||v<0)||counts.reduce((a,b)=>a+b,0)>limit)
    throw Error('元素ごとの原子数を確認してください。上限は 12,000 原子です。')
  const elements=old?names.map((_,k)=>'X'+(k+1)):names.map(s=>element(s.split('_')[0]))
  let mode=row()[0]
  if(/^s/i.test(mode))mode=row()[0]
  if(!/^[dck]/i.test(mode))throw Error('Direct または Cartesian の指定が必要です。')
  const sites=[]
  for(let k=0;k<counts.length;k++)for(let m=0;m<counts[k];m++){
    const q=row().slice(0,3).map(numeric)
    if(q.length!==3)throw Error('原子座標の成分が不足しています。')
    sites.push({s:elements[k],p:/^d/i.test(mode)?q:fraction(base,resize(q))})
  }
  const result=cell(base,sites,null,'POSCAR',old?'元素行がないので X1, X2, … は元素の仮名です。':'入力された格子・全原子座標を使用。')
  if(result.atoms.length!==sites.length)throw Error('POSCAR に周期的に重なる原子があります。')
  return result
}
// XYZ positions are Cartesian (Å). Never infer a periodic box from their extrema.
export function xyz(text,parameters='',allowFinite=false){
  const [count,comment='',...rows]=text.trim().split(/\r?\n/)
  const n=Number(count)
  if(!Number.isInteger(n)||n<1||n>limit)throw Error('XYZ は1～12,000原子の構造を指定してください。')
  if(rows.length<n)throw Error('XYZ の原子数、2行目のコメント行と座標行を確認してください。')
  if(rows.length>n)throw Error('結晶構造には1フレームを指定してください。複数フレームは MD の軌跡ファイル解析で開けます。')
  const fields=new Map()
  for(const m of comment.matchAll(/(?:^|\s)(Lattice|pbc|Properties)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/gi))
    fields.set(m[1].toLowerCase(),m[2]??m[3]??m[4])
  const lattice=fields.get('lattice')??null,pbc=fields.get('pbc')??null,properties=fields.get('properties')??null
  const finite=allowFinite&&(pbc===null?lattice===null:/^(?:F|false|0)(?:\s+(?:F|false|0)\s+(?:F|false|0))?$/i.test(pbc.trim()))
  if(!finite&&pbc!==null&&!/^(?:T|true|1)(?:\s+(?:T|true|1)\s+(?:T|true|1))?$/i.test(pbc.trim()))
    throw Error('周期結晶には3方向の周期境界が必要です。非周期 XYZ は MD の軌跡ファイル解析で開けます。')
  let base
  if(!finite&&lattice!==null){
    const v=lattice.trim().split(/\s+/).map(numeric)
    if(v.length!==9)throw Error('拡張 XYZ の Lattice に格子ベクトルの9成分を指定してください。')
    base=[v.slice(0,3),v.slice(3,6),v.slice(6)]
  }else if(parameters.trim()){
    const v=parameters.trim().split(/[\s,，]+/)
    if(v.length!==3&&v.length!==6)throw Error('格子定数は3個または6個の数値で入力してください。')
    base=basis(v.length===3?[...v,90,90,90]:v)
  }
  let species=0,pos=1
  if(properties!==null){
    species=pos=-1
    const spec=properties.split(':')
    for(let j=0,col=0;j<spec.length;j+=3){
      const width=Number(spec[j+2])
      if(!Number.isSafeInteger(width)||width<1)throw Error('XYZ の Properties の列数を確認してください。')
      if(spec[j]==='species'&&width===1)species=col
      if(spec[j]==='pos'&&width===3)pos=col
      col+=width
    }
    if(species<0||pos<0)throw Error('拡張 XYZ の Properties に species と pos が必要です。')
  }
  const sites=rows.map(line=>{
    const v=line.trim().split(/\s+/)
    const p=[0,1,2].map(i=>numeric(v[pos+i]))
    return {s:element(v[species]??''),p:base?fraction(base,p):p}
  })
  if(finite)return {base:null,atoms:sites}
  if(!base)throw Object.assign(Error('XYZ に格子情報がありません。周期セルの格子定数を入力してください。'),{code:'xyz-cell'})
  const model=cell(base,sites,null,'XYZ','XYZ の直交座標（Å）を分率座標に変換。')
  if(model.atoms.length!==n)throw Error('XYZ の原子が周期的に重なります。格子定数を確認してください。')
  return model
}
export function parse(text,parameters='') {
  if(text.includes('\0'))throw Error('テキスト形式の構造ファイルを選択してください。')
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  if(/^\s*(?:data_|_cell_length_)/im.test(text))return cif(text)
  if(/^\s*\d+[ \t]*\n(?:[^\n]*(?:Lattice|Properties)\s*=|[^\n]*\n[ \t]*[a-z])/i.test(text))return xyz(text,parameters)
  // Keep a valid blank POSCAR title, but tolerate a blank line before a named title.
  if(/^\s*\n\s*[a-z]/i.test(text))text=text.trimStart()
  return poscar(text)
}
