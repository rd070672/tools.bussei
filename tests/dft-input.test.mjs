import test from 'node:test'
import assert from 'node:assert/strict'
import {basis} from '../src/public/tools/crystal/cell.mjs'
import {cellSummary,crystalSystem,inputSystem} from '../.vitepress/theme/tools/dft/cell-summary.mjs'
import {readStructure,prepareStructure,sourceCell,fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {geometry} from '../.vitepress/theme/tools/dft/geometry.mjs'

test('crystal-system preview uses sites, not just angles and lattice lengths',()=>{
  const mono=[['Fe',[.12,.35,.43]]]
  for(const [system,parameters] of Object.entries({
    cubic:[3,3,3,90,90,90],hexagonal:[3,3,6,90,90,120],trigonal:[3,3,3,72,72,72],
    orthorhombic:[3,4,5,90,90,90],tetragonal:[3,3,5,90,90,90],
    monoclinic:[3,4,5,90,102,90],triclinic:[3,4,5,81,102,92]
  }))assert.equal(crystalSystem(basis(parameters),mono),system)
  assert.equal(crystalSystem(basis([3,3,3,90,90,90]),[...mono,['Si',[.46,.17,.31]]]),'triclinic')
})

test('conventional file and primitive calculation are independent, including cell scaling',()=>{
  const raw=readStructure(`data_salt
_cell_length_a 5.64
_cell_length_b 5.64
_cell_length_c 5.64
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
_space_group_IT_number 225
loop_
_atom_site_label
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Na1 0 0 0 1
Cl1 .5 .5 .5 1`)
  const source=sourceCell(raw),p=prepareStructure(raw)
  assert.equal(cellSummary(source).count,8)
  assert.equal(cellSummary(p).count,2)
  assert.equal(inputSystem(source),'cubic')
  assert.equal(inputSystem(p),'cubic')
  assert.ok(Math.abs(cellSummary(source).volume-4*cellSummary(p).volume)<1e-9)
  p.a*=2
  assert.ok(Math.abs(cellSummary(p).volume-2*cellSummary(source).volume)<1e-9)
  assert.equal(cellSummary(source).lengths[0],5.64)
})

test('POSCAR handoff and slab origin are preserved in the preview',()=>{
  const p=fromText(`Si
5.43
0 .5 .5
.5 0 .5
.5 .5 0
Si
2
Direct
0 0 0
.25 .25 .25`,false)
  assert.equal(inputSystem(p),'cubic')
  assert.ok(cellSummary(p).angles.every(a=>Math.abs(a-60)<1e-9))
  const slab=fromText(`Fe
1
3 0 0
0 3 0
0 0 20
Fe
1
Direct
0 0 .4`,false)
  assert.ok(geometry(slab,false,true).sites.every(s=>s.frac[2]===.4))
  assert.equal(cellSummary(slab).lengths[2],20)
})

test('trigonal PdCoO2 uses hexagonal axes only in the conventional view',()=>{
  const p={material:'PdCoO2',a:2.83},info=cellSummary(p)
  assert.equal(inputSystem(p),'trigonal')
  assert.equal(info.count,12)
  assert.equal(cellSummary(p,true).count,4)
  assert.deepEqual(info.lengths,[2.83,2.83,17.743])
  assert.deepEqual(info.angles.map(Math.round),[90,90,120])
})
