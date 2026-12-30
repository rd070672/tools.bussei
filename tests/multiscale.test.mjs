import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { tools } from '../.vitepress/theme/tools/menu.mjs'
import { models, methods, modelForHash, simulatorFor } from '../.vitepress/theme/tools/multiscale.mjs'
import translations from '../.vitepress/theme/english/translations.mjs'
import labels from '../.vitepress/theme/english/labels.json' with { type: 'json' }

test('連成計算の入口と各組合せの共有 URL', () => {
  assert.equal(tools.filter(t => t.link === '/tools/multiscale').length, 1)
  assert.deepEqual(models.map(m=>m.name),['第一原理MD', '第一原理フェーズフィールド', '第一原理FEM', '第一原理LLG', 'MD×フェーズフィールド', 'MD×FEM', 'フェーズフィールドFEM', 'フェーズフィールドLLG', 'MD×MC', 'MC×PF', 'MC×FEM'])
  assert.equal(new Set(models.map(m => m.pair)).size, models.length)
  for (const m of models) {
    assert.equal(modelForHash('#' + m.id), m)
    const [a, b] = m.id.split('-')
    const prefix = a.toUpperCase() + ' x ' + b.toUpperCase() + ' | '
    assert.equal(m.label, prefix + m.title)
    assert.equal(translations[m.label], prefix + (labels[m.title] ?? translations[m.title]))
    assert.equal(readFileSync('src/tool-' + m.id + '.md','utf8').match(/^title: (.*)$/m)[1],m.label)
    assert.equal(m.left, methods[a])
    assert.equal(m.right, methods[b])
    assert.notEqual(m.left, m.right)
    for (const key of ['topic', 'title', 'example', 'outgoing', 'incoming', 'sample', 'update', 'check']) {
      assert.ok(m[key]?.trim(), m.id + ' ' + key)
      assert.ok((labels[m[key]] ?? translations[m[key]])?.trim(), m.id + ' English ' + key)
    }
    assert.notEqual(m.outgoing, m.incoming)
  }
  assert.equal(modelForHash(''), models[0])
  assert.equal(modelForHash('#unknown').id, 'dft-md')
})

test('単独の計算ページは連成計算の実行先にならない', () => {
  const m = modelForHash('#md-pf')
  assert.equal(simulatorFor(m, [{link:'/tools/md'}, {link:'/tools/phase-field'}]), undefined)
  assert.equal(simulatorFor(m, [{link:'/tools/md-pf'}]), '/tools/md-pf')
  for (const item of models) {
    const path = simulatorFor(item, tools)
    if (path) assert.ok(existsSync('src/tool-' + item.id + '.md'))
  }
})
