// xray-data.json is in atomic-number order: [symbol, edge energies, emission energies], in eV.
// K–M edges: XrayDB 4.6.2, xraydb.sqlite v10.0, xray_levels.absorption_edge (CC0).
// Lines: X-Ray Data Booklet, Table 1-2, columns in lines order. Blanks and dashes are omitted.
// https://xraypy.github.io/XrayDB/dbschema.html   https://xdb.lbl.gov/Section1/Table_1-2.pdf
const names = (
  '水素 ヘリウム ' +
  'リチウム ベリリウム ホウ素 炭素 窒素 酸素 フッ素 ネオン ' +
  'ナトリウム マグネシウム アルミニウム ケイ素 リン 硫黄 塩素 アルゴン ' +
  'カリウム カルシウム スカンジウム チタン バナジウム クロム マンガン 鉄 コバルト ニッケル 銅 亜鉛 ガリウム ゲルマニウム ヒ素 セレン 臭素 クリプトン ' +
  'ルビジウム ストロンチウム イットリウム ジルコニウム ニオブ モリブデン テクネチウム ルテニウム ロジウム パラジウム 銀 カドミウム インジウム スズ アンチモン テルル ヨウ素 キセノン ' +
  'セシウム バリウム ランタン セリウム プラセオジム ネオジム プロメチウム サマリウム ユウロピウム ガドリニウム テルビウム ジスプロシウム ホルミウム エルビウム ツリウム イッテルビウム ルテチウム ' +
  'ハフニウム タンタル タングステン レニウム オスミウム イリジウム 白金 金 水銀 タリウム 鉛 ビスマス ポロニウム アスタチン ラドン ' +
  'フランシウム ラジウム アクチニウム トリウム プロトアクチニウム ウラン ネプツニウム プルトニウム アメリシウム キュリウム バークリウム カリホルニウム アインスタイニウム フェルミウム メンデレビウム ノーベリウム ローレンシウム ' +
  'ラザホージウム ドブニウム シーボーギウム ボーリウム ハッシウム マイトネリウム ダームスタチウム レントゲニウム コペルニシウム ニホニウム フレロビウム モスコビウム リバモリウム テネシン オガネソン'
).split(' ')

const orbitals = {
  K:'1s', L1:'2s', L2:'2p₁/₂', L3:'2p₃/₂', M1:'3s', M2:'3p₁/₂', M3:'3p₃/₂',
  M4:'3d₃/₂', M5:'3d₅/₂', N4:'4d₃/₂', N5:'4d₅/₂', N7:'4f₇/₂'
}
const lines = {
  Ka1:['Kα₁','L3','K'], Ka2:['Kα₂','L2','K'], Kb1:['Kβ₁','M3','K'],
  La1:['Lα₁','M5','L3'], La2:['Lα₂','M4','L3'], Lb1:['Lβ₁','M4','L2'],
  Lb2:['Lβ₂','N5','L3'], Lg1:['Lγ₁','N4','L2'], Ma1:['Mα₁','N7','M5']
}
const shell = key => key.replace(/\d/g, d => '₀₁₂₃₄₅₆₇'[d])
function position(z) {
  if (z>=57 && z<=71) return [8,z-54]
  if (z>=89 && z<=103) return [9,z-86]
  const row = [2,10,18,36,54,86,118].findIndex(last => z<=last)+1
  let col = z - [0,2,10,18,36,54,86][row-1]
  if (z===2) col = 18
  if ((row===2 || row===3) && col>2) col+=10
  if (row>=6 && col>2) col-=14
  return [row,col]
}

export function periodicElement(symbol, i) {
  const z=i+1
  const [row,col]=position(z)
  return { symbol,z,row,col,name:names[i] }
}

export function elementData([symbol,edges,emission], i) {
  const atom=periodicElement(symbol,i)
  const {z}=atom
  const levels=Object.entries(edges).map(([id,energy]) =>
    ({id,energy,label:shell(id),orbital:orbitals[id]}))
  const rays=Object.entries(emission).map(([id,energy]) => {
    const [name,from,to]=lines[id]
    // For light elements the emitting states can be bands, not resolved atomic subshells.
    const valence = (z<=9 && id==='Ka1') || (z<=12 && id==='Kb1') || (z===20 && to.startsWith('L'))
    return { id,energy,to,label:z<=9 ? 'Kα' : name,
      source:valence ? '価電子帯' : shell(from), orbital:valence ? '' : orbitals[from],
      target:shell(to) }
  })
  return { ...atom,levels,rays }
}

export function selection(element, edgeId, rayId) {
  const edge=element.levels.find(e=>e.id===edgeId) ?? element.levels[0]
  const matches=element.rays.filter(r=>r.to===edge?.id)
  return { edge, ray:matches.find(r=>r.id===rayId) ?? matches[0] }
}
export const energyText = (value,unit) =>
  Number((unit==='keV' ? value/1000 : value).toFixed(6)).toString()
