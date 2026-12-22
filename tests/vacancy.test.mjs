import test from 'node:test'
import assert from 'node:assert/strict'
import { basis, cell, standard, primitive, supercell } from '../src/public/tools/crystal/cell.mjs'
import { suggest, ternaries } from '../src/public/tools/crystal/positions.mjs'
import { vacancyGroups, withVacancies } from '../src/public/tools/crystal/vacancy.mjs'
import { raster } from '../src/public/tools/crystal/render.mjs'
import { exportCIF, exportPOSCAR } from '../src/public/tools/crystal/export.mjs'
import { parse } from '../src/public/tools/crystal/parse.mjs'

function example([name,n,[a,c],sites]) {
  const flat=sites.map(([s,...p])=>({s,p}))
  return cell(basis([a,a,c??a,90,90,c?120:90]),flat,standard[n-1].ops,name)
}
const counts=(model,split=false)=>Object.fromEntries(
  [...vacancyGroups(model,split)].map(([k,v])=>[k,v.length]))
const mother=example(ternaries[0])
const large=supercell(mother,[2,2,2])
const rates=values=>new Map(Object.entries(values))
const positions=list=>list.map(a=>a.s+' '+a.p.map(v=>v.toFixed(10)).join(' ')).sort()

test('三元系の対称操作、原始胞、元素順を変えたときの自動座標',()=>{
  const expected=[
    {Ba:1,Ti:1,O:3},{K:1,Ta:1,O:3},{Co:8,Mn:4,Si:4},{Ni:4,Mn:4,Sb:4},{Mn:3,Ga:1,N:1}
  ]
  for(const [i,entry] of ternaries.entries()){
    const [,n,lengths,sites]=entry
    const model=example(entry)
    const suggested=suggest(standard[n-1],Object.keys(expected[i]).reverse())
    assert.deepEqual(suggested.sites,sites)
    assert.deepEqual(suggested.lengths,lengths)
    assert.deepEqual(counts(model),expected[i])
    assert.equal(primitive(model).atoms.length,[5,5,4,3,5][i])
  }
})
test('酸素欠損率をセル展開後に丸めて母構造を保持する',()=>{
  const {model,stats}=withVacancies(large,rates({O:10}))
  assert.deepEqual(stats[2],{key:'O',total:24,rate:10,count:2})
  assert.deepEqual(counts(model),{Ba:8,Ti:8,O:22})
  assert.equal(new Set(model.vacancies).size,2)
  assert.equal(new Set([...model.atoms,...model.vacancies]).size,40)
  assert.equal(large.atoms.length,40)
  assert.equal(withVacancies(mother,rates({O:1})).model.vacancies.length,0)
  assert.equal(withVacancies(mother,rates({O:50})).model.vacancies.length,2)
  assert.equal(withVacancies(large,rates({O:0})).model.atoms.length,40)
})
test('O1、O2 を区別し、再配置と複数の欠損率を独立に扱う',()=>{
  assert.deepEqual(counts(mother,true),{Ba:1,Ti:1,O1:1,O2:2})
  const unit=withVacancies(mother,rates({O2:50}),1,true).model
  assert.deepEqual(counts(unit,true),{Ba:1,Ti:1,O1:1,O2:1})
  const select=(seed,extra={})=>withVacancies(large,rates({O2:25,...extra}),seed,true).model.vacancies
  const sameSite=list=>list.filter(a=>a.s==='O'&&a.site===2)
  assert.equal(select(1).length,4)
  assert.deepEqual(select(1),select(1))
  assert.notDeepEqual(positions(select(1)),positions(select(2)))
  assert.deepEqual(sameSite(select(1,{O1:25,Ba:25})),select(1))
  assert.equal(select(1,{O1:25,Ba:25}).length,8)
  assert.deepEqual(counts(primitive(large),true),counts(mother,true))
})
test('BaTiO₃ の O2 欠損を 5×5×1 の 50 サイトに適用する',()=>{
  const input=supercell(mother,[5,5,1])
  const {model}=withVacancies(input,rates({O2:16}),1,true)
  assert.deepEqual(counts(model,true),{Ba:25,Ti:25,O1:25,O2:42})
  assert.equal(model.vacancies.length,8)
})

