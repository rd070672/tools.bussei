import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeEnglish,configureSentences,japanese} from '../.vitepress/theme/english/words.mjs'

const read=name=>readFileSync(new URL('../.vitepress/theme/english/'+name,import.meta.url),'utf8')
const forms=JSON.parse(read('sentences.json'))
const dict={...JSON.parse(read('translations.mjs').slice('export default '.length)),...JSON.parse(read('labels.json'))}
configureSentences(forms)
const missed=[]
const translate=makeEnglish(dict,key=>missed.push(key))

test('値の入る文の英訳は、すべての値を1回以上使い日本語を含まない',()=>{
 for(const [form,out] of Object.entries(forms)){
  const count=form.split(/\{#?\}/).length-1
  assert.deepEqual([...new Set([...out.matchAll(/\$(\d)/g)].map(m=>+m[1]))].sort(),Array.from({length:count},(_,i)=>i+1),form)
  assert.ok(!japanese.test(out),form)
 }
})
test('値を変えずに文を訳し、値が日本語なら値も訳す',()=>{
 assert.equal(translate('表示中の原子 #59 と F240 を使う'),'Use the displayed atom #59 and F240')
 assert.equal(translate('合成可能な J は 1/2 から 5/2 まで 1 刻みです。'),'J runs from 1/2 to 5/2 in steps of 1.')
 assert.equal(translate('　膜面 ↑　圧縮　−120 MPa').trim(),'Film side ↑ Compression −120 MPa')
 assert.equal(translate('時間を重ねる'),'Overlay '+translate('時間'))
 assert.equal(translate('候補 1　ペロブスカイト型 SrTiO₃ (Pm-3m)'),'Candidate 1 Perovskite SrTiO₃ (Pm-3m)')
 assert.deepEqual(missed,[])
})
test('訳せない値を含む文は、一部だけ訳さず未翻訳として報告する',()=>{
 missed.length=0
 const text='未知語甲を重ねる'
 assert.equal(translate(text),text)
 assert.deepEqual(missed,[text])
})
