import { test } from 'node:test'
import assert from 'node:assert/strict'
import { units, numberOf, magnetic, wall, skin, composition } from '../.vitepress/theme/tools/physics.mjs'
import { weights } from '../.vitepress/theme/tools/weights.mjs'

function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(Math.abs(expected), 1),
    actual + ' ≠ ' + expected)
}

test('体積磁化と質量磁化を密度で換算し、符号とゼロを保つ', () => {
  const density = 7.8 * units.density['g/cm³']
  const value = Object.fromEntries(magnetic('M', -100, 'emu/g', density))
  close(value['emu/cm³'], -780)
  close(value['A/m'], -780000)
  close(value['μ₀M (T)'], -0.980176908)
  close(value['A·m²/kg'], -100)
  assert.ok(magnetic('M', 0, 'A/m').every(([, n]) => n === 0))
  for (const unit of ['emu/g', 'A·m²/kg']) {
    assert.deepEqual(magnetic('M', -1, unit), [['emu/g', -1], ['A·m²/kg', -1]])
    assert.throws(() => magnetic('M', 1, unit, 0))
  }
  assert.throws(() => magnetic('M', 1, 'A/m', 0))
})

test('磁場と磁束密度の換算を分離し、各単位の逆変換で元の値に戻る', () => {
  const H = Object.fromEntries(magnetic('H', 1, 'kOe'))
  close(H['A/m'], 79577.47154594767)
  close(H['μ₀H (T)'], 0.1)
  close(Object.fromEntries(magnetic('B', 1, 'T')).G, 10000)
  assert.throws(() => magnetic('H', 1, 'G'))
  for (const kind of ['M', 'B', 'H']) {
    const base = Object.keys(units[kind])[0]
    for (const [unit, n] of magnetic(kind, 2.5, base, 7800)) {
      close(Object.fromEntries(magnetic(kind, n, unit, 7800))[base], 2.5)
    }
  }
})

test('180°磁壁と静磁交換長を SI と CGS の両入力で照合する', () => {
  for (const [A, K, Ms] of [
    [1e-11, 1e5, 8e5],
    [1e-6 * units.A['erg/cm'], 1e6 * units.K['erg/cm³'], 800 * units.Ms['emu/cm³']]
  ]) {
    const result = wall(A, K, Ms)
    close(result[0][1], 10 * Math.PI)
    close(result[1][1], 4.986778505)
    close(result[2][1], 10)
    close(result[3][1], 4)
  }
  for (const args of [[-1, 1, 1], [1, 0, 1], [1, 1, 0]]) assert.throws(() => wall(...args))
})

test('銅の表皮深さ、周波数・比透磁率への依存性を照合する', () => {
  const rho = 1.724 * units.rho['μΩ·cm']
  const depth = skin(1e6, rho, 1)[0][1]
  close(depth, 66.082849628)
  close(skin(100e6, rho, 1)[0][1], depth / 10)
  close(skin(1e6, rho, 4)[0][1], depth / 2)
  assert.throws(() => skin(0, rho, 1))
  assert.throws(() => skin(1, -1, 1))
  assert.throws(() => skin(1, rho, 0))
})

test('元素組成を正規化し、全84元素をまとめて往復変換する', () => {
  const rows = Object.keys(weights).map((symbol, i) => ({ symbol, amount: i + 1 }))
  assert.equal(rows.length, 84)
  const mass = composition(rows, 'at.%')
  close(mass.reduce((sum, [, n]) => sum + n, 0), 100)
  const atomic = composition(mass.map(([symbol, amount]) => ({ symbol, amount })), 'wt.%')
  atomic.forEach(([, n], i) => close(n, 100 * (i + 1) / 3570))
  const alloy = composition([{ symbol: 'Fe', amount: 3 }, { symbol: 'Ni', amount: 1 }], 'at.%')
  close(alloy[0][1], 74.055819792)
})

test('組成の重複、負値、全成分ゼロ、数値の誤記を受け付けない', () => {
  const fe = { symbol: 'Fe', amount: 1 }
  assert.throws(() => composition([fe, fe], 'wt.%'))
  assert.throws(() => composition([{ symbol: 'Tc', amount: 1 }], 'wt.%'))
  for (const amount of [0, -1, '']) assert.throws(() => composition([{ ...fe, amount }], 'at.%'))
  for (const s of ['NaN', '1e400', '', '0xff', '3kg', '1e']) assert.throws(() => numberOf(s, '値'))
  assert.equal(numberOf('-1.2e-3', '値'), -0.0012)
})
