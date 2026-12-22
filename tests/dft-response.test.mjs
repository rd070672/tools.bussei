import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {cell,transform,dimensions,ha,gridCount,mesh,symmetry,reciprocalOps} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {defaults,calculate} from '../.vitepress/theme/tools/dft/scf.mjs'
import {spinDOS} from '../.vitepress/theme/tools/dft/spectra.mjs'
import {difference,surfaceArea} from '../.vitepress/theme/tools/dft/differences.mjs'
import {frame,fold} from '../.vitepress/theme/tools/dft/zone.mjs'
import {norm,cross,sub,dot} from '../.vitepress/theme/tools/polytope.mjs'
import {kuboDC,transport} from '../.vitepress/theme/tools/dft/response.mjs'
import {sample,surface} from '../.vitepress/theme/tools/dft/surface.mjs'
import {plane,wedge,interpolator} from '../.vitepress/theme/tools/dft/fermi.mjs'
const wasm=new WebAssembly.Module(fs.readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
const close=(x,y,tol)=>assert.ok(Math.abs(x-y)<=tol,x+' vs '+y)
const salt=`data_salt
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
Cl1 .5 .5 .5 1`
test('CIF symmetry, primitive reduction and rejection of unsupported inputs',()=>{
  const p=fromText(salt)
  assert.equal(p.structure.original,8)
  assert.equal(cell(p).atoms.length,2)
  assert.equal(cell(fromText(salt,false)).atoms.length,8)
  assert.throws(()=>fromText(salt.replace('Na1','Xe1')),/element:Xe/)
  assert.throws(()=>fromText(salt+'\/2'),/occupancy/)
  assert.throws(()=>fromText('broken'),/format/)

  // Mayoh et al. Table 2, assuming full occupation at 2c.
  const hex=fromText(`data_fgt
_cell_length_a 4.0129
_cell_length_b 4.0129
_cell_length_c 16.3428
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 120
_space_group_IT_number 194
loop_
_atom_site_label
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
Fe1 0 0 0.6703
Fe2 2/3 1/3 3/4
Ge1 1/3 2/3 3/4
Te1 2/3 1/3 .58992`)
  const expanded=cell(hex),preset=cell(defaults('Fe3GeTe2'))
  close(expanded.volume,preset.volume,1e-8)
  assert.equal(expanded.atoms.length,12)
  for(const a of expanded.atoms)assert.ok(preset.atoms.some(b=>a.symbol===b.symbol&&
    a.p.every((x,i)=>Math.abs(x-b.p[i]-Math.round(x-b.p[i]))<1e-8)))
})

const custom=pos=>fromText(['test','1','4 0 0','0 4 0','0 0 4','Si','2','Direct',...pos].join('\n'))
test('Real and complex PW solvers agree on translation by two grid points',()=>{
  const solve=p=>calculate(wasm,{...p,mesh:1,cut:10,mix:.5,task:'band',segments:2})
  const a=solve(custom(['-.125 -.125 -.125','.125 .125 .125']))
  const b=solve(custom(['0 0 0','.25 .25 .25']))
  assert.ok(a.converged&&b.converged&&!cell(a.p).complex&&cell(b.p).complex)
  close(a.step.energy,b.step.energy,1e-5)
  a.dispersion.forEach((x,i)=>close(x.energies[0][0],b.dispersion[i].energies[0][0],2e-5))
  close(kuboDC(a,300,.1)(0)[0]/kuboDC(b,300,.1)(0)[0],1,.001)
})

test('Noncentrosymmetric rectangular cell conserves charge and does not assume cubic symmetry',()=>{
  const p=fromText(['test','1','3 0 0','0 3.5 0','.3 .2 5','Si C','1 1','Direct','0 0 0','.27 .22 .3'].join('\n'))
  const r=calculate(wasm,{...p,cut:10,mesh:1})
  assert.ok(r.converged&&cell(p).complex)
  assert.ok(new Set(dimensions(r.n)).size>1)
  close(r.density.reduce((a,b)=>a+b)*r.volume/gridCount(r.n),8,1e-7)
  assert.equal(wedge(p,.1,4).length,81)
  assert.ok(!interpolator(r))
  assert.equal(plane(r,.1,4,null,null),null)
})

test('DC Kubo response, velocity derivative including GTH and linear tau scaling',()=>{
  const r=calculate(wasm,{...defaults('Al'),mesh:3,tolerance:1e-6})
  assert.ok(r.converged)
  const c=cell(r.p),h=1e-5,route=[]
  const x=r.levels.find(t=>t.k.some(v=>v)&&t.band===1)
  for(let i=0;i<3;i++)for(const s of [-1,1]){
    const dk=transform(c.A,[0,1,2].map(d=>d===i?s*h:0),c.length/(2*Math.PI))
    route.push({k:x.k.map((v,j)=>v+dk[j])})
  }
  const e=calculate(wasm,r.p,()=>{},{route,density:r.density}).dispersion.map(u=>u.energies[0][0]/ha)
  const v2=[0,2,4].reduce((s,i)=>s+((e[i+1]-e[i])/(2*h))**2,0)*2187691.26364**2/3
  close(x.v2/v2,1,.001)
  const a=transport(r,300,10,0),b=transport(r,300,20,0)
  assert.ok(a[0]>0&&a[2]>=0)
  close(b[0]/a[0],2,1e-9);close(b[1],a[1],1e-9)
  const eta=.05
  const [sum,diagonal,inter]=kuboDC(r,300,eta)(0)
  assert.ok(inter>0&&diagonal>=0)
  close(sum,diagonal+inter,1e-6)
  assert.ok(diagonal>=transport(r,300,.6582119569/eta,0)[0]*(1-1e-10))
  const fixed={density:r.density,route:mesh(3,reciprocalOps(symmetry(c))),mu:r.step.mu,response:true}
  const refined=calculate(wasm,r.p,()=>{},fixed)
  assert.equal(refined.levels.length,r.levels.length)
  close(refined.levels.reduce((s,a)=>s+a.w*a.occ,0),3,1e-4)
  assert.ok(refined.transitions.length>0)
  assert.ok(refined.levels.every(x=>Number.isFinite(x.v2)))
  const g=sample(r)
  assert.ok(surface(g,0).length>0)
  assert.equal(surface(g,1000).length,0)
  assert.ok(surface(g,0,1).every(t=>t.b===1))
  const zone=frame(r.p,true)
  assert.equal(zone.planes.length,14);assert.equal(zone.edges.length,36)
  const raw=surface(g,0),wrapped=fold(raw,zone.planes)
  const area=tris=>tris.reduce((sum,{v:[a,b,c]})=>sum+norm(cross(sub(b,a),sub(c,a)))/2,0)
  close(area(wrapped),area(raw),1e-7)
  for(const {v} of wrapped)for(const x of v)for(const {G,h} of zone.planes)assert.ok(dot(x,G)<=h+1e-8)
})

test('KG: diagonal limit, exact degeneracy and two nondegenerate levels',()=>{
  const block={weight:2,energies:[0,0],v2:[3,4,0,7]}
  const r={volume:20,step:{mu:0},transitions:[block],levels:[{e:0,w:2,v2:10}]}
  const ref=transport(r,300,.6582119569/.1,0)[0]
  close(kuboDC(r,300,.1)(0)[0]/ref,1.8,1e-10)
  block.v2[1]=0
  close(kuboDC(r,300,.1)(0)[0]/ref,1,1e-10)
  block.energies=[-1,1];block.v2=[0,5,0,0]
  const inter=2*1.602176634e-19*6.582119569e-16*1e30/20*5*.1/4.01
  close(kuboDC(r,300,.1)(0)[0]/inter,1,1e-12)
})

test('Spin DOS at mu, vanishing denominator and matched energy references',()=>{
  const r={converged:true,p:{spin:true},step:{mu:-1},levels:[{s:0,e:-1,w:3},{s:1,e:-1,w:1}]}
  close(spinDOS(r,.1).percent,50,1e-10)
  r.step.mu=0;assert.equal(spinDOS(r,.1).percent,null)
  assert.equal(difference('vacancy',-25,-30,-4),1)
  assert.equal(difference('adsorption',-35,-30,-4),-1)
  close(difference('surface',-28,-30,null,10),1.602176634,1e-9)
  assert.equal(difference('surface',-28,-30,null,0),null)
  assert.equal(difference('adsorption',-35,'',-4),null)
  close(surfaceArea(defaults('Cu')),3.615**2*Math.sqrt(3)/4,1e-8)
})
