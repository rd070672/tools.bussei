import records from './jarvis.json' with {type:'json'}
import {parameters} from './cell.mjs'

// K. Choudhary, JARVIS-DFT 3D v11, CC BY 4.0. All sites of the source cell
// are explicit. Applying the original space group again would duplicate sites.
const labels={delafossite:'デラフォサイト','max-phase':'MAX相','tmd-bulk':'TMD','ruddlesden-popper':'RP相'}
export const jarvisSamples=records.map(([formula,family,kind,jid,sg,base,sites])=>[
  labels[family]+' '+kind+' '+jid+' '+formula,1,parameters(base),sites,
  'JARVIS-DFT 計算構造。原資料の空間群は '+sg+'。全座標を P1 で入力しています。',
  {jid,sg,family}
])
export function jarvisCredit(jid){
  return jid+' | K. Choudhary, JARVIS-DFT 3D https://doi.org/10.6084/m9.figshare.6815699.v11 | https://creativecommons.org/licenses/by/4.0/ | Bussei Tools: fractional coordinates, cell/site edits possible'
}
