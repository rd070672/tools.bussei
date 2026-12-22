import {test} from 'node:test'
import assert from 'node:assert/strict'
import {densityField,section,densityGrid,isoFaces} from '../.vitepress/theme/tools/dft/density.mjs'
import {geometry} from '../.vitepress/theme/tools/dft/geometry.mjs'
import {defaults} from '../.vitepress/theme/tools/dft/scf.mjs'
import {vibrations} from '../.vitepress/theme/tools/dft/thermal.mjs'
import {datasets} from '../.vitepress/theme/tools/dft/phonons.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
test('PdCoO2 conventional cell has three formula units and the correct hexagonal metric',()=>{
 const p=defaults('PdCoO2'),g=geometry(p,false)
 close(g.count,12);close(geometry(p,true).count,4)
 const [a,b,c]=g.axes
 close(Math.hypot(...a),1);close(Math.hypot(...b),1);close(a[0]*b[0],-.5)
 close(c[2]*p.a,17.743)
 const field=densityField({p,n:2,density:new Float64Array(8)},false,false)
 const cut=section(field,2,0)
 close(cut.spacing,17.743);close(cut.skew,-p.a/2)
 for(const atom of g.sites){
  const t=field.toGrid(atom.frac)
  const x=atom.symbol==='Pd'?0:atom.symbol==='Co'?.5:.1112
  t.forEach(a=>close(Math.min(a,1-a),x))
 }
})
test('density interpolation respects periodicity, shifted origins and spin channels',()=>{
 const p=defaults('Si'),density=Float64Array.from({length:128},(_,i)=>i<64?i:1)
 const r={p,density,n:[4,4,4]}
 const f=densityField(r,true,false)
 close(f.at([0,0,0]),11.5)
 close(f.at([1,1,1]),11.5)
 close(densityField(r,true,true).at([0,0,0]),9.5)
 const g=densityGrid(f,12)
 assert.ok(isoFaces(g,24,false).length>0)
 assert.ok(isoFaces(g,g.peak+1,false).length===0)
})
test('phonon reuse changes MgO long-range term but keeps reference lattice and force constants intact',()=>{
 const data=datasets.MgO,a=data.a
 const inputs={material:'MgO',mass:data.mass,nac:true,steps:3,n:4,lo:0,hi:100,step:10}
 const ref=vibrations(inputs),scaled=vibrations({...inputs,relaxedA:a*1.03})
 close(scaled.p.a,a*1.03);close(data.a,a)
 assert.notDeepEqual(ref.dispersion[0].frequencies,scaled.dispersion[0].frequencies)
 assert.throws(()=>vibrations({...inputs,material:'HfO2',relaxedA:5}))
})
