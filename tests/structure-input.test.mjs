import test from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {viewerInput} from '../.vitepress/theme/tools/md/viewer.mjs'
import {defaults,initialize,referenceEV,taskMesh} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cutoffEV,problem} from '../.vitepress/theme/tools/dft/analysis.mjs'

const xyz='4\n\nCu 0 0 0\nCu 0 1.8 1.8\nCu 1.8 0 1.8\nCu 1.8 1.8 0'
const lengths='3.6 3.6 3.6'
const meta='Lattice="3.6 0 0 0 3.6 0 0 0 3.6" Properties=species:S:1:pos:R:3 pbc="T T T"'
const extended=xyz.replace('\n\n','\n'+meta+'\n')
const vasp='Cu\n1\n3.6 0 0\n0 3.6 0\n0 0 3.6\nCu\n4\nSelective Dynamics\nCartesian\n'+xyz.split('\n').slice(2).map(s=>s.slice(3)+' T T F').join('\n')
const cif='data_cu\n_cell_length_a 3.6\n_cell_length_b 3.6\n_cell_length_c 3.6\n_cell_angle_alpha 90\n_cell_angle_beta 90\n_cell_angle_gamma 90\nloop_\n_atom_site_type_symbol\n_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n'+xyz.slice(3)
test('CIF Cartesian, VASP and XYZ have identical periodic sites and Cu defaults',()=>{
 for(const text of [cif,vasp,extended,xyz]){
  const params=text===xyz?lengths:undefined
  const model=parse(text,params)
  assert.equal(model.atoms.length,4)
  assert.ok(model.atoms.every((a,i)=>a.s==='Cu'&&a.p.every((x,j)=>Math.abs(x-parse(vasp).atoms[i].p[j])<1e-9)))
  const p=fromText(text,true,params)
  assert.equal(p.structure.sites.length,1)
  assert.equal(p.cut,defaults('Cu').cut)
  assert.equal(p.tolerance,1e-5)
  assert.equal(problem(p),'')
  assert.equal(viewerInput(text,params).motion.count,256)
 }
})
test('XYZ requires explicit periodicity and one frame, without silent truncation',()=>{
 assert.throws(()=>parse(xyz),{code:'xyz-cell'})
 assert.throws(()=>parse(xyz,'3 3'),/格子定数/)
 assert.throws(()=>parse(xyz,'1.8 1.8 1.8'),/重なり|重なります/)
 assert.throws(()=>parse(extended+'\n'+xyz),/1フレーム/)
 assert.throws(()=>parse(extended.replace('T T T','T T F')),/周期/)
 assert.throws(()=>parse(extended.replace('3.6 0 0','3.6 0')),/9成分/)
 const skew=parse('2\nLattice="3 0 0 1 4 0 0 1 5" Properties=id:I:1:pos:R:3:species:S:1\n1 0 0 0 Si\n2 2 2.5 2.5 Si')
 assert.deepEqual(skew.atoms[1].p,[.5,.5,.5])
})
test('k mesh defaults resolve metals, follow the cell size and stay bounded for sweeps',()=>{
 assert.deepEqual(['Fe','FeCo','Al','Ni','Co','Cu','Si'].map(m=>defaults(m).mesh),[6,6,6,4,4,4,4])
 assert.equal(taskMesh(6,'scf'),6)
 assert.equal(taskMesh(6,'volume'),4)
 assert.equal(taskMesh(2,'alloy'),2)
 const poscar=(a,n)=>['Fe',1,`${a} 0 0`,`0 ${a} 0`,`0 0 ${a}`,'Fe',n,'Direct',...Array.from({length:n},(_,i)=>`${i/n} ${i/n*.5} 0`)].join('\n')
 assert.equal(fromText(poscar(2.6,1)).mesh,5)
 assert.equal(fromText(poscar(5.2,2)).mesh<=3,true)
 assert.equal(fromText(poscar(24,9)).mesh,1)
})
test('DFT trial energies in eV, memory fallback and constant-cutoff volume scans',()=>{
 const si=defaults('Si')
 assert.equal(si.cut,40) // Ry
 assert.equal(cutoffEV(si.cut),544.228)
 const pd=defaults('PdCoO2')
 assert.ok(cutoffEV(pd.cut)<referenceEV(pd))
 const scan=initialize({...pd,task:'volume'})
 assert.equal(problem(scan),'')
 const mg=initialize({...defaults('MgO'),mesh:8})
 assert.equal(cutoffEV(mg.cut),referenceEV(mg))
 assert.equal(problem(mg),'')
})
