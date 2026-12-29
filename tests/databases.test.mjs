import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../.vitepress/theme/tools/elements.json' with {type:'json'}
import table from '../.vitepress/theme/tools/janaf.json' with {type:'json'}
import binding from '../.vitepress/theme/tools/binding.json' with {type:'json'}
import {readElements,mapProperty,properties} from '../.vitepress/theme/tools/element-properties.mjs'
import {references,levels,search} from '../.vitepress/theme/tools/xps.mjs'
import {families, filterProducts, presets, reaction, compare, csv, bounds, series} from '../.vitepress/theme/tools/ellingham.mjs'
import {symbols} from '../src/public/tools/crystal/cell.mjs'

const elements=readElements(data)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
test('全元素の物性分布と欠測の扱い',()=>{
  assert.deepEqual(elements.map(a=>a.symbol),symbols)
  const melting=mapProperty(elements,'melt').elements
  assert.equal(melting[25].reading,'1811')
  assert.equal(melting[1].reading,'—')
  assert.ok(melting[25].caption.includes('1811 K'))
  const fe=elements[25]
  assert.deepEqual([fe.mass,fe.melt,fe.density,fe.rho,fe.heat],[55.845,1811,7.874,9.61e-8,80])
  assert.equal(elements[5].melt,null)
  assert.equal(elements[117].mass,null)
  for(const [key] of properties) {
    const map=mapProperty(elements,key)
    assert.ok(map.max>map.min)
    for(const atom of map.elements) {
      assert.equal(atom.missing,atom[key]==null)
      assert.ok(atom.reading.length<=7)
      if(!atom.missing)assert.ok(Number.isFinite(Number(atom.reading)))
      assert.doesNotMatch(atom.tile,/NaN|Infinity/)
    }
  }
})
test('単体表の範囲、軌道と励起源、化学状態の逆引き',()=>{
  assert.deepEqual(Object.keys(binding),symbols.slice(0,92))
  const atoms=elements.map(a=>({...a,lines:levels(binding,a.symbol,1486.6),chemical:references(a.symbol)}))
  assert.equal(atoms.filter(a=>a.chemical.rows.length).length,23)
  assert.equal(references('Zr').rows[1].low,182.3)
  assert.equal(references('Hf').rows[1].low,18.3)
  const lines=atoms.flatMap(a=>a.lines)
  assert.equal(lines.length,772)
  for(const l of lines)assert.ok(l.low>0 && l.low<1486.6 && l.orbital)
  assert.equal(atoms[25].lines.find(l=>l.orbital==='2p₃/₂').low,706.8)
  assert.equal(atoms[78].lines.find(l=>l.orbital==='4f₇/₂').low,84)
  assert.equal(atoms[11].lines[0].low,1303)
  assert.ok(levels(binding,'Mg',1253.6).every(l=>l.low<1253.6))
  assert.ok(search(atoms,710.8,0,1486.6).some(r=>r.symbol==='Fe'&&r.name==='Fe₂O₃'))
  assert.ok(search(atoms,529.5,0,1486.6).some(r=>r.symbol==='O'&&r.high===530))
  assert.equal(search(atoms,1303,1,1253.6),null)
  assert.equal(search(atoms,710.8,-1,1486.6),null)
})
test('エリンガム図の原子基準と気体基準、補間と温度制限',()=>{
  const get=(id,t,b)=>reaction(table,id).value(t,b)
  close(get('HfO2',800,'gas'),-231.639*4.184+0.008314462618*800*Math.log(1.01325))
  close(get('VO2',800),-1153.807/4)
  close(get('FeS2',800,'gas'),get('FeS2',800))
  assert.equal(get('Ni3S4',1101),null)
  assert.match(csv([reaction(table,'HfO2')],'gas',1500).split('\r\n').at(-1),/^1200,/)
  close(get('FeO',800),-219.256)
  close(get('FeO',850,'gas'),-219.256-213.118)
  close(get('Al2O3',300,'gas'),-1581.696*2/3)
  close(get('TiO2',300),(-889.406+1.85/201.85*(889.406-852.157))/2)
  close(get('Fe4N',800),29.63)
  close(get('Fe2N',800,'gas'),58.9)
  close(get('Fe4N',900,'gas'),70.98)
  assert.equal(get('Fe4N',901),null)
  assert.equal(get('Fe2N',299),null)
  close(get('TiC',800,'gas'),get('TiC',800))
  assert.ok(Math.abs(get('Fe3C',800)-7.20)<0.01)
  assert.equal(get('Fe3C',1101),null)
  const rows=['Fe4N','FeO'].map(id=>reaction(table,id))
  const out=csv(rows,'atom',807)
  assert.match(out,/807,30.0402,/)
  assert.match(out,/1000,,-206.9550/)
})
test('B–N・B–C は BN と B₄C を選択し、NbC を含めない',()=>{
  for(const q of ['B-C','B–C','Ｂ－Ｃ','B − C'])assert.deepEqual(filterProducts(q).flatMap(g=>g.ids),['B4C'])
  assert.deepEqual(filterProducts('B-N').flatMap(g=>g.ids),['BN'])
  const rows=presets['B–N・B–C'].map(id=>reaction(table,id))
  const [bn,bc]=compare(rows,'atom',800,'BN')
  close(bn.g,-180.442)
  close(bc.g,-61.277)
  close(bn.value(800,'gas'),-360.884)
  close(bc.value(800,'gas'),-61.277)
  assert.equal(bc.delta,null)
})
test('全118反応の温度域と描画範囲',()=>{
  for(const [q,ids] of [['酸化鉄',['FeO','Fe0.947O','Fe3O4','Fe2O3']],['アルミナ',['Al2O3']],['窒化珪素',['Si3N4']],['鉄の硫化物',['Fe0.877S','FeS','FeS2']],['赤錆',['Fe2O3']]])
    assert.deepEqual(filterProducts(q).flatMap(g=>g.ids),ids)
  assert.equal(filterProducts('酸化鉄','N').length,0)
  assert.ok(filterProducts('Fe-O')[0].ids.includes('Fe3O4'))
  assert.deepEqual(filterProducts('HfO₂')[0].ids,['HfO2'])
  const ids=Object.values(families).flatMap(([, ...items])=>items)
  assert.equal(new Set(ids).size,118)
  for(const id of ids) {
    const r=reaction(table,id)
    assert.ok(r.limit<=1200)
    assert.equal(r.value(1201),null)
    assert.ok(families[r.kind].includes(id))
    for(const basis of ['atom','gas']) {
      const curves=series([r],basis)
      const axis=bounds(curves)
      for(const [,v] of curves[0].points)assert.ok(Number.isFinite(v)&&axis.low<v && v<axis.high)
    }
  }
})
