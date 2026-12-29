import { weights } from './weights.mjs'

// 単位ごとの倍率は、入力値を SI に直すときに掛ける数。
export const mu0 = 4 * Math.PI * 1e-7
const magnetization = { 'kA/m': 1e3, 'A/m': 1, 'MA/m': 1e6, 'emu/cm³': 1e3 }
export const units = {
  M: { ...magnetization, 'μ₀M (T)': 1 / mu0, 'emu/g': null, 'A·m²/kg': null },
  H: { 'kA/m': 1e3, 'A/m': 1, Oe: 1e3 / (4 * Math.PI), kOe: 1e6 / (4 * Math.PI),
    'μ₀H (mT)': 1e-3 / mu0, 'μ₀H (T)': 1 / mu0 },
  B: { T: 1, mT: 1e-3, 'μT': 1e-6, G: 1e-4, kG: 0.1 },
  density: { 'g/cm³': 1e3, 'kg/m³': 1 },
  A: { 'pJ/m': 1e-12, 'J/m': 1, 'erg/cm': 1e-5 },
  K: { 'kJ/m³': 1e3, 'MJ/m³': 1e6, 'J/m³': 1, 'erg/cm³': 0.1 },
  Ms: { ...magnetization, 'μ₀Mₛ (T)': 1 / mu0 },
  f: { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9 },
  rho: { 'μΩ·cm': 1e-8, 'nΩ·m': 1e-9, 'Ω·m': 1 },
  sigma: { 'MS/m': 1e6, 'S/m': 1 },
  mur: { '無次元': 1 }, er: { '無次元': 1 }
}

export function numberOf(input, label) {
  const s = String(input).trim().replaceAll('−', '-')
  const n = Number(s)
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) || !Number.isFinite(n)) {
    throw new Error(label + 'に数値を入力してください。')
  }
  return n
}

function positive(value, label) {
  if (!(value > 0) || !Number.isFinite(value)) throw new Error(label + 'は正の有限な値にしてください。')
  return value
}

export function magnetic(kind, value, unit, density) {
  const factors = units[kind]
  if (!Object.hasOwn(factors, unit)) throw new Error('測定量と単位を確認してください。')
  if (density != null) positive(density, '密度')
  if (factors[unit] === null && density == null) {
    return [['emu/g', value], ['A·m²/kg', value]]
  }
  const scale = factors[unit] ?? density
  const si = value * scale
  return Object.entries(factors)
    .filter(([, factor]) => factor !== null || density != null)
    .map(([name, factor]) => [name, si / (factor ?? density)])
}

export function wall(A, K, Ms) {
  const delta = Math.sqrt(positive(A, '交換スティフネス') / positive(K, '有効異方性定数'))
  const exchange = Math.sqrt(2 * A / mu0) / positive(Ms, '飽和磁化')
  return [
    ['磁壁幅 δ', Math.PI * delta * 1e9, 'nm'],
    ['静磁交換長', exchange * 1e9, 'nm'],
    ['磁壁幅パラメータ Δ', delta * 1e9, 'nm'],
    ['磁壁エネルギー密度', 4 * Math.sqrt(A * K) * 1e3, 'mJ/m²']
  ]
}

export function skin(f, rho, mur, er=1) {
  const good = Math.sqrt(positive(rho, '抵抗率') / (Math.PI * mu0 * positive(mur, '比透磁率') * positive(f, '周波数')))
  // gamma² = i omega mu (sigma + i omega epsilon). Rationalize the
  // attenuation coefficient to avoid cancellation in low-loss media.
  const omega=2*Math.PI*f, mu=mu0*mur, ratio=omega*8.8541878128e-12*positive(er,'比誘電率')*rho
  const q=Math.sqrt(Math.hypot(1,ratio)+ratio),depth=good*q,beta=q/good,alpha=1/depth
  const z=omega*mu/(alpha**2+beta**2)
  return [
    ['表皮深さ δ', depth * 1e6, 'μm'],
    ['ミリメートル換算', depth * 1e3, 'mm'],
    ['ナノメートル換算', depth * 1e9, 'nm'],
    ['減衰定数 α',alpha,'Np/m'],['位相定数 β',beta,'rad/m'],['媒質内波長',2*Math.PI/beta,'m'],
    ['波動インピーダンス 実部',z*beta,'Ω'],['波動インピーダンス 虚部',z*alpha,'Ω'],
    ['変位電流と伝導電流の比',ratio,'—'],['良導体近似の過小評価',100*(q-1)/q,'%']
  ]
}

export function composition(rows, basis) {
  const seen = new Set()
  const amounts = rows.map(({ symbol, amount }) => {
    if (!Object.hasOwn(weights, symbol)) throw new Error('元素を選択してください。')
    if (seen.has(symbol)) throw new Error(symbol + ' が重複しています。1行にまとめてください。')
    seen.add(symbol)
    const value = numberOf(amount, symbol + ' の組成')
    if (value < 0) throw new Error('組成は 0 以上の値にしてください。')
    return basis === 'at.%' ? value * weights[symbol] : value / weights[symbol]
  })
  const sum = positive(amounts.reduce((a, b) => a + b, 0), '組成の合計')
  return rows.map(({ symbol }, i) => [symbol, amounts[i] / sum * 100, basis === 'at.%' ? 'wt.%' : 'at.%'])
}
