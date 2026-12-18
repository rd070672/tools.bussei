import test from 'node:test'
import assert from 'node:assert/strict'
import { basis, cell, det, groups, standard, primitive, supercell, cart, dot, viewDirection } from '../src/public/tools/crystal/cell.mjs'
import { parse, parseOperation } from '../src/public/tools/crystal/parse.mjs'

const salt = `data_example
_cell_length_a 5.640(2)
_cell_length_b 5.64
_cell_length_c 5.64
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
_space_group_name_H-M_alt 'F m -3 m'
loop_
_atom_site_label
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
Na1 0 0 0
Cl1 0.5 0.5 0.5`
const iron = `private BCC Fe
2.87
1 0 0
0 1 0
0 0 1
Fe
2
Selective dynamics
Cartesian
0 0 0 T T T
0.5 0.5 0.5 F F F`
const close = (x,y) => assert.ok(Math.abs(x-y)<1e-8, x+' ≠ '+y)

test('CIF の空間群を展開し、NaCl の慣用胞・原始胞・スーパーセルを比較する', () => {
  const input=parse(salt)
  const p=primitive(input)
  const s=supercell(input,[2,3,1])
  assert.equal(input.atoms.length,8)
  assert.equal(p.atoms.length,2)
  assert.equal(s.atoms.length,48)
  close(det(input.base),5.64**3)
  close(det(p.base),det(input.base)/4)
  close(det(s.base),det(input.base)*6)
  close(det(primitive(s).base),det(p.base))
  assert.throws(()=>supercell(input,[1,0,2]))
  assert.throws(()=>supercell(input,[20,20,20]))
})

test('CIF に明記された対称操作を優先し、特殊位置は一度だけ数える',()=>{
  const data=salt.replace('loop_', "loop_\n_symmetry_equiv_pos_as_xyz\n'x,y,z'\n'-x,-y,-z'\nloop_")
  assert.equal(parse(data).atoms.length,2)
  assert.equal(parse(data.replace('Na1 0','Na1 0.25')).atoms.length,3)
  assert.deepEqual(parseOperation('-y,x-y,z+1/3'),[0,-1,0,1,-1,0,0,0,1,0,0,4])
  assert.throws(()=>parseOperation('x,y,alert(1)'))
  assert.throws(()=>parse(salt.replace('Na1 0 0 0','Na1 0.5 0.5 0.5')))
  assert.throws(()=>parse(salt+'\n'+salt))
  assert.throws(()=>parse(salt.replace('F m -3 m','unknown')))
})

test('POSCAR の選択緩和、座標系、負の体積指定、方向別の倍率を読み分ける',()=>{
  const input=parse(iron)
  close(det(input.base),2.87**3)
  assert.deepEqual(input.atoms[1].p,[.5,.5,.5])
  assert.equal(primitive(input).atoms.length,1)
  close(det(primitive(input).base),2.87**3/2)
  const ordered=parse(iron.replace('\nFe\n2\n','\nFe Co\n1 1\n').replace('Cartesian','Direct'))
  assert.equal(primitive(ordered).atoms.length,2)
  close(det(parse(iron.replace('2.87','-27')).base),27)
  const scaled=parse(iron.replace('2.87','2 3 4'))
  close(det(scaled.base),24)
  assert.deepEqual(cart(scaled.base,scaled.atoms[1].p),[1,1.5,2])
  assert.equal(parse(iron.replace('\nFe\n2\n','\n2\n')).atoms[0].s,'X1')
  assert.throws(()=>parse('missing data'))
})

test('230空間群・530設定で一般位置の多重度と中心化による体積比が一致する',()=>{
  assert.equal(standard.length,230)
  assert.equal(groups.length,530)
  for(const g of groups){
    const input=cell(basis([5,5,5,90,90,90]),[{s:'Fe',p:[.13391,.226781,.35176]}],g.ops)
    const translations=g.ops.filter(op=>op[0]===1&&op[4]===1&&op[8]===1).length
    assert.equal(input.atoms.length,g.ops.length)
    assert.equal(primitive(input).atoms.length*translations,g.ops.length)
  }
})

test('斜交格子で [100] と (100) の法線を区別し、退化した入力は除外する',()=>{
  const lattice=basis([3,3,5,90,90,120])
  const a=viewDirection(lattice,[1,0,0],false)
  const normal=viewDirection(lattice,[1,0,0],true)
  close(dot(normal,lattice[1]),0)
  close(dot(normal,lattice[2]),0)
  close(dot(normal,a),Math.sqrt(3)/2)
  assert.throws(()=>viewDirection(lattice,[0,0,0],true))
  assert.throws(()=>basis([3,3,5,45,45,160]))
})
