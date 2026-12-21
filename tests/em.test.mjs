import {test} from 'node:test'
import assert from 'node:assert/strict'
import {waves,waveDefault,waveGrid,c,eps0} from '../.vitepress/theme/tools/em/wave-models.mjs'
import {fields,fieldDefault,fieldGrid} from '../.vitepress/theme/tools/em/field-models.mjs'
import {controls,validate} from '../.vitepress/theme/tools/em/controls.mjs'
import {rt,spectrum} from '../.vitepress/theme/tools/em/spectra.mjs'
import {propagate} from '../.vitepress/theme/tools/em/fdtd.mjs'
import {fem} from '../.vitepress/theme/tools/em/fem.mjs'

const close=(x,expected,tol=1e-7)=>assert.ok(Math.abs(x-expected)<=tol*Math.max(1e-20,Math.abs(expected)),x+' vs '+expected)
const check=result=>{
 assert.ok(Object.values(result.metrics).every(Number.isFinite))
 for(const row of Object.values(result.values||{}))assert.ok(row.every(Number.isFinite))
}
test('four modes per tool, every default passes validation and builds a grid',()=>{
 for(const [menu,defaults,make] of [[waves,waveDefault,waveGrid],[fields,fieldDefault,fieldGrid]]){
  assert.equal(Object.keys(menu).length,4)
  for(const [mode,[,models]] of Object.entries(menu))for(const key of Object.keys(models)){
   const p=defaults(mode,key)
   validate(p)
   const ids=controls(p).flat()
   assert.equal(new Set(ids).size,ids.length)
   const grid=make(p)
   assert.equal(grid.n*grid.h,grid.tag.length)
   if(menu===fields)check(fem({...p,n:48}))
  }
 }
 assert.throws(()=>validate({...waveDefault(),steps:1}))
 assert.throws(()=>validate({...fieldDefault(),n:47}))
 assert.throws(()=>validate({...fieldDefault('static','iron'),muModel:'bh',bh:[[0,0],[2,1],[1,3]]}))
})
test('Fresnel power normalization, quarter-wave AR and passive losses',()=>{
 const p={...waveDefault('layers'),eps:1,sub:2.25}
 close(rt(p,10).R,.04);close(rt(p,10).T,.96)
 const coat={...waveDefault('layers','coat'),thick:c/1e10*1000/(4*1.5)}
 assert.ok(rt(coat,10).R<1e-20)
 for(const model of Object.keys(waves.layers[1])){
  const q=waveDefault('layers',model)
  for(const v of spectrum(q).rows){
   close(v.R+v.A+v.T,1)
   if(q.back==='pec')assert.equal(v.T,0)
  }
 }
 const measured={...p,disp:'measured',measured:[[5,1,0,1,0],[15,3,0,1,0]]}
 validate(measured)
 close(rt(measured,10).R,rt({...p,eps:2},10).R)
 assert.throws(()=>rt(measured,16))
 assert.throws(()=>validate({...measured,end:16}))
 for(const disp of ['magnetic','lorentz','drude','debye']){
  const r=rt({...p,disp},10)
  assert.ok(r.A>0&&r.A<1)
 }
})
test('Yee pulse arrival agrees with c, PML decays, under-runs warn',()=>{
 for(const pol of ['TE','TM']){
  const p={...waveDefault('layers'),n:400,eps:1,pol,signal:'pulse'}
  const g=waveGrid(p),r=propagate(p)
  const predicted=(Math.floor(.78*g.n)-g.src)/.65+4.25*g.period
  close(r.trace.indexOf(Math.max(...r.trace)),predicted,.015)
  assert.ok(r.metrics.tail<.1)
  assert.equal(r.frames.at(-1).step,g.steps)
  assert.ok(g.dt*c<.71*g.dx*.001)
  assert.ok(waveGrid({...p,steps:100}).warnings.length)
 }
})
test('2D Yee examples propagate in both polarizations without non-finite samples',()=>{
 for(const mode of ['wave','guide','pattern'])for(const model of Object.keys(waves[mode][1])){
  const p={...waveDefault(mode,model),steps:300,n:96}
  const r=propagate(p,()=>{},true)
  check(r);assert.ok(r.metrics.peak>0&&r.trace.every(Number.isFinite),model)
 }
})
test('uniform capacitor, series dielectrics, Ohm law and power balance',()=>{
 const p=fieldDefault('electro'),v=fem(p)
 close(v.metrics.C,eps0*p.eps*p.depth*.001)
 close(v.metrics.maxE,p.voltage/(p.width*.001))
 const q=fieldDefault('electro','dielectric')
 close(fem(q).metrics.C,eps0*q.depth*.001/(.5+.5/q.eps))
 const metal=fieldDefault('current'),u=fem(metal)
 close(u.metrics.R,1/(metal.sigma*metal.depth*.001))
 close(u.metrics.power,metal.voltage*u.metrics.I)
 close(fem({...metal,model:'joint',ratio:.5}).metrics.R,1.5*u.metrics.R)
})
test('coil field, mesh refinement, shield and transformer response',()=>{
 const loop=fieldDefault('static','loop'),s=fem(loop),refined=fem({...loop,n:128})
 close(s.metrics.center,4e-7*Math.PI*loop.turns*loop.current/(loop.diameter*.001),.04)
 close(s.metrics.center,refined.metrics.center,.02)
 const h=fem(fieldDefault('static','helmholtz'))
 assert.ok(h.metrics.uniform<s.metrics.uniform)
 assert.ok(fem(fieldDefault('static','screen')).metrics.shield>1)
 const t=fieldDefault('ac','transformer'),m=fem(t).metrics
 close(m.emf,2*Math.PI*t.freq*m.M*t.current)
 const bh=fem({...fieldDefault('static','iron'),muModel:'bh',bh:[[0,0],[100,.2],[500,.8],[1000,1.1],[2500,1.6]]})
 assert.ok(bh.metrics.residual<1e-5)
})
test('skin depth scaling and insulated sheets',()=>{
 const p=fieldDefault('ac','skin'),s=fem(p)
 close(s.metrics.skin,9.3459,.001)
 close(fem({...p,freq:4*p.freq}).metrics.skin,s.metrics.skin/2)
 assert.ok(fem({...p,model:'laminate'}).metrics.power<s.metrics.power)
 assert.ok(s.values.J[40]*s.values.J[55]<0)
})