test('対称操作を持つ CIF の独立位置を区別し、同じ元素の重複点を除く',()=>{
  const input=parse(`data_test
_cell_length_a 3
_cell_length_b 3
_cell_length_c 6
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
_space_group_IT_number 2
loop_
_atom_site_label
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
Fe1 0 0 0
Fe2 0 0 0.21
Fe3 0 0 0.79
Ga1 0.5 0.5 0.5`)
  assert.deepEqual(counts(input,true),{Fe1:1,Fe2:2,Ga:1})
  const result=withVacancies(input,rates({Fe2:50}),1,true)
  assert.equal(result.model.vacancies[0].site,2)
  assert.equal(result.model.atoms.length,3)
})

test('欠損後の CIF と POSCAR には残っている原子の位置だけを記録する',()=>{
  const model=withVacancies(large,rates({O:10,Ba:100,Ti:12.5}),3).model
  for(const serialize of [exportCIF,exportPOSCAR]){
    const copy=parse(serialize(model))
    assert.deepEqual(counts(copy,true),{Ti:7,O:22})
    assert.deepEqual(positions(copy.atoms),positions(model.atoms))
    assert.equal(withVacancies(copy,rates({O:10})).model.atoms.length,27)
  }
  assert.match(exportPOSCAR(model),/Ti O\n7 22\nDirect/)
})
test('不正な欠損率、配置番号、全原子の消去を拒否する',()=>{
  for(const O of [NaN,-1,100.1,Infinity])
    assert.throws(()=>withVacancies(mother,rates({O})),/欠損率/)
  for(const seed of [NaN,0,1.1,1000000])
    assert.throws(()=>withVacancies(mother,rates({}),seed),/配置番号/)
  assert.throws(()=>withVacancies(mother,rates({O:99,Ti:99,Ba:99})),/すべて/)
})

test('層ごとの規則配置は方向を選べて原子順と乱数に依存しない',()=>{
  const input=supercell(mother,[4,4,4])
  for(const axis of [0,1,2]){
    const pick=(atoms,seed)=>withVacancies({...input,atoms},rates({Ba:50}),seed,true,'ordered',axis).model.vacancies
    const holes=pick(input.atoms,1)
    assert.equal(holes.length,32)
    assert.deepEqual([...new Set(holes.map(a=>a.p[axis]))],[0,.5])
    assert.deepEqual(positions(holes),positions(pick([...input.atoms].reverse(),55)))
  }
  assert.equal(withVacancies(input,rates({O2:12}),1,true,'ordered').model.vacancies.length,15)
})
test('部分占有の CIF は再読込とセル変換で占有率を保持する',()=>{
  const {model,stats}=withVacancies(mother,rates({O1:20,O2:100}),1,true,'average')
  assert.equal(stats.find(r=>r.key==='O1').count,.2)
  assert.equal(model.vacancies.length,2)
  assert.equal(model.atoms.find(a=>a.s==='O').occ,.8)
  assert.throws(()=>exportPOSCAR(model),/部分占有/)
  const copy=primitive(supercell(parse(exportCIF(model)),[2,1,1]))
  assert.equal(copy.atoms.find(a=>a.s==='O').occ,.8)
  assert.equal(withVacancies(copy,rates({O:50}),1,false,'average').model.atoms.find(a=>a.s==='O').occ,.4)
  assert.throws(()=>withVacancies(mother,rates({Ba:100,Ti:100,O:100}),1,false,'average'),/すべて/)
})

test('部分占有の球は元素色を保ち、空孔率に比例する面積を白い扇形で示す',()=>{
  const size=200,center=99.5
  function draw(occ){
    const data=new Uint8ClampedArray(size*size*4)
    const view=raster({createImageData:()=>({data})},size,size,false)
    view.sphere([center,center,0],100,[240,68,72],occ)
    return data
  }
  const full=draw(1)
  for(const occ of [.9,.7,.5,.4,.1]){
    const pixels=draw(occ)
    let white=0,total=0
    for(let i=0;i<pixels.length;i+=4){
      if(full[i]<full[i+1])continue // background
      total++
      if(pixels[i]===pixels[i+1]&&pixels[i+1]===pixels[i+2])white++
      else assert.equal(pixels[i+1],full[i+1])
    }
    assert.ok(Math.abs(white/total-(1-occ))<.002)
  }
})
