import test from 'node:test'
import assert from 'node:assert/strict'
import { materials, filmGroups, films, planes, surface, compare, translations, terminations, join, adhesion } from '../src/public/tools/crystal/surface.mjs'
import { det, basis, cell, standard, dot } from '../src/public/tools/crystal/cell.mjs'
import { suggest } from '../src/public/tools/crystal/positions.mjs'
import { exportCIF, exportPOSCAR } from '../src/public/tools/crystal/export.mjs'
import { parse } from '../src/public/tools/crystal/parse.mjs'

const material=name=>materials.find(m=>m.name===name)
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8, x+' ≠ '+y)
const settings={ns:4,nf:3,ts:0,tf:0,gap:2.1,vacuum:15,du:0,dv:0}
const mgFe=compare(material('MgO'),material('Fe'),8)
const sameFace=(m,p)=>m.s.surface.hkl===p&&m.f.surface.hkl===p

test('230空間群で独立な位置を自動設定し、全元素が残る',()=>{
  for(const g of standard) for(const n of [1,2,3,12]){
    const names='Ba Ti O Al Zn Ca F Ag Co N Cu Na'.split(' ').slice(0,n)
    const {sites}=suggest(g,names)
    const {atoms}=cell(basis([5,5,6,90,90,90]),sites.map(([s,...p])=>({s,p})),g.ops)
    assert.deepEqual(new Set(atoms.map(a=>a.s)),new Set(names))
    if(g.n===99&&n===3) assert.deepEqual(names.map(s=>atoms.filter(a=>a.s===s).length),[1,1,3])
  }
})

test('HfO₂ の基板と薄膜で Pca2₁ の (001) 面に同じ高さの原子が対をなす',()=>{
  const hf=material('HfO2')
  assert.equal(hf,films.find(m=>m.name==='HfO2'))
  assert.equal(hf.sg,29)
  assert.equal(hf.beta,90)
  const plane=surface(hf,'001')
  assert.equal(plane.points.length,12)
  assert.equal(plane.levels.length,6)
  close(plane.local[2][2],hf.c)
  assert.equal(material('ZrO2').sg,14)
  assert.equal(material('ZrO2').beta,99.23)
})

test('各面で基底は面内にあり、斜めの積層ベクトルを含む体積が原始胞に一致する',()=>{
  for(const m of materials)for(const h of planes(m)){
    const g=surface(m,h)
    const volume=m.sites?m.a*m.b*m.c*Math.sin(m.beta*Math.PI/180):m.c?m.a**2*m.c*Math.sqrt(3)/2:m.a**3/(m.type==='bcc'?2:m.name==='SrTiO3'?1:4)
    close(det(g.local),volume)
    for(const v of g.uvw)close(dot(v,[...h].map(Number)),0)
  }
})

test('MgO(001) と Fe(001) の45度整合、符号と順位',()=>{
  assert.equal(mgFe.length,25)
  assert.ok(mgFe.every((m,i)=>!i||m.score>=mgFe[i-1].score-1e-9))
  const m=mgFe.find(m=>sameFace(m,'001'))
  const length=4.212/Math.SQRT2
  close(m.s.area,length**2)
  close(m.mu,2.8665/length-1)
  close(m.mv,m.mu)
  close(m.angle,0)
  close(m.score,length/2.8665-1)
  const j=join(m,settings)
  close(j.min,settings.gap)
  close(j.slabS,3*4.212/2)
  close(j.slabF,2*2.8665/2)
  close(adhesion(-15,-20,-36,10),1.602176634)
})

test('全25面対で面積・組成・真空幅と主伸びの積を検証する',()=>{
  for(const [a,b] of [['SrTiO3','Mg'],['GaAs','Fe'],['Ni','Co'],['MgO','Si']]){
    for(const m of compare(material(a),material(b),4)){
      close((1+m.high)*(1+m.low),m.s.area/m.f.area)
      const model=join(m,{...settings,ts:terminations(m.s).length-1,tf:terminations(m.f).length-1,du:.17,dv:-.35})
      const {combined,substrate,film}=model
      close(det(combined.base),m.s.area*combined.base[2][2])
      assert.deepEqual(combined.base,substrate.base)
      assert.deepEqual(combined.base,film.base)
      assert.equal(combined.atoms.length,substrate.atoms.length+film.atoms.length)
      for(const [g,slab,n] of [[m.s,substrate,settings.ns],[m.f,film,settings.nf]]){
        assert.equal(translations(g).length,g.n)
        assert.equal(slab.atoms.length,g.n*n*g.surface.points.length)
      }
      const z=combined.atoms.map(a=>a.p[2])
      close((1+Math.min(...z)-Math.max(...z))*combined.base[2][2],settings.vacuum)
      assert.ok(model.min>=settings.gap-1e-8)
    }
  }
})

test('同じ材料の同じ面はひずみゼロ。終端、面内移動と保存を検証する',()=>{
  const sto=material('SrTiO3')
  const all=compare(sto,sto,4)
  for(const hkl of planes(sto))close(all.find(m=>sameFace(m,hkl)).score,0)
  const m=all.find(m=>sameFace(m,'001'))
  const j=join(m,settings)
  const shifted=join(m,{...settings,ts:1,du:.3})
  assert.notDeepEqual(j.substrate.atoms,shifted.substrate.atoms)
  assert.notDeepEqual(j.film.atoms,shifted.film.atoms)
  for(const model of [shifted.combined,shifted.substrate,shifted.film]){
    for(const exportAs of [exportCIF,exportPOSCAR]){
      const check=parse(exportAs(model))
      close(det(check.base),det(model.base))
      assert.equal(check.atoms.length,model.atoms.length)
    }
  }
  assert.throws(()=>join(m,{...settings,gap:0}),/間隔/)
  assert.throws(()=>compare(sto,sto,0),/倍率/)
})

test('薄膜の3群、面心正方晶の周期と窒化物の組成を検証する',()=>{
  assert.deepEqual(filmGroups.map(([,g])=>g.length),[6,6,6,2])
  assert.deepEqual(films.slice(0,6).map(m=>m.name),['Cr','Mn','Fe','Co','Ni','Cu'])
  for(const film of films){
    assert.ok(!['MgO','SrTiO3','NaCl','GaAs','ZnS','Si','Ge'].includes(film.name))
    const pair=compare(material('MgO'),film,3)
    assert.equal(pair.length,25)
    for(const m of pair){
      const g=m.f.surface
      if(film.name==='MnN'||film.name==='Mn')close(det(g.local),film.a**2*film.c/4)
      if(film.name==='Fe4N')close(det(g.local),film.a**3)
      const {combined,film:slab}=join(m,settings)
      assert.ok(combined.atoms.length>slab.atoms.length)
      if(film.name==='MnN'||film.name==='Fe4N'){
        const nitrogen=slab.atoms.filter(a=>a.s==='N').length
        assert.equal(nitrogen,settings.nf*m.f.n)
        assert.equal(slab.atoms.length,(film.name==='MnN'?2:5)*nitrogen)
      }
    }
  }
})
