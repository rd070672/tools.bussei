import test from 'node:test'
import assert from 'node:assert/strict'
import { cycle,disk,flipStep,mesh } from '../.vitepress/theme/tools/magnetics.mjs'
import { turn,validate } from '../.vitepress/theme/tools/ask/planner.mjs'

const initial=Object.freeze({...cycle,steps:disk.steps})
const ask=(...questions)=>questions.reduce((last,q)=>turn(q,initial,last),undefined)
const goal='Fe で磁化反転を計算したい'
const ready=()=>ask(goal,'直径96 nm','膜厚 3 nm','2 T')
test('目的、材料、面内寸法、膜厚、磁場を聞き取る',()=>{
  let state
  for (const [q,need] of [['シミュレーションしたい','goal'],['円盤の磁化反転','material'],['Fe','size'],['直径96 nm','size'],['膜厚3 nm','field']]) {
    state=turn(q,initial,state)
    assert.equal(state.draft.need,need)
    assert.ok(!state.proposal && !state.action)
    assert.equal(turn('それでお願いします',initial,state).action,undefined)
  }
  assert.deepEqual(turn('2000 mT',initial,state).proposal,ready().proposal)
})
test('設定案は本体の上限を満たし、総時間と磁場切替を保持する',()=>{
  const a=ready(),p=a.proposal
  assert.equal(p.material,'Fe')
  assert.equal(p.n,32)
  assert.equal(mesh(p).dx,3)
  assert.ok(p.dt<=mesh(p).limit)
  assert.equal(p.dt*p.steps,168)
  assert.equal(flipStep(p)*p.dt,33.6)
  assert.ok(a.changes.length>0)
  assert.equal(initial.n,12)
  assert.equal(turn('それでお願いします。',initial,a).action,'apply')
  assert.equal(turn('その条件でお願いします',initial,a).action,'apply')
  for(const q of ['キャンセル','はい','お願いしますか？','それでお願いしますが、入力しないで','それでお願いします。計算も開始して']) {
    assert.ok(!turn(q,initial,a).action)
  }
  assert.ok(!turn('それでお願いします',initial,turn('キャンセル',initial,a)).action)
})
test('提案後の訂正は新しい案を確認するまで保留する',()=>{
  const a=turn('膜厚を 2 nm に変更して',initial,ready())
  assert.equal(a.proposal.t,2)
  assert.ok(!a.action)
  const b=turn('分割数を 24 にして',initial,a)
  assert.ok(!b.proposal)
  assert.match(b.text,/交換長/)
  assert.equal(turn('分割数を 40 にして',initial,b).proposal.n,40)
})
test('正弦波、一定磁場、渦の設定が別々のモードになる',()=>{
  const a=ask('Ni で磁歪を計算したい','正弦波 1 GHz','36 × 24 × 3 nm','400 mT').proposal
  assert.ok(a.elastic && a.sine && !a.reverse)
  assert.equal(a.hx,400)
  assert.equal(validate(a).dt*validate(a).steps,1000)
  const b=ask('Fe で磁歪を計算したい','一定磁場','96 × 64 × 3 nm','800 mT').proposal
  assert.ok(b.elastic && !b.sine && !b.reverse)
  assert.equal(b.hy,800)
  const c=ask('円盤の渦に横磁場をかける','パーマロイ','96 × 96 × 4 nm','25 mT').proposal
  assert.equal(c.start,'vortex')
  assert.equal(c.hx,25)
  assert.equal(ask('磁化曲線を計算したい').draft.goal,'loop')
})
test('不正な値や未対応の材料・条件では入力案を出さない',()=>{
  for(const q of ['CoFeBで磁化反転を計算したい','FeとNiで磁化反転を計算したい','膜厚を10 nmにして','膜厚を1 µmにして','時間刻みを1 psにして','分割数を257にして','分割数を12.3にして','Feで熱揺らぎを見たい','基板拘束で磁歪を計算したい','Feで磁化反転を計算したい 直径90 nm 膜厚2 nm 3 T','Feで磁化反転を計算したい 直径90 nm 膜厚2 nm 100mT 300mT']) {
    const a=ask(q)
    assert.ok(!a.proposal && !a.action,q)
  }
})
test('既存値の部分変更は無関係の条件に触れない',()=>{
  const p=ask('膜厚を2 nmにして').proposal
  assert.deepEqual(p,{...initial,t:2})
  const a=ask('Feで磁化反転を計算したい 直径96nm 膜厚3nm 2 T')
  assert.deepEqual(a.proposal,ready().proposal)
})
test('資料の提示、数値回答、現在の警告は設定を変えない',()=>{
  const a=ask('FFTでゼロ埋めする理由は？')
  assert.match(a.text,/折り返し相互作用/)
  assert.match(a.refs[0][1],/^https:\/\/notes.bussei.jp/)
  assert.match(ask('パーマロイの交換定数は？','Niでは？').text,/9 pJ\/m/)
  const warning=turn('警告の原因は？',{...initial,t:10})
  assert.match(warning.text,/厚さ方向/)
  assert.ok(!a.action && !a.proposal && !warning.proposal)
})
